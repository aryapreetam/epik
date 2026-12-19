import type { ExecutionResult, KotlinRunner, RunOptions } from './types.js';
import type { EpikWorkerRequest, EpikWorkerResponse } from './epik-compiler.worker.js';

export type { EpikWorkerRequest, EpikWorkerResponse };

export interface EpikRunnerOptions {
  /**
   * Custom Web Worker factory. Supports both synchronous `Worker` instances
   * (e.g., Vite `?worker` imports) and async factories (e.g., cross-origin Blob URL loaders).
   */
  createWorker?: () => Worker | Promise<Worker>;
  /**
   * Number of warm executions before recycling the worker isolate to bound memory growth.
   * Defaults to 100.
   */
  maxRunsBeforeRecycle?: number;
}

function createModuleWorker(specifier: string): Worker {
  return new Worker(new URL(/* @vite-ignore */ specifier, import.meta.url), { type: 'module' });
}

function defaultCreateWorker(): Worker {
  return createModuleWorker('./epik-compiler.worker.js');
}

export class EpikRunner implements KotlinRunner {
  readonly id = 'epik' as const;
  readonly name = 'Epik Local Engine (kotlin-stdlib-js)';

  private worker: Worker | null = null;
  private workerPromise: Promise<Worker> | null = null;
  private currentRequestId = 0;
  private activePending = new Map<string, (reason?: string) => void>();
  private warmPending = new Set<string>();
  private runCount = 0;
  private readonly createWorkerFn: () => Worker | Promise<Worker>;
  private readonly maxRunsBeforeRecycle: number;

  constructor(options: EpikRunnerOptions = {}) {
    this.createWorkerFn = options.createWorker ?? defaultCreateWorker;
    this.maxRunsBeforeRecycle = options.maxRunsBeforeRecycle ?? 100;
  }

  async isAvailable(): Promise<boolean> {
    return typeof Worker !== 'undefined';
  }

  private failWarmPending(reason: string): void {
    for (const id of [...this.warmPending]) {
      this.warmPending.delete(id);
      this.activePending.get(id)?.(reason);
    }
  }

  private terminateWorker(reason?: string): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.workerPromise = null;
    this.runCount = 0;
    if (reason) {
      this.failWarmPending(reason);
    }
  }

  private wireWarmWorker(worker: Worker): Worker {
    worker.onerror = () => {
      this.terminateWorker('Execution cancelled (worker error)');
    };
    worker.onmessageerror = () => {
      this.terminateWorker('Execution cancelled (invalid worker message)');
    };
    this.worker = worker;
    return worker;
  }

  private acquireWarmWorker(): Worker | Promise<Worker> {
    if (this.worker) return this.worker;
    if (this.workerPromise) return this.workerPromise;

    const created = this.createWorkerFn();
    if (created instanceof Promise) {
      const pending = created
        .then((worker) => {
          if (this.workerPromise !== pending) {
            worker.terminate();
            throw new Error('Execution cancelled');
          }
          this.workerPromise = null;
          return this.wireWarmWorker(worker);
        })
        .catch((err) => {
          if (this.workerPromise === pending) {
            this.workerPromise = null;
          }
          throw err;
        });
      this.workerPromise = pending;
      return pending;
    }

    return this.wireWarmWorker(created);
  }

  /**
   * Optional warmup hook: instantiates the persistent worker ahead of the first Run click.
   */
  async warmUp(): Promise<void> {
    if (!(await this.isAvailable())) return;
    await this.acquireWarmWorker();
  }

  run(code: string, options: RunOptions = {}): Promise<ExecutionResult> {
    const requestId = `epik_req_${++this.currentRequestId}_${Date.now()}`;
    const timeoutMs = Math.min(2500, Math.max(1, options.timeoutMs ?? 2500));

    if (++this.runCount > this.maxRunsBeforeRecycle && this.warmPending.size === 0) {
      this.terminateWorker();
    }

    return new Promise((resolve) => {
      let output = '';
      let settled = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      let attachedWorker: Worker | undefined;

      const handleMessage = (event: MessageEvent<EpikWorkerResponse>) => {
        const msg = event.data;
        if (!msg || msg.id !== requestId) return;

        if (msg.type === 'stdout') {
          output += msg.chunk;
          options.onStdout?.(msg.chunk);
        } else if (msg.type === 'result') {
          finish(msg.result);
        } else if (msg.type === 'error') {
          finish({
            success: false,
            output,
            error: msg.error,
            compileTimeMs: 0,
            runTimeMs: 0,
            totalTimeMs: 0,
            diagnostics: [{ line: 1, col: 1, message: msg.error, severity: 'error' }],
            runner: 'epik',
          });
        }
      };

      const cleanup = () => {
        clearTimeout(timer);
        this.activePending.delete(requestId);
        this.warmPending.delete(requestId);
        attachedWorker?.removeEventListener('message', handleMessage);
      };

      const finish = (result: ExecutionResult) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(result);
      };

      this.warmPending.add(requestId);
      this.activePending.set(requestId, (reason = 'Execution cancelled') => {
        finish({
          success: false,
          output,
          error: reason,
          compileTimeMs: 0,
          runTimeMs: 0,
          totalTimeMs: 0,
          diagnostics: [],
          runner: 'epik',
        });
      });

      const dispatch = (worker: Worker) => {
        if (settled) return;
        attachedWorker = worker;
        worker.addEventListener('message', handleMessage);

        timer = setTimeout(() => {
          finish({
            success: false,
            output,
            error: `Time Limit Exceeded: Terminated after ${timeoutMs}ms (watchdog tripped)`,
            compileTimeMs: 0,
            runTimeMs: timeoutMs,
            totalTimeMs: timeoutMs,
            diagnostics: [
              {
                line: 1,
                col: 1,
                message: `Execution timed out after ${timeoutMs}ms (infinite loop or recursion watchdog).`,
                severity: 'error',
              },
            ],
            runner: 'epik',
          });
          this.terminateWorker('Execution cancelled (shared worker terminated after sibling timeout)');
        }, timeoutMs);

        try {
          worker.postMessage({ id: requestId, code, timeoutMs, ...(options.stdin !== undefined ? { stdin: options.stdin } : {}) } satisfies EpikWorkerRequest);
        } catch (err: unknown) {
          finish({
            success: false,
            output,
            error: err instanceof Error ? err.message : String(err),
            compileTimeMs: 0,
            runTimeMs: 0,
            totalTimeMs: 0,
            diagnostics: [],
            runner: 'epik',
          });
          this.terminateWorker('Execution cancelled (worker dispatch failed)');
        }
      };

      try {
        const workerOrPromise = this.acquireWarmWorker();
        if (workerOrPromise instanceof Promise) {
          workerOrPromise.then(dispatch, (err: unknown) => {
            finish({
              success: false,
              output,
              error: err instanceof Error ? err.message : String(err),
              compileTimeMs: 0,
              runTimeMs: 0,
              totalTimeMs: 0,
              diagnostics: [],
              runner: 'epik',
            });
          });
        } else {
          dispatch(workerOrPromise);
        }
      } catch (err: unknown) {
        this.terminateWorker();
        finish({
          success: false,
          output,
          error: err instanceof Error ? err.message : String(err),
          compileTimeMs: 0,
          runTimeMs: 0,
          totalTimeMs: 0,
          diagnostics: [],
          runner: 'epik',
        });
      }
    });
  }

  runIsolated(code: string, options: RunOptions = {}): Promise<ExecutionResult> {
    const requestId = `epik_iso_${++this.currentRequestId}_${Date.now()}`;
    const timeoutMs = Math.min(2500, Math.max(1, options.timeoutMs ?? 2500));

    return new Promise((resolve) => {
      let output = '';
      let settled = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      let worker: Worker | undefined;

      const cleanup = () => {
        clearTimeout(timer);
        this.activePending.delete(requestId);
        if (worker) {
          worker.terminate();
          worker = undefined;
        }
      };

      const finish = (result: ExecutionResult) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(result);
      };

      this.activePending.set(requestId, () => {
        finish({
          success: false,
          output,
          error: 'Execution cancelled',
          compileTimeMs: 0,
          runTimeMs: 0,
          totalTimeMs: 0,
          diagnostics: [],
          runner: 'epik',
        });
      });

      const dispatch = (isoWorker: Worker) => {
        if (settled) {
          isoWorker.terminate();
          return;
        }
        worker = isoWorker;
        worker.onerror = (event) =>
          finish({
            success: false,
            output,
            error: event.message || 'Epik worker failed',
            compileTimeMs: 0,
            runTimeMs: 0,
            totalTimeMs: 0,
            diagnostics: [],
            runner: 'epik',
          });
        worker.onmessageerror = () =>
          finish({
            success: false,
            output,
            error: 'Epik worker returned an invalid message',
            compileTimeMs: 0,
            runTimeMs: 0,
            totalTimeMs: 0,
            diagnostics: [],
            runner: 'epik',
          });
        worker.onmessage = ({ data }: MessageEvent<EpikWorkerResponse>) => {
          if (!data || data.id !== requestId) return;
          if (data.type === 'stdout') {
            output += data.chunk;
            options.onStdout?.(data.chunk);
          } else if (data.type === 'result') {
            finish(data.result);
          } else if (data.type === 'error') {
            finish({
              success: false,
              output,
              error: data.error,
              compileTimeMs: 0,
              runTimeMs: 0,
              totalTimeMs: 0,
              diagnostics: [{ line: 1, col: 1, message: data.error, severity: 'error' }],
              runner: 'epik',
            });
          }
        };

        timer = setTimeout(() => {
          finish({
            success: false,
            output,
            error: `Time Limit Exceeded: Terminated after ${timeoutMs}ms (watchdog tripped)`,
            compileTimeMs: 0,
            runTimeMs: timeoutMs,
            totalTimeMs: timeoutMs,
            diagnostics: [],
            runner: 'epik',
          });
        }, timeoutMs);

        worker.postMessage({ id: requestId, code, timeoutMs, ...(options.stdin !== undefined ? { stdin: options.stdin } : {}) } satisfies EpikWorkerRequest);
      };

      try {
        const created = this.createWorkerFn();
        if (created instanceof Promise) {
          created.then(dispatch, (err: unknown) => {
            finish({
              success: false,
              output,
              error: err instanceof Error ? err.message : String(err),
              compileTimeMs: 0,
              runTimeMs: 0,
              totalTimeMs: 0,
              diagnostics: [],
              runner: 'epik',
            });
          });
        } else {
          dispatch(created);
        }
      } catch (err: unknown) {
        finish({
          success: false,
          output,
          error: err instanceof Error ? err.message : String(err),
          compileTimeMs: 0,
          runTimeMs: 0,
          totalTimeMs: 0,
          diagnostics: [],
          runner: 'epik',
        });
      }
    });
  }

  terminate(): void {
    this.terminateWorker();
    for (const cancel of [...this.activePending.values()]) {
      cancel();
    }
    this.activePending.clear();
  }
}

export { EpikRunner as EpikCompilerRunner };
export const epikRunner = new EpikRunner();
