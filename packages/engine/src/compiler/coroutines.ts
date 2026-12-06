// @ts-ignore -- The official legacy JS package has no TypeScript declarations.
import Kotlin from 'kotlin';
// @ts-ignore -- The official legacy JS package has no TypeScript declarations.
import Coroutines from 'kotlinx-coroutines-core';

// JetBrains' legacy JS ABI: kotlin 1.9.25 / kotlinx-coroutines-core 1.7.3.
// These npm packages ship JavaScript, not TypeScript declarations.
const K = Kotlin.kotlin;
const C = Coroutines.kotlinx.coroutines;
const SUSPENDED = K.coroutines.intrinsics.COROUTINE_SUSPENDED;

type ABI = any;
type Block = (...args: any[]) => any;

export interface CoroutineBridge {
  supports(name: string): boolean;
  call(name: string, args: any[]): any;
  method(receiver: any, name: string, args: any[]): any;
  supportsMethod(receiver: any, name: string): boolean;
  /** Bind lexically, never by setting an ambient current scope. */
  withScope(receiver: object): CoroutineBridge;
}

interface Binding {
  context: ABI;
  scope: ABI;
  receiver: object;
  collector?: ABI;
}

const calls = new Set([
  'runBlocking', 'coroutineScope', 'launch', 'async', 'delay',
  'Mutex', 'flow', 'flowOf', 'emit',
]);

function throwable(reason: unknown): Error {
  return reason instanceof Error ? reason : new Error('JavaScript coroutine failed', { cause: reason });
}

function blockArgument(name: string, args: any[], count = 1): Block {
  if (args.length !== count || typeof args[count - 1] !== 'function') {
    throw new TypeError(`${name} expects ${count - 1} argument(s) followed by a function; other overloads are unsupported`);
  }
  return args[count - 1];
}

function arity(name: string, args: any[], min: number, max = min): void {
  if (args.length < min || args.length > max) {
    throw new TypeError(`Unsupported ${name} overload: expected ${min === max ? min : `${min}-${max}`} argument(s)`);
  }
}

// A real CoroutineImpl is essential: the legacy runtime calls three-argument
// suspend lambdas with suspended=true to obtain their state machine. A plain
// two-argument Promise adapter can accidentally re-enter its body on resume.
function machine(completion: ABI, invoke: (continuation: ABI) => ABI): ABI {
  const continuation = new K.coroutines.CoroutineImpl(completion);
  let started = false;
  continuation.doResume = () => {
    if (continuation.exception_0 != null) throw continuation.exception_0;
    if (started) return continuation.result_0;
    started = true;
    return invoke(continuation);
  };
  return continuation;
}

function suspendJS(invoke: () => any, continuation: ABI): ABI {
  let promise: Promise<any>;
  try {
    promise = Promise.resolve(invoke());
  } catch (error) {
    throw throwable(error);
  }
  // Do NOT wrap a whole JS body in cancellable Promise.await: that would let
  // its Job finish before the JS body's async finally blocks have completed.
  // Cancellation is delivered by official delay/lock/await/join suspension
  // points. Arbitrary foreign promises cannot be aborted and must settle.
  void promise.then(
    value => continuation.resumeWith_tl1gpc$(new K.Result(value === undefined ? K.Unit : value)),
    error => continuation.resumeWith_tl1gpc$(new K.Result(K.createFailure_tcv7n7$(throwable(error)))),
  );
  return SUSPENDED;
}

function suspendLambda(invoke: (value: any, continuation: ABI) => any): Block {
  return function (value: any, completion: ABI, suspended: boolean) {
    const state = machine(completion, continuation => suspendJS(() => invoke(value, continuation), continuation));
    return suspended ? state : state.doResume();
  };
}

function toPromise(context: ABI, invoke: (continuation: ABI) => ABI): Promise<any> {
  return new Promise((resolve, reject) => {
    const complete = (value: any) => resolve(value === K.Unit ? undefined : value);
    const completion = new K.coroutines.Continuation();
    completion.context = context;
    completion.resumeWith_tl1gpc$ = (result: ABI) => {
      if (result.isFailure) reject(result.exceptionOrNull());
      else complete(result.value);
    };
    try {
      const result = machine(completion, invoke).doResume();
      if (result !== SUSPENDED) complete(result);
    } catch (error) {
      reject(throwable(error));
    }
  });
}

/**
 * Official structured coroutine linkage, not a Promise-based Job/Flow runtime.
 *
 * Builder callbacks receive an official scope: async scope => { const R =
 * bridge.withScope(scope); ... }. Flow builders receive a collector receiver;
 * map/filter/collect callbacks receive (value, receiver). withLock callbacks
 * receive the current receiver. Bind each callback's receiver, including after
 * JS await, and await every suspend operation. launch/async return real objects,
 * NOT Promises; use method(job, 'join', []) / method(deferred, 'await', []).
 *
 * runBlocking is an async compatibility boundary over official coroutineScope,
 * never a blocking JS thread. Only default builder context/start are supported.
 * Virtual time, dispatcher selection, arbitrary Promise cancellation, and the
 * rest of kotlinx.coroutines are deliberately unsupported.
 */
export function createCoroutineBridge(options: { virtualTime?: boolean } = {}): CoroutineBridge {
  if (options.virtualTime) {
    throw new Error('Virtual time is unsupported: an official coroutine test scheduler is not installed; use real dispatch delay');
  }
  const bindings = new WeakMap<object, Binding>();

  function register(context: ABI, receiver?: ABI, collector?: ABI): object {
    const scope = receiver && !collector ? receiver : Object.freeze({ coroutineContext: context });
    const token = receiver ?? scope;
    bindings.set(token, { context, scope, receiver: token, collector });
    return token;
  }

  function builder(block: Block): Block {
    return suspendLambda((scope, continuation) => block(register(continuation.context, scope)));
  }

  // Operator callbacks must use the collecting continuation's context, not the
  // context where a cold flow was constructed. Tokens are per invocation.
  function valueLambda(block: Block): Block {
    return suspendLambda((value, continuation) => block(value, register(continuation.context)));
  }

  function bind(binding?: Binding): CoroutineBridge {
    const context = binding?.context ?? K.coroutines.EmptyCoroutineContext;
    const suspend = (invoke: (continuation: ABI) => ABI) => toPromise(context, invoke);

    function supportsMethod(receiver: any, name: string): boolean {
      if (receiver == null) return false;
      switch (name) {
        case 'join': case 'cancel': return Kotlin.isType(receiver, C.Job);
        case 'await': return Kotlin.isType(receiver, C.Deferred);
        case 'lock': case 'unlock': case 'withLock': return Kotlin.isType(receiver, C.sync.Mutex);
        case 'map': case 'filter': case 'collect': case 'toList': return Kotlin.isType(receiver, C.flow.Flow);
        case 'emit': return Kotlin.isType(receiver, C.flow.FlowCollector);
        default: return false;
      }
    }

    function method(receiver: any, name: string, args: any[]): any {
      if (!supportsMethod(receiver, name)) throw new TypeError(`Unsupported coroutine method: ${name}`);
      switch (name) {
        case 'join': case 'await':
          arity(name, args, 0);
          return suspend(continuation => receiver[name](continuation));
        case 'cancel':
          arity(name, args, 0);
          receiver.cancel();
          return undefined;
        case 'lock':
          arity(name, args, 0, 1);
          return suspend(continuation => receiver.lock_s8jyv4$(args[0], continuation));
        case 'unlock':
          arity(name, args, 0, 1);
          return receiver.unlock_s8jyv4$(args[0]);
        case 'withLock': {
          arity(name, args, 1, 2);
          const action = blockArgument(name, args, args.length);
          const owner = args.length === 2 ? args[0] : undefined;
          // The exported withLock_8701tb$ calls action() synchronously. Passing
          // a Promise to it would unlock too early. Reproduce its inline
          // try/finally using the OFFICIAL mutex's suspending lock and unlock.
          return (async () => {
            await suspend(continuation => receiver.lock_s8jyv4$(owner, continuation));
            try {
              return await action(binding?.receiver ?? register(context));
            } finally {
              receiver.unlock_s8jyv4$(owner);
            }
          })();
        }
        case 'map': case 'filter': {
          const action = valueLambda(blockArgument(name, args));
          return name === 'map' ? C.flow.map_516il8$(receiver, action) : C.flow.filter_iskllf$(receiver, action);
        }
        case 'collect':
          arity(name, args, 0, 1);
          if (args.length === 0) return suspend(continuation => C.flow.collect_wkex2n$(receiver, continuation));
          return suspend(continuation => C.flow.collect_706ovd$(receiver, valueLambda(blockArgument(name, args)), continuation));
        case 'toList': {
          arity(name, args, 0, 1);
          const items: any[] = [];
          return suspend(continuation =>
            C.flow.collect_706ovd$(
              receiver,
              valueLambda((value) => {
                items.push(value);
              }),
              continuation
            )
          ).then(() => {
            if (args.length === 1 && args[0] && typeof args[0].add_11rb$ === 'function') {
              for (const item of items) args[0].add_11rb$(item);
              return args[0];
            }
            return K.collections.listOf_i5x0yv$(items);
          });
        }
        case 'emit':
          arity(name, args, 1);
          return suspend(continuation => receiver.emit_11rb$(args[0], continuation));
      }
    }

    return Object.freeze({
      supports: (name: string) => calls.has(name),
      supportsMethod,
      method,
      withScope(receiver: object): CoroutineBridge {
        const next = bindings.get(receiver);
        if (!next) throw new TypeError('withScope requires a receiver supplied by this coroutine bridge');
        return bind(next);
      },
      call(name: string, args: any[]): any {
        switch (name) {
          case 'runBlocking': case 'coroutineScope': {
            const block = builder(blockArgument(name, args));
            return suspend(continuation => C.coroutineScope_awg8ri$(block, continuation));
          }
          case 'launch': case 'async': {
            const block = builder(blockArgument(name, args));
            if (!binding || context.get_j3r2sn$(C.Job.Key) == null) {
              throw new Error(`${name} requires an explicit coroutine scope; use withScope(receiver)`);
            }
            return name === 'launch'
              ? C.launch_s496o7$(binding.scope, undefined, undefined, block)
              : C.async_pda6u4$(binding.scope, undefined, undefined, block);
          }
          case 'delay': {
            arity(name, args, 1);
            const ms = args[0];
            if (typeof ms !== 'number' || !Number.isSafeInteger(ms)) {
              throw new TypeError('delay expects a safe integer millisecond count');
            }
            return suspend(continuation => C.delay_s8cxhz$(Kotlin.Long.fromNumber(ms), continuation));
          }
          case 'Mutex':
            arity(name, args, 0, 1);
            if (args.length && typeof args[0] !== 'boolean') throw new TypeError('Mutex expects a boolean locked argument');
            return C.sync.Mutex_6taknv$(args[0]);
          case 'flow': {
            const block = blockArgument(name, args);
            return C.flow.flow_sxz0o1$(suspendLambda((collector, continuation) =>
              block(register(continuation.context, collector, collector))));
          }
          case 'flowOf': return C.flow.flowOf_i5x0yv$(args);
          case 'emit':
            if (!binding?.collector) throw new Error('emit requires a bound flow collector receiver');
            return method(binding.collector, name, args);
          default: throw new TypeError(`Unsupported coroutine call: ${name}`);
        }
      },
    });
  }

  return bind();
}
