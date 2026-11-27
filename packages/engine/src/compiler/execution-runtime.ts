import { createRuntime } from './stdlib.ts';
import { createCoroutineBridge, type CoroutineBridge } from './coroutines.ts';

export function createExecutionRuntime(onStdout: (chunk: string) => void) {
  const standard = createRuntime(onStdout);
  function bind(coroutines: CoroutineBridge) {
    return {
      ...standard,
      withScope: (receiver: object) => bind(coroutines.withScope(receiver)),
      call(name: string, args: any[], typeArgs?: string[]) {
        if (coroutines.supports(name)) {
          if (name === 'delay' && args[0] && typeof args[0].toNumber === 'function') args = [args[0].toNumber()];
          return coroutines.call(name, args);
        }
        return standard.call(name, args, typeArgs);
      },
      method(receiver: any, name: string, args: any[]) {
        return coroutines.supportsMethod(receiver, name)
          ? coroutines.method(receiver, name, args)
          : standard.method(receiver, name, args);
      },
    };
  }
  return bind(createCoroutineBridge());
}
