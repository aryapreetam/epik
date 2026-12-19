export type DiagnosticSeverity = 'error' | 'warning' | 'info';
export type DiagnosticKind = 'syntax' | 'type' | 'unsupported' | 'runtime';

export interface Diagnostic {
  line: number;
  col: number;
  endLine?: number;
  endCol?: number;
  message: string;
  severity: DiagnosticSeverity;
  kind?: DiagnosticKind;
  feature?: string;
}

export interface ExecutionResult {
  success: boolean;
  output: string;
  returnValue?: string;
  compileTimeMs: number;
  runTimeMs: number;
  totalTimeMs: number;
  diagnostics: Diagnostic[];
  unsupportedFeatures?: string[];
  error?: string;
  runner: 'epik' | 'api';
  fallbackUsed?: boolean;
}

export interface RunOptions {
  timeoutMs?: number;
  filename?: string;
  stdin?: string;
  onStdout?: (chunk: string) => void;
  fallback?: FallbackPolicy;
}

export type FallbackPolicy = 'never' | 'jetbrains';

export interface KotlinRunner {
  readonly id: 'epik' | 'api';
  readonly name: string;
  isAvailable(): Promise<boolean>;
  run(code: string, options?: RunOptions): Promise<ExecutionResult>;
  terminate?(): void;
}

export type RunnerMode = 'auto' | 'epik' | 'api';
