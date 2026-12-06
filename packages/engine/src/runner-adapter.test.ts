import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Diagnostic } from './types.ts';
import type { EpikRunner } from './epik-runner.ts';
import type { ApiRunner } from './api-runner.ts';
import { RunnerAdapter } from './runner-adapter.ts';
import { executeKotlin } from './compiler/index.ts';

function makeMockLocal(
  success: boolean,
  overrides: {
    diagnostics?: Diagnostic[];
    unsupportedFeatures?: string[];
    error?: string;
  } = {}
) {
  return {
    id: 'epik' as const,
    name: 'Epik Local',
    isAvailable: vi.fn(async () => true),
    run: vi.fn(async () => ({
      success,
      output: success ? 'local-ok\n' : '',
      error: success ? undefined : (overrides.error ?? 'Unsupported reflection API'),
      compileTimeMs: 1,
      runTimeMs: 1,
      totalTimeMs: 2,
      diagnostics: overrides.diagnostics ?? [],
      ...(overrides.unsupportedFeatures ? { unsupportedFeatures: overrides.unsupportedFeatures } : {}),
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
    const local = makeMockLocal(false, {
      diagnostics: [{ line: 1, col: 1, severity: 'error', kind: 'unsupported', feature: 'reflection', message: 'Reflection not supported' }],
      unsupportedFeatures: ['reflection'],
    });
    const remote = makeMockRemote();
    const adapter = new RunnerAdapter({ localRunner: local, remoteRunner: remote });

    expect(adapter.getRunner().id).toBe('epik');
    const result = await adapter.run('fun main() {}');

    expect(result.success).toBe(false);
    expect(local.run).toHaveBeenCalledOnce();
    expect(remote.run).not.toHaveBeenCalled();
  });

  it('falls back to JetBrains API when fallback="jetbrains" is opted in and local fails due to an unsupported feature', async () => {
    const local = makeMockLocal(false, {
      diagnostics: [{ line: 1, col: 1, severity: 'error', kind: 'unsupported', feature: 'reified-type-parameter', message: 'Reified type parameters are unsupported' }],
      unsupportedFeatures: ['reified-type-parameter'],
    });
    const remote = makeMockRemote();
    const adapter = new RunnerAdapter({ localRunner: local, remoteRunner: remote });

    const result = await adapter.run('inline fun <reified T> f() {}', { fallback: 'jetbrains' });

    expect(local.run).toHaveBeenCalledOnce();
    expect(remote.run).toHaveBeenCalledOnce();
    expect(result.success).toBe(true);
    expect(result.runner).toBe('api');
    expect(result.fallbackUsed).toBe(true);
    expect(result.unsupportedFeatures).toEqual(['reified-type-parameter']);
  });

  it('does not fall back to JetBrains API on regular user syntax/type errors even when fallback="jetbrains"', async () => {
    const local = makeMockLocal(false, {
      diagnostics: [{ line: 1, col: 15, severity: 'error', message: 'Type mismatch: inferred type is String but Int was expected' }],
      error: 'Type mismatch: inferred type is String but Int was expected',
    });
    const remote = makeMockRemote();
    const adapter = new RunnerAdapter({ localRunner: local, remoteRunner: remote });

    const result = await adapter.run('val x: Int = "oops"', { fallback: 'jetbrains' });

    expect(local.run).toHaveBeenCalledOnce();
    expect(remote.run).not.toHaveBeenCalled();
    expect(result.success).toBe(false);
    expect(result.fallbackUsed).toBeUndefined();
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

  it('integrates real executeKotlin results: triggers fallback for reified but not for erased checks or unresolved types', async () => {
    const realLocal = {
      id: 'epik' as const,
      name: 'Epik Local',
      isAvailable: vi.fn(async () => true),
      run: vi.fn((code, opts) => executeKotlin(code, opts)),
      runIsolated: vi.fn((code, opts) => executeKotlin(code, opts)),
      terminate: vi.fn(),
    } as unknown as EpikRunner;
    const remote = makeMockRemote();
    const adapter = new RunnerAdapter({ localRunner: realLocal, remoteRunner: remote });

    const erased = await adapter.run('fun f(x: Any) = x is List<Int>', { fallback: 'jetbrains' });
    expect(erased.success).toBe(false);
    expect(erased.fallbackUsed).toBeUndefined();
    expect(remote.run).not.toHaveBeenCalled();

    const typo = await adapter.run('fun f(x: Any) = x is TypoType', { fallback: 'jetbrains' });
    expect(typo.success).toBe(false);
    expect(typo.fallbackUsed).toBeUndefined();
    expect(remote.run).not.toHaveBeenCalled();

    const reified = await adapter.run('inline fun <reified T> id() {}', { fallback: 'jetbrains' });
    expect(reified.success).toBe(true);
    expect(reified.fallbackUsed).toBe(true);
    expect(reified.unsupportedFeatures).toEqual(['reified-type-parameter']);
    expect(remote.run).toHaveBeenCalledOnce();
  });
});
