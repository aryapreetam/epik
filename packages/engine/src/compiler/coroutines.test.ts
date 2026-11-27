import { afterEach, describe, expect, it, vi } from 'vitest';
// @ts-ignore -- Inspect the official, untyped legacy JS runtime in integration tests.
import Kotlin from 'kotlin';
// @ts-ignore -- Inspect the official, untyped legacy JS runtime in integration tests.
import Coroutines from 'kotlinx-coroutines-core';
import { createCoroutineBridge } from './coroutines';

const C = Coroutines.kotlinx.coroutines;

function signal<T = void>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}

afterEach(() => vi.restoreAllMocks());

describe('official Kotlin coroutine ABI bridge', () => {
  it('dispatches to the installed official ABI and returns real Kotlin objects', async () => {
    const bridge = createCoroutineBridge();
    const scopeABI = vi.spyOn(C, 'coroutineScope_awg8ri$');
    const launchABI = vi.spyOn(C, 'launch_s496o7$');
    const asyncABI = vi.spyOn(C, 'async_pda6u4$');
    const delayABI = vi.spyOn(C, 'delay_s8cxhz$');
    const mutexABI = vi.spyOn(C.sync, 'Mutex_6taknv$');
    let executions = 0;
    const result = bridge.call('runBlocking', [async (scope: object) => {
      expect(Kotlin.isType(scope, C.CoroutineScope)).toBe(true);
      const R = bridge.withScope(scope);
      const job = R.call('launch', [async (child: object) => {
        executions++;
        await bridge.withScope(child).call('delay', [2]);
      }]);
      const deferred = R.call('async', [async () => 42]);
      expect(Kotlin.isType(job, C.Job)).toBe(true);
      expect(Kotlin.isType(deferred, C.Deferred)).toBe(true);
      expect(job).not.toBeInstanceOf(Promise);
      expect(deferred).not.toBeInstanceOf(Promise);
      expect(await R.method(deferred, 'await', [])).toBe(42);
      expect(await R.method(deferred, 'await', [])).toBe(42);
      expect(await R.method(job, 'join', [])).toBeUndefined();
      expect(await R.method(job, 'join', [])).toBeUndefined();
      return 17;
    }]);
    expect(result).toBeInstanceOf(Promise);
    expect(await result).toBe(17);
    expect(executions).toBe(1); // A resumed legacy lambda must not restart.
    expect(scopeABI).toHaveBeenCalledOnce();
    expect(launchABI).toHaveBeenCalledOnce();
    expect(asyncABI).toHaveBeenCalledOnce();
    expect(delayABI).toHaveBeenCalledOnce();
    expect((delayABI.mock.calls[0][0] as any).toNumber()).toBe(2);
    expect(Kotlin.isType(bridge.call('Mutex', []), C.sync.Mutex)).toBe(true);
    expect(mutexABI).toHaveBeenCalledOnce();
  });

  it('runs siblings concurrently and waits for unjoined children', async () => {
    const bridge = createCoroutineBridge();
    const startedA = signal();
    const startedB = signal();
    const releaseA = signal();
    const releaseB = signal();
    const finishedB = signal();
    const events: string[] = [];
    let settled = false;
    const scope = bridge.call('coroutineScope', [async (receiver: object) => {
      const R = bridge.withScope(receiver);
      R.call('launch', [async (child: object) => {
        events.push('A:start');
        startedA.resolve();
        await releaseA.promise;
        await bridge.withScope(child).call('delay', [1]);
        events.push('A:end');
      }]);
      R.call('launch', [async (child: object) => {
        events.push('B:start');
        startedB.resolve();
        await releaseB.promise;
        await bridge.withScope(child).call('delay', [1]);
        events.push('B:end');
        finishedB.resolve();
      }]);
      events.push('body:return');
      return 'scope-result';
    }]);
    void scope.then(() => { settled = true; });
    await Promise.all([startedA.promise, startedB.promise]);
    expect(settled).toBe(false);
    releaseB.resolve();
    await finishedB.promise;
    expect(settled).toBe(false);
    expect(events).not.toContain('A:end');
    releaseA.resolve();
    expect(await scope).toBe('scope-result');
    expect(events).toEqual(['body:return', 'A:start', 'B:start', 'B:end', 'A:end']);
  });

  it('does not publish a Deferred result until its unjoined child finishes', async () => {
    const bridge = createCoroutineBridge();
    const childStarted = signal();
    const finishChild = signal();
    let awaited = false;
    const result = bridge.call('runBlocking', [async (scope: object) => {
      const R = bridge.withScope(scope);
      const deferred = R.call('async', [async (receiver: object) => {
        bridge.withScope(receiver).call('launch', [async () => {
          childStarted.resolve();
          await finishChild.promise;
        }]);
        return 23;
      }]);
      const value = await R.method(deferred, 'await', []);
      awaited = true;
      return value;
    }]);
    await childStarted.promise;
    expect(awaited).toBe(false);
    finishChild.resolve();
    expect(await result).toBe(23);
    expect(awaited).toBe(true);
  });

  it('keeps overlapping and nested scopes isolated across JS awaits', async () => {
    const bridge = createCoroutineBridge();
    const failure = new Error('only the first scope fails');
    const secondStarted = signal();
    const releaseSecond = signal();
    const finishFirst = signal();
    const events: string[] = [];
    const second = bridge.call('runBlocking', [async (scope: object) => {
      const R = bridge.withScope(scope);
      secondStarted.resolve();
      await releaseSecond.promise;
      // This launch happens after another scope has failed: ambient state
      // would attach it to the wrong Job or lose its parent entirely.
      R.call('launch', [async (child: object) => {
        await bridge.withScope(child).call('coroutineScope', [async (nested: object) => {
          bridge.withScope(nested).call('launch', [async (grandchild: object) => {
            await bridge.withScope(grandchild).call('delay', [2]);
            events.push('grandchild');
          }]);
        }]);
        events.push('child');
      }]);
      return 'second';
    }]);
    await secondStarted.promise;
    const first = bridge.call('runBlocking', [async (scope: object) => {
      await finishFirst.promise;
      bridge.withScope(scope).call('launch', [async () => { throw failure; }]);
    }]);
    const rejected = expect(first).rejects.toBe(failure);
    finishFirst.resolve();
    await rejected;
    releaseSecond.resolve();
    expect(await second).toBe('second');
    expect(events).toEqual(['grandchild', 'child']);
  });

  it('propagates child failure, cancels official delay, and waits for async finally', async () => {
    const bridge = createCoroutineBridge();
    const failure = new Error('child failed');
    const cleanupStarted = signal();
    const finishCleanup = signal();
    const events: string[] = [];
    let settled = false;
    const result = bridge.call('runBlocking', [async (scope: object) => {
      const R = bridge.withScope(scope);
      R.call('launch', [async () => { throw failure; }]);
      try {
        await R.call('delay', [60_000]);
        events.push('incorrectly resumed');
      } finally {
        cleanupStarted.resolve();
        await finishCleanup.promise;
        events.push('finally');
      }
    }]);
    void result.then(() => { settled = true; }, () => { settled = true; });
    const rejected = expect(result).rejects.toBe(failure);
    await cleanupStarted.promise;
    expect(settled).toBe(false);
    finishCleanup.resolve();
    await rejected;
    expect(events).toEqual(['finally']);
  });

  it('cancels siblings when the scope body fails and waits for their cleanup', async () => {
    const bridge = createCoroutineBridge();
    const failure = new Error('body failed');
    const childStarted = signal();
    const events: string[] = [];
    const result = bridge.call('coroutineScope', [async (scope: object) => {
      const R = bridge.withScope(scope);
      R.call('launch', [async (child: object) => {
        try {
          childStarted.resolve();
          await bridge.withScope(child).call('delay', [60_000]);
        } finally {
          await Promise.resolve();
          events.push('child finally');
        }
      }]);
      await childStarted.promise;
      throw failure;
    }]);
    await expect(result).rejects.toBe(failure);
    expect(events).toEqual(['child finally']);
  });

  it('propagates Deferred.await failure and does not hide its parent failure', async () => {
    const bridge = createCoroutineBridge();
    const failure = new Error('deferred failed');
    let awaitedError: unknown;
    const result = bridge.call('runBlocking', [async (scope: object) => {
      const R = bridge.withScope(scope);
      const deferred = R.call('async', [async () => { throw failure; }]);
      try {
        await R.method(deferred, 'await', []);
      } catch (error) {
        awaitedError = error;
      }
    }]);
    await expect(result).rejects.toBe(failure);
    expect(awaitedError).toBe(failure);
  });

  it('handles synchronous bodies, undefined, throws, and non-Error Promise rejection', async () => {
    const bridge = createCoroutineBridge();
    expect(await bridge.call('runBlocking', [() => 5])).toBe(5);
    expect(await bridge.call('runBlocking', [async () => {}])).toBeUndefined();
    const failure = new Error('sync throw');
    await expect(bridge.call('runBlocking', [() => { throw failure; }])).rejects.toBe(failure);
    await expect(bridge.call('runBlocking', [async () => { throw null; }])).rejects.toMatchObject({ cause: null });
    expect(await bridge.call('delay', [0])).toBeUndefined();
    expect(await bridge.call('delay', [-1])).toBeUndefined();
  });

  it('reports capabilities honestly and rejects unsupported overloads and receivers', () => {
    const bridge = createCoroutineBridge();
    for (const name of ['runBlocking', 'coroutineScope', 'launch', 'async', 'delay', 'Mutex', 'flow', 'flowOf', 'emit']) {
      expect(bridge.supports(name)).toBe(true);
    }
    for (const name of ['withContext', 'supervisorScope', 'runTest', 'cancel', 'MutableStateFlow']) {
      expect(bridge.supports(name)).toBe(false);
      expect(() => bridge.call(name, [])).toThrow('Unsupported');
    }
    expect(() => bridge.call('launch', [async () => {}])).toThrow('explicit coroutine scope');
    expect(() => bridge.call('async', [async () => {}])).toThrow('explicit coroutine scope');
    expect(() => bridge.call('launch', [{}, async () => {}])).toThrow('overloads are unsupported');
    expect(() => bridge.call('emit', [1])).toThrow('bound flow collector');
    expect(() => bridge.call('delay', [Infinity])).toThrow('safe integer');
    expect(() => bridge.call('delay', [1.5])).toThrow('safe integer');
    expect(() => bridge.call('Mutex', ['locked'])).toThrow('boolean');
    expect(() => bridge.withScope({})).toThrow('receiver supplied by this coroutine bridge');
    expect(bridge.supportsMethod({ join() {} }, 'join')).toBe(false);
    expect(bridge.supportsMethod(Promise.resolve(1), 'await')).toBe(false);
    expect(bridge.supportsMethod(null, 'collect')).toBe(false);
    expect(() => bridge.method({}, 'withLock', [async () => {}])).toThrow('Unsupported');
  });

  it('rejects virtual time rather than silently replacing official delay', () => {
    expect(() => createCoroutineBridge({ virtualTime: true })).toThrow('official coroutine test scheduler');
    expect(createCoroutineBridge({ virtualTime: false }).supports('delay')).toBe(true);
  });

  it.todo('uses an official test scheduler for virtual-time delay when one is available');
});

describe('official Mutex', () => {
  it('serializes suspending critical sections until their JS promises finish', async () => {
    const bridge = createCoroutineBridge();
    const mutex = bridge.call('Mutex', []);
    const events: string[] = [];
    let active = 0;
    let value = 0;
    expect(bridge.supportsMethod(mutex, 'withLock')).toBe(true);
    await bridge.call('runBlocking', [async (scope: object) => {
      const R = bridge.withScope(scope);
      for (let index = 0; index < 3; index++) {
        R.call('launch', [async (child: object) => {
          const childR = bridge.withScope(child);
          const result = await childR.method(mutex, 'withLock', [async (receiver: object) => {
            expect(++active).toBe(1);
            events.push(`enter:${index}`);
            const previous = value;
            await bridge.withScope(receiver).call('delay', [2]);
            value = previous + 1;
            events.push(`exit:${index}`);
            active--;
            return index;
          }]);
          expect(result).toBe(index);
        }]);
      }
    }]);
    expect(value).toBe(3);
    expect(mutex.isLocked).toBe(false);
    expect(events).toEqual(['enter:0', 'exit:0', 'enter:1', 'exit:1', 'enter:2', 'exit:2']);
  });

  it('preserves official locked construction, owner checks, and suspending lock', async () => {
    const bridge = createCoroutineBridge();
    const mutex = bridge.call('Mutex', [true]);
    let acquired = false;
    const waiting = bridge.method(mutex, 'lock', []).then(() => { acquired = true; });
    await Promise.resolve();
    expect(acquired).toBe(false);
    bridge.method(mutex, 'unlock', []);
    await waiting;
    expect(mutex.isLocked).toBe(true);
    bridge.method(mutex, 'unlock', []);
    const owner = {};
    await bridge.method(mutex, 'lock', [owner]);
    expect(() => bridge.method(mutex, 'unlock', [{}])).toThrow();
    expect(mutex.isLocked).toBe(true);
    bridge.method(mutex, 'unlock', [owner]);
    expect(() => bridge.method(mutex, 'unlock', [])).toThrow();
  });

  it('unlocks after action rejection and cancels waiters without unlocking another owner', async () => {
    const bridge = createCoroutineBridge();
    const mutex = bridge.call('Mutex', []);
    const failure = new Error('action failed');
    await expect(bridge.method(mutex, 'withLock', [{}, async () => { throw failure; }])).rejects.toBe(failure);
    expect(mutex.isLocked).toBe(false);
    const owner = {};
    await bridge.method(mutex, 'lock', [owner]);
    const waiting = signal();
    let entered = false;
    const result = bridge.call('runBlocking', [async (scope: object) => {
      const R = bridge.withScope(scope);
      R.call('launch', [async (child: object) => {
        waiting.resolve();
        await bridge.withScope(child).method(mutex, 'withLock', [async () => { entered = true; }]);
      }]);
      await waiting.promise;
      throw failure;
    }]);
    await expect(result).rejects.toBe(failure);
    expect(entered).toBe(false);
    expect(mutex.isLocked).toBe(true);
    bridge.method(mutex, 'unlock', [owner]);
    expect(await bridge.method(mutex, 'withLock', [async () => 9])).toBe(9);
  });

  it('releases a held mutex when official delay is cancelled by sibling failure', async () => {
    const bridge = createCoroutineBridge();
    const mutex = bridge.call('Mutex', []);
    const held = signal();
    const failure = new Error('cancel critical section');
    const result = bridge.call('runBlocking', [async (scope: object) => {
      const R = bridge.withScope(scope);
      R.call('launch', [async (child: object) => {
        await bridge.withScope(child).method(mutex, 'withLock', [async (receiver: object) => {
          held.resolve();
          await bridge.withScope(receiver).call('delay', [60_000]);
        }]);
      }]);
      await held.promise;
      R.call('launch', [async () => { throw failure; }]);
    }]);
    await expect(result).rejects.toBe(failure);
    expect(mutex.isLocked).toBe(false);
  });
});

describe('official Flow', () => {
  it('uses official cold Flow, map, filter, and collect with suspending callbacks', async () => {
    const bridge = createCoroutineBridge();
    const flowABI = vi.spyOn(C.flow, 'flow_sxz0o1$');
    const mapABI = vi.spyOn(C.flow, 'map_516il8$');
    const filterABI = vi.spyOn(C.flow, 'filter_iskllf$');
    const collectABI = vi.spyOn(C.flow, 'collect_706ovd$');
    let builds = 0;
    const source = bridge.call('flow', [async (collector: object) => {
      builds++;
      const R = bridge.withScope(collector);
      for (const value of [1, 2, 3, 4]) {
        await R.call('delay', [1]);
        await R.call('emit', [value]);
      }
    }]);
    const mapped = bridge.method(source, 'map', [async (value: number, scope: object) => {
      await bridge.withScope(scope).call('delay', [1]);
      return value * 3;
    }]);
    const filtered = bridge.method(mapped, 'filter', [async (value: number, scope: object) => {
      await bridge.withScope(scope).call('delay', [1]);
      return value % 2 === 0;
    }]);
    for (const flow of [source, mapped, filtered]) {
      expect(Kotlin.isType(flow, C.flow.Flow)).toBe(true);
      expect(Array.isArray(flow)).toBe(false);
    }
    expect(builds).toBe(0);
    for (let run = 0; run < 2; run++) {
      const values: number[] = [];
      await bridge.call('runBlocking', [async (scope: object) => {
        await bridge.withScope(scope).method(filtered, 'collect', [async (value: number, receiver: object) => {
          await bridge.withScope(receiver).call('delay', [1]);
          values.push(value);
        }]);
      }]);
      expect(values).toEqual([6, 12]);
    }
    expect(builds).toBe(2);
    expect(flowABI).toHaveBeenCalledOnce();
    expect(mapABI).toHaveBeenCalledOnce();
    expect(filterABI).toHaveBeenCalledOnce();
    expect(collectABI).toHaveBeenCalledTimes(2);
  });

  it('retains Flow backpressure across suspending collectors', async () => {
    const bridge = createCoroutineBridge();
    const events: string[] = [];
    const source = bridge.call('flow', [async (collector: object) => {
      const R = bridge.withScope(collector);
      events.push('before emit');
      await R.call('emit', [1]);
      events.push('after emit');
    }]);
    await bridge.method(source, 'collect', [async (_value: number, receiver: object) => {
      events.push('collector start');
      await bridge.withScope(receiver).call('delay', [2]);
      events.push('collector end');
    }]);
    expect(events).toEqual(['before emit', 'collector start', 'collector end', 'after emit']);
  });

  it('uses vararg flowOf without flattening arrays and supports empty collection', async () => {
    const bridge = createCoroutineBridge();
    const values: unknown[] = [];
    const array = [1, 2];
    const source = bridge.call('flowOf', [array, null, 3]);
    expect(Kotlin.isType(source, C.flow.Flow)).toBe(true);
    await bridge.method(source, 'collect', [async (value: unknown) => { values.push(value); }]);
    expect(values).toEqual([array, null, 3]);
    expect(await bridge.method(source, 'collect', [])).toBeUndefined();
    expect(await bridge.method(bridge.call('flowOf', []), 'collect', [])).toBeUndefined();
  });

  it('propagates producer, transform, predicate, and collector errors', async () => {
    const bridge = createCoroutineBridge();
    const failure = new Error('flow failed');
    const brokenProducer = bridge.call('flow', [async () => { throw failure; }]);
    await expect(bridge.method(brokenProducer, 'collect', [])).rejects.toBe(failure);
    const source = bridge.call('flowOf', [1, 2]);
    for (const operator of ['map', 'filter']) {
      const broken = bridge.method(source, operator, [async () => { throw failure; }]);
      await expect(bridge.method(broken, 'collect', [])).rejects.toBe(failure);
    }
    await expect(bridge.method(source, 'collect', [async () => { throw failure; }])).rejects.toBe(failure);
  });

  it('binds operator suspension to the collecting Job and propagates cancellation', async () => {
    const bridge = createCoroutineBridge();
    const transforming = signal();
    const failure = new Error('cancel collecting scope');
    const events: string[] = [];
    // Construct outside any scope; cancellation must come from collection.
    const mapped = bridge.method(bridge.call('flowOf', [1]), 'map', [async (value: number, receiver: object) => {
      try {
        transforming.resolve();
        await bridge.withScope(receiver).call('delay', [60_000]);
        return value;
      } finally {
        events.push('transform finally');
      }
    }]);
    const result = bridge.call('runBlocking', [async (scope: object) => {
      const R = bridge.withScope(scope);
      R.call('launch', [async (child: object) => {
        await bridge.withScope(child).method(mapped, 'collect', [async () => { events.push('unexpected value'); }]);
      }]);
      await transforming.promise;
      throw failure;
    }]);
    await expect(result).rejects.toBe(failure);
    expect(events).toEqual(['transform finally']);
  });

  it('preserves the official flow invariant against emission from a launched child', async () => {
    const bridge = createCoroutineBridge();
    const source = bridge.call('flow', [async (collector: object) => {
      const R = bridge.withScope(collector);
      R.call('launch', [async (child: object) => {
        await bridge.withScope(child).method(collector, 'emit', [1]);
      }]);
    }]);
    const result = bridge.call('runBlocking', [async (scope: object) => {
      await bridge.withScope(scope).method(source, 'collect', [async () => {}]);
    }]);
    await expect(result).rejects.toThrow(/Flow invariant is violated/);
  });
});
