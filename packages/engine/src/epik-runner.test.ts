import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { executeKotlin } from './compiler/index.js';
import { EpikRunner } from './epik-runner.js';

class TestWorker {
  static instances: TestWorker[] = [];
  private listeners: Record<string, ((event: any) => void)[]> = {};
  onmessage?: (event: { data: any }) => void;
  onerror?: (event: { message: string }) => void;
  onmessageerror?: () => void;
  terminate = vi.fn();
  postMessage = vi.fn();

  constructor() {
    TestWorker.instances.push(this);
  }

  addEventListener(type: string, listener: (event: any) => void) {
    if (!this.listeners[type]) this.listeners[type] = [];
    this.listeners[type].push(listener);
  }

  removeEventListener(type: string, listener: (event: any) => void) {
    if (!this.listeners[type]) return;
    this.listeners[type] = this.listeners[type].filter((l) => l !== listener);
  }

  dispatchMessage(data: any) {
    this.onmessage?.({ data });
    for (const listener of this.listeners['message'] || []) {
      listener({ data });
    }
  }
}

beforeEach(() => {
  TestWorker.instances = [];
  vi.stubGlobal('Worker', TestWorker);
  vi.useFakeTimers();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('EpikRunner warm worker pool', () => {
  it('streams stdout and reuses the warm worker across multiple executions', async () => {
    const onStdout = vi.fn();
    const runner = new EpikRunner();

    const run1 = runner.run('fun main() {}', { onStdout });
    const worker = TestWorker.instances[0];
    const req1 = worker.postMessage.mock.calls[0][0];

    worker.dispatchMessage({ id: req1.id, type: 'stdout', chunk: 'hello\n' });
    worker.dispatchMessage({
      id: req1.id,
      type: 'result',
      result: { success: true, output: 'hello\n', compileTimeMs: 1, runTimeMs: 1, totalTimeMs: 2, diagnostics: [], runner: 'epik' },
    });

    const res1 = await run1;
    expect(res1.output).toBe('hello\n');
    expect(onStdout).toHaveBeenCalledWith('hello\n');
    expect(worker.terminate).not.toHaveBeenCalled();

    const run2 = runner.run('fun main() {}');
    expect(TestWorker.instances.length).toBe(1);
    const req2 = worker.postMessage.mock.calls[1][0];

    worker.dispatchMessage({
      id: req2.id,
      type: 'result',
      result: { success: true, output: 'world\n', compileTimeMs: 1, runTimeMs: 1, totalTimeMs: 2, diagnostics: [], runner: 'epik' },
    });

    const res2 = await run2;
    expect(res2.output).toBe('world\n');
    expect(worker.terminate).not.toHaveBeenCalled();
  });

  it('supports async custom createWorker factories (e.g., cross-origin Blob loaders)', async () => {
    const runner = new EpikRunner({
      createWorker: async () => new TestWorker() as unknown as Worker,
    });

    const run = runner.run('fun main() {}');
    await vi.advanceTimersByTimeAsync(0);
    const worker = TestWorker.instances[0];
    expect(worker).toBeDefined();
    const req = worker.postMessage.mock.calls[0][0];

    worker.dispatchMessage({
      id: req.id,
      type: 'result',
      result: { success: true, output: 'blob-worker\n', compileTimeMs: 1, runTimeMs: 1, totalTimeMs: 2, diagnostics: [], runner: 'epik' },
    });

    expect((await run).output).toBe('blob-worker\n');
  });

  it('drops messages with mismatched request IDs', async () => {
    const runner = new EpikRunner();
    const run = runner.run('fun main() {}');
    const worker = TestWorker.instances[0];

    worker.dispatchMessage({ id: 'stale_req_id', type: 'stdout', chunk: 'stale output' });
    worker.dispatchMessage({ id: 'stale_req_id', type: 'result', result: { success: false, output: 'stale' } });

    const activeReq = worker.postMessage.mock.calls[0][0];
    worker.dispatchMessage({
      id: activeReq.id,
      type: 'result',
      result: { success: true, output: 'fresh', compileTimeMs: 1, runTimeMs: 1, totalTimeMs: 2, diagnostics: [], runner: 'epik' },
    });

    expect((await run).output).toBe('fresh');
  });

  it('hard terminates a stuck worker on 2500ms watchdog timeout and recycles', async () => {
    const runner = new EpikRunner();
    const run = runner.run('fun main() { while(true) {} }');
    const stuckWorker = TestWorker.instances[0];

    await vi.advanceTimersByTimeAsync(2500);
    expect(await run).toMatchObject({ success: false, error: expect.stringContaining('Time Limit Exceeded') });
    expect(stuckWorker.terminate).toHaveBeenCalledOnce();

    const recoveredRun = runner.run('fun main() {}');
    expect(TestWorker.instances.length).toBe(2);
    const newWorker = TestWorker.instances[1];
    const newReq = newWorker.postMessage.mock.calls[0][0];
    newWorker.dispatchMessage({
      id: newReq.id,
      type: 'result',
      result: { success: true, output: 'recovered', compileTimeMs: 1, runTimeMs: 1, totalTimeMs: 2, diagnostics: [], runner: 'epik' },
    });
    expect((await recoveredRun).output).toBe('recovered');
  });

  it('runIsolated creates a dedicated worker and terminates it immediately', async () => {
    const runner = new EpikRunner();
    const run = runner.runIsolated('fun main() {}');
    const worker = TestWorker.instances[0];
    const req = worker.postMessage.mock.calls[0][0];

    worker.onmessage!({
      data: {
        id: req.id,
        type: 'result',
        result: { success: true, output: 'isolated', compileTimeMs: 1, runTimeMs: 1, totalTimeMs: 2, diagnostics: [], runner: 'epik' },
      },
    });

    const res = await run;
    expect(res.output).toBe('isolated');
    expect(worker.terminate).toHaveBeenCalledOnce();
  });

  it('cannot increase the watchdog beyond 2500ms', async () => {
    const runner = new EpikRunner();
    const run = runner.run('', { timeoutMs: 10000 });
    await vi.advanceTimersByTimeAsync(2500);
    expect((await run).success).toBe(false);
  });

  it('cancels and settles all outstanding runs when terminate is called', async () => {
    const runner = new EpikRunner();
    const first = runner.run('');
    const second = runner.runIsolated('');
    runner.terminate();
    expect((await first).error).toBe('Execution cancelled');
    expect((await second).error).toBe('Execution cancelled');
  });

  it('settles overlapping warm-worker runs cleanly on sibling timeout without cancelling runIsolated', async () => {
    const runner = new EpikRunner();
    const first = runner.run('fun main() {}', { timeoutMs: 200 });
    const second = runner.run('fun main() {}', { timeoutMs: 2000 });
    const isolated = runner.runIsolated('fun main() {}', { timeoutMs: 2000 });

    await vi.advanceTimersByTimeAsync(200);
    const res1 = await first;
    const res2 = await second;
    expect(res1.success).toBe(false);
    expect(res1.error).toContain('Terminated after 200ms');
    expect(res2.success).toBe(false);
    expect(res2.error).toContain('shared worker terminated');

    const isolatedWorker = TestWorker.instances[1];
    const isoReq = isolatedWorker.postMessage.mock.calls[0][0];
    isolatedWorker.dispatchMessage({
      id: isoReq.id,
      type: 'result',
      result: { success: true, output: 'iso-ok', compileTimeMs: 1, runTimeMs: 1, totalTimeMs: 2, diagnostics: [], runner: 'epik' },
    });
    expect((await isolated).output).toBe('iso-ok');
  });

  it('enforces async timeoutMs in executeKotlin when a coroutine suspends past deadline', async () => {
    vi.useRealTimers();
    const res = await executeKotlin(
      `import kotlinx.coroutines.*
fun main() = runBlocking {
  delay(400L)
  println("late")
}`,
      { timeoutMs: 40 }
    );
    expect(res.success).toBe(false);
    expect(res.error).toBe('Time Limit Exceeded: 40ms execution watchdog');
    expect(res.output).toBe('');
  });

  it('forwards stdin to worker requests and executes readln() in executeKotlin', async () => {
    const runner = new EpikRunner();
    const run = runner.run('fun main() { println(readln()) }', { stdin: 'alice\nbob\n' });
    const worker = TestWorker.instances[0];
    const req = worker.postMessage.mock.calls[0][0];
    expect(req.stdin).toBe('alice\nbob\n');

    worker.dispatchMessage({
      id: req.id,
      type: 'result',
      result: { success: true, output: 'alice\n', compileTimeMs: 1, runTimeMs: 1, totalTimeMs: 2, diagnostics: [], runner: 'epik' },
    });
    expect((await run).output).toBe('alice\n');
  });
});
