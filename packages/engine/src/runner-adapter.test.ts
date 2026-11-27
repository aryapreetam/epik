import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EpikRunner } from './epik-runner.ts';
import type { ApiRunner } from './api-runner.ts';
import { RunnerAdapter } from './runner-adapter.ts';

function makeMockLocal(success: boolean) {
  return {
    id: 'epik' as const,
    name: 'Epik Local',
    isAvailable: vi.fn(async () => true),
    run: vi.fn(async () => ({
      success,
      output: success ? 'local-ok\n' : '',
      error: success ? undefined : 'Unsupported reflection API',
      compileTimeMs: 1,
      runTimeMs: 1,
      totalTimeMs: 2,
      diagnostics: [],
      runner: 'epik' as const,
    })),
    runIsolated: vi.fn(async () => ({
      success,
      output: 'isolated-ok\n',
      compileTimeMs: 1,
      runTimeMs: 1,
      totalTimeMs: 2,
      diagnostics: [],
      runner: 'epik' as const,
    })),
    terminate: vi.fn(),
  } as unknown as EpikRunner;
}

function makeMockRemote() {
  return {
    id: 'api' as const,
    name: 'JetBrains API',
    isAvailable: vi.fn(async () => true),
    run: vi.fn(async () => ({
      success: true,
      output: 'remote-ok\n',
      compileTimeMs: 800,
      runTimeMs: 400,
      totalTimeMs: 1200,
      diagnostics: [],
      runner: 'api' as const,
    })),
  } as unknown as ApiRunner;
}

describe('RunnerAdapter', () => {
  beforeEach(() => vi.clearAllMocks());

  it('uses Epik locally by default and never falls back to the cloud unless opted in', async () => {
    const local = makeMockLocal(false);
    const remote = makeMockRemote();
    const adapter = new RunnerAdapter({ localRunner: local, remoteRunner: remote });

    expect(adapter.getRunner().id).toBe('epik');
    const result = await adapter.run('fun main() {}');

    expect(result.success).toBe(false);
    expect(local.run).toHaveBeenCalledOnce();
    expect(remote.run).not.toHaveBeenCalled();
  });

  it('falls back to JetBrains API only when fallback="jetbrains" is opted in and local fails', async () => {
    const local = makeMockLocal(false);
    const remote = makeMockRemote();
    const adapter = new RunnerAdapter({ localRunner: local, remoteRunner: remote });

    const result = await adapter.run('fun main() {}', { fallback: 'jetbrains' });

    expect(local.run).toHaveBeenCalledOnce();
    expect(remote.run).toHaveBeenCalledOnce();
    expect(result.success).toBe(true);
    expect(result.runner).toBe('api');
    expect(result.fallbackUsed).toBe(true);
  });

  it('does not call JetBrains API when local succeeds even with fallback="jetbrains"', async () => {
    const local = makeMockLocal(true);
    const remote = makeMockRemote();
    const onStdout = vi.fn();
    const adapter = new RunnerAdapter({ localRunner: local, remoteRunner: remote });

    const result = await adapter.run('fun main() {}', { fallback: 'jetbrains', onStdout });

    expect(local.run).toHaveBeenCalledOnce();
    expect(remote.run).not.toHaveBeenCalled();
    expect(result.output).toBe('local-ok\n');
    expect(onStdout).toHaveBeenCalledWith('local-ok\n');
  });

  it('respects explicit api mode and isolated execution', async () => {
    const local = makeMockLocal(true);
    const remote = makeMockRemote();
    const adapter = new RunnerAdapter({ localRunner: local, remoteRunner: remote });

    await adapter.run('code', {}, 'api');
    await adapter.runIsolated('code', {}, 'epik');

    expect(remote.run).toHaveBeenCalledOnce();
    expect(local.runIsolated).toHaveBeenCalledOnce();
  });
});
