import { createRuntime } from './stdlib.js';
import { createCoroutineBridge, type CoroutineBridge } from './coroutines.js';

export function createExecutionRuntime(onStdout: (chunk: string) => void, stdin?: string) {
  const standard = createRuntime(onStdout, stdin);
  function bind(coroutines: CoroutineBridge) {
    return {
      ...standard,
      withScope: (receiver: object) => bind(coroutines.withScope(receiver)),
      call(name: string, args: any[], typeArgs?: string[], argTypes?: string[]) {
        if (coroutines.supports(name)) {
          if (name === 'delay' && args[0] && typeof args[0].toNumber === 'function') args = [args[0].toNumber()];
          return coroutines.call(name, args);
        }
        return standard.call(name, args, typeArgs, argTypes);
      },
      method(receiver: any, name: string, args: any[], recvType?: string) {
        return coroutines.supportsMethod(receiver, name)
          ? coroutines.method(receiver, name, args)
          : standard.method(receiver, name, args, recvType);
      },
    };
  }
  return bind(createCoroutineBridge());
}
