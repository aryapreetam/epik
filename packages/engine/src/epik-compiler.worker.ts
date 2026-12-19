import { executeKotlin } from './compiler/index.js';
import type { ExecutionResult } from './types.js';

export interface EpikWorkerRequest {
  id: string;
  code: string;
  timeoutMs: number;
  stdin?: string;
}

export type EpikWorkerResponse =
  | { id: string; type: 'stdout'; chunk: string }
  | { id: string; type: 'result'; result: ExecutionResult }
  | { id: string; type: 'error'; error: string };

export interface EpikWorkerScope {
  onmessage: ((event: MessageEvent<EpikWorkerRequest>) => unknown) | null;
  postMessage(message: unknown): void;
}

let registered = false;

export function registerEpikWorker(scope: EpikWorkerScope = self as unknown as EpikWorkerScope): void {
  if (registered) return;
  registered = true;

  scope.onmessage = async ({ data }: MessageEvent<EpikWorkerRequest>) => {
    if (!data || !data.id) return;
    const { id, code, timeoutMs, stdin } = data;
    try {
      const result = await executeKotlin(code, {
        timeoutMs,
        stdin,
        onStdout: (chunk) => scope.postMessage({ id, type: 'stdout', chunk } satisfies EpikWorkerResponse),
      });
      scope.postMessage({ id, type: 'result', result } satisfies EpikWorkerResponse);
    } catch (err: unknown) {
      const error = err instanceof Error ? err.message : String(err);
      scope.postMessage({ id, type: 'error', error } satisfies EpikWorkerResponse);
    }
  };
}

if (typeof self !== 'undefined' && typeof (self as unknown as { postMessage?: unknown }).postMessage === 'function') {
  registerEpikWorker();
}
