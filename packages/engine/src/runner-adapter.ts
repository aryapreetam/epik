import type { ExecutionResult, FallbackPolicy, KotlinRunner, RunOptions, RunnerMode } from './types.ts';
import { apiRunner, type ApiRunner } from './api-runner.ts';
import { epikRunner, type EpikRunner } from './epik-runner.ts';

export interface RunnerAdapterOptions {
  localRunner?: EpikRunner;
  remoteRunner?: ApiRunner;
  mode?: RunnerMode;
  defaultFallback?: FallbackPolicy;
}

export class RunnerAdapter {
  private activeMode: RunnerMode;
  private readonly localRunner: EpikRunner;
  private readonly remoteRunner: ApiRunner;
  private readonly defaultFallback: FallbackPolicy;

  constructor(options: RunnerAdapterOptions = {}) {
    this.localRunner = options.localRunner ?? epikRunner;
    this.remoteRunner = options.remoteRunner ?? apiRunner;
    this.activeMode = options.mode ?? 'auto';
    this.defaultFallback = options.defaultFallback ?? 'never';
  }

  setMode(mode: RunnerMode): void {
    this.activeMode = mode;
  }

  getMode(): RunnerMode {
    return this.activeMode;
  }

  getRunner(mode: RunnerMode = this.activeMode): KotlinRunner {
    if (mode === 'api') return this.remoteRunner;
    return this.localRunner;
  }

  async run(code: string, options: RunOptions = {}, preferredMode?: RunnerMode): Promise<ExecutionResult> {
    const mode = preferredMode ?? this.activeMode;
    if (mode === 'api') {
      return this.remoteRunner.run(code, options);
    }

    const fallback = options.fallback ?? this.defaultFallback;
    if (fallback !== 'jetbrains') {
      return this.localRunner.run(code, options);
    }

    // Opt-in remote fallback: buffer stdout locally until we know whether local succeeded
    // so fallback output never interleaves with partial local output.
    const localResult = await this.localRunner.run(code, { ...options, onStdout: undefined });
    if (localResult.success) {
      if (localResult.output) options.onStdout?.(localResult.output);
      return localResult;
    }

    const remoteResult = await this.remoteRunner.run(code, options);
    return {
      ...remoteResult,
      fallbackUsed: true,
    };
  }

  runIsolated(code: string, options: RunOptions = {}, preferredMode?: RunnerMode): Promise<ExecutionResult> {
    const mode = preferredMode ?? this.activeMode;
    if (mode === 'api') return this.remoteRunner.run(code, options);
    return this.localRunner.runIsolated(code, options);
  }

  terminate(): void {
    this.localRunner.terminate();
  }
}

export const runnerAdapter = new RunnerAdapter();
