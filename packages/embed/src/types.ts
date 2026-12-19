export type EmbedThemeMode = 'auto' | 'dark' | 'light';
export type EmbedIndentSize = 2 | 4;
export type EmbedFallbackPolicy = 'never' | 'jetbrains';
export type EmbedRunnerMode = 'auto' | 'epik' | 'api';

export interface EmbedDiagnostic {
  line: number;
  col: number;
  endLine?: number;
  endCol?: number;
  message: string;
  severity: 'error' | 'warning' | 'info';
  kind?: 'syntax' | 'type' | 'unsupported' | 'runtime';
  feature?: string;
}

export interface EmbedExecutionResult {
  success: boolean;
  output: string;
  returnValue?: string;
  compileTimeMs: number;
  runTimeMs: number;
  totalTimeMs: number;
  diagnostics: EmbedDiagnostic[];
  unsupportedFeatures?: string[];
  error?: string;
  runner: 'epik' | 'api';
  fallbackUsed?: boolean;
}

export interface EmbedRunOptions {
  timeoutMs?: number;
  filename?: string;
  stdin?: string;
  onStdout?: (chunk: string) => void;
  fallback?: EmbedFallbackPolicy;
}

export interface EmbedRunnerAdapter {
  run(code: string, options?: EmbedRunOptions, preferredMode?: EmbedRunnerMode): Promise<EmbedExecutionResult>;
  runIsolated(code: string, options?: EmbedRunOptions, preferredMode?: EmbedRunnerMode): Promise<EmbedExecutionResult>;
  terminate(): void;
}
