import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EpikRunner } from './epik-runner.ts';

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
});
