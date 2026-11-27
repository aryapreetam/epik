import type { Diagnostic, ExecutionResult, KotlinRunner, RunOptions } from './types.ts';

export const DEFAULT_JETBRAINS_ENDPOINT = 'https://api.kotlinlang.org/api/2.1.20/compiler/run';

interface JetBrainsDiagnostic {
  interval?: {
    start: { line: number; ch: number };
    end: { line: number; ch: number };
  };
  message: string;
  severity: 'ERROR' | 'WARNING' | 'INFO';
}

interface JetBrainsResponse {
  errors?: Record<string, JetBrainsDiagnostic[]>;
  exception?: {
    fullName?: string;
    message?: string;
    stackTrace?: string;
  } | null;
  jvmByteCode?: string | null;
  text?: string;
}

export interface ApiRunnerOptions {
  endpoint?: string;
  versionsEndpoint?: string;
}

export class ApiRunner implements KotlinRunner {
  readonly id = 'api' as const;
  readonly name = 'JetBrains Remote Compiler (Cloud)';
  private readonly endpoint: string;
  private readonly versionsEndpoint: string;

  constructor(options: ApiRunnerOptions = {}) {
    this.endpoint = options.endpoint ?? DEFAULT_JETBRAINS_ENDPOINT;
    this.versionsEndpoint = options.versionsEndpoint ?? 'https://api.kotlinlang.org/versions';
  }

  async isAvailable(): Promise<boolean> {
    try {
      const res = await fetch(this.versionsEndpoint, { method: 'GET' });
      return res.ok;
    } catch {
      return false;
    }
  }

  async run(code: string, options: RunOptions = {}): Promise<ExecutionResult> {
    const t0 = performance.now();
    const filename = options.filename || 'File.kt';

    let targetCode = code;
    let isWrapped = false;
    if (!/\bfun\s+main\b/.test(code)) {
      targetCode = `fun main() {\n    ${code.trim()}\n}`;
      isWrapped = true;
    }

    try {
      const controller = new AbortController();
      const timeoutMs = options.timeoutMs ?? 8000;
      const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

      const response = await fetch(this.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
        },
        body: JSON.stringify({
          args: '',
          files: [
            {
              name: filename,
              text: targetCode,
              publicId: '',
            },
          ],
          confType: 'java',
        }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error(`JetBrains API returned HTTP ${response.status}: ${response.statusText}`);
      }

      const data: JetBrainsResponse = await response.json();
      const totalTimeMs = Math.round((performance.now() - t0) * 100) / 100;

      const diagnostics: Diagnostic[] = [];
      const fileErrors = data.errors?.[filename] || [];
      for (const err of fileErrors) {
        const rawLine = (err.interval?.start.line ?? 0) + 1;
        const line = isWrapped ? Math.max(1, rawLine - 1) : rawLine;
        diagnostics.push({
          line,
          col: (err.interval?.start.ch ?? 0) + 1,
          message: err.message,
          severity: err.severity.toLowerCase() as Diagnostic['severity'],
        });
      }

      let stdout = '';
      if (data.text) {
        stdout = data.text
          .replace(/<outStream>/g, '')
          .replace(/<\/outStream>/g, '')
          .replace(/<errStream>/g, '')
          .replace(/<\/errStream>/g, '');
      }

      if (options.onStdout && stdout) {
        options.onStdout(stdout);
      }

      let errorMsg: string | undefined;
      if (data.exception) {
        errorMsg = `${data.exception.fullName || 'Exception'}: ${data.exception.message || ''}`;
      } else if (diagnostics.some((d) => d.severity === 'error')) {
        errorMsg = diagnostics
          .filter((d) => d.severity === 'error')
          .map((d) => `Line ${d.line}:${d.col}: ${d.message}`)
          .join('\n');
      }

      return {
        success: !errorMsg,
        output: stdout,
        compileTimeMs: Math.round(totalTimeMs * 0.7),
        runTimeMs: Math.round(totalTimeMs * 0.3),
        totalTimeMs,
        diagnostics,
        error: errorMsg,
        runner: 'api',
      };
    } catch (err: unknown) {
      const totalTimeMs = Math.round((performance.now() - t0) * 100) / 100;
      const message = err instanceof Error ? err.message : 'Remote API execution failed';
      return {
        success: false,
        output: '',
        compileTimeMs: 0,
        runTimeMs: 0,
        totalTimeMs,
        diagnostics: [{ line: 1, col: 1, message, severity: 'error' }],
        error: message,
        runner: 'api',
      };
    }
  }
}

export const apiRunner = new ApiRunner();
