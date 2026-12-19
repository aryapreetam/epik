import { parentPort } from 'node:worker_threads';
import { pathToFileURL } from 'node:url';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const enginePath = pathToFileURL(resolve(rootDir, 'packages/engine/dist/index.js')).href;
const { compileKotlin, executeKotlin } = await import(enginePath);

const SENTINEL = '__EPIK_BOX_RESULT__=';

parentPort?.postMessage({ type: 'ready' });

parentPort?.on('message', async (task) => {
  const { id, source, timeoutMs = 400 } = task;
  const start = performance.now();
  try {
    let compiled;
    try {
      compiled = compileKotlin(source);
    } catch (compileCrash) {
      parentPort.postMessage({
        id,
        bucket: 'bad',
        subReason: 'compiler-crash',
        detail: compileCrash instanceof Error ? compileCrash.message : String(compileCrash),
        elapsedMs: performance.now() - start,
      });
      return;
    }

    const errors = compiled.diagnostics.filter((d) => d.severity === 'error');
    if (errors.length > 0 || !compiled.javascript) {
      const first = errors[0];
      const isUnsupported = first?.kind === 'unsupported';
      parentPort.postMessage({
        id,
        bucket: 'declined',
        subReason: isUnsupported ? `unsupported:${first.feature ?? 'unknown'}` : 'compile-rejected',
        detail: first?.message ?? 'Compilation failed without diagnostic',
        elapsedMs: performance.now() - start,
      });
      return;
    }

    const res = await executeKotlin(source, { timeoutMs });
    if (!res.success) {
      const msg = res.error ?? 'Runtime error';
      const isTimeout = msg.includes('Time Limit Exceeded');
      parentPort.postMessage({
        id,
        bucket: 'bad',
        subReason: isTimeout ? 'timeout' : 'runtime-error',
        detail: msg,
        elapsedMs: res.totalTimeMs,
      });
      return;
    }

    const lines = res.output.trimEnd().split('\n');
    const lastLine = lines[lines.length - 1] ?? '';
    if (lastLine === `${SENTINEL}OK`) {
      parentPort.postMessage({
        id,
        bucket: 'pass',
        subReason: 'ok',
        detail: '',
        elapsedMs: res.totalTimeMs,
      });
      return;
    }

    const actual = lastLine.startsWith(SENTINEL) ? lastLine.slice(SENTINEL.length) : res.output.slice(0, 120);
    parentPort.postMessage({
      id,
      bucket: 'bad',
      subReason: 'wrong-output',
      detail: `Expected "OK", got ${JSON.stringify(actual)}`,
      elapsedMs: res.totalTimeMs,
    });
  } catch (err) {
    parentPort.postMessage({
      id,
      bucket: 'bad',
      subReason: 'worker-exception',
      detail: err instanceof Error ? err.message : String(err),
      elapsedMs: performance.now() - start,
    });
  }
});
