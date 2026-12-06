import type { ExecutionResult } from '../types.ts';
import { analyzeKotlin } from './checker.ts';
import { CodeGenerator } from './codegen.ts';
import { createExecutionRuntime } from './execution-runtime.ts';
export { analyzeKotlin } from './checker.ts';
export type { AnalysisResult, SymbolInfo } from './checker.ts';

export function compileKotlin(source: string) {
  const analysis = analyzeKotlin(source);
  return {
    ...analysis,
    javascript: analysis.diagnostics.some(d => d.severity === 'error')
      ? ''
      : new CodeGenerator(analysis.expressionTypes, analysis.implicitMembers, analysis.callParamNames, analysis.whenBranchSubjectTypes).generate(analysis.program),
  };
}

export async function executeKotlin(source: string, options: { timeoutMs?: number; onStdout?: (chunk: string) => void } = {}): Promise<ExecutionResult> {
  const start = performance.now();
  let compileTimeMs = 0;
  let output = '';
  let diagnostics: ExecutionResult['diagnostics'] = [];
  let unsupportedFeatures: string[] = [];
  try {
    const compiled = compileKotlin(source);
    diagnostics = compiled.diagnostics;
    unsupportedFeatures = [...new Set(diagnostics.filter(d => d.kind === 'unsupported' && d.feature).map(d => d.feature!))];
    compileTimeMs = performance.now() - start;
    if (!compiled.javascript) {
      return {
        success: false,
        output,
        compileTimeMs,
        runTimeMs: 0,
        totalTimeMs: compileTimeMs,
        diagnostics,
        ...(unsupportedFeatures.length ? { unsupportedFeatures } : {}),
        error: diagnostics[0]?.message ?? 'Compilation failed',
        runner: 'epik',
      };
    }
    const runtime = createExecutionRuntime(chunk => {
      if (output.length + chunk.length > 1_000_000) throw new Error('Output limit exceeded (1 MB)');
      output += chunk;
      options.onStdout?.(chunk);
    });
    const deadline = performance.now() + Math.min(2500, Math.max(1, options.timeoutMs ?? 2500));
    let ticks = 0;
    const tick = () => { if ((ticks++ & 1023) === 0 && performance.now() >= deadline) throw new Error('Time Limit Exceeded: 2500ms execution watchdog'); };
    const run = new Function('$R', '$tick', compiled.javascript);
    await run(runtime, tick);
    const totalTimeMs = performance.now() - start;
    return { success: true, output, compileTimeMs, runTimeMs: totalTimeMs - compileTimeMs, totalTimeMs, diagnostics, runner: 'epik' };
  } catch (error) {
    const totalTimeMs = performance.now() - start;
    return {
      success: false,
      output,
      compileTimeMs,
      runTimeMs: totalTimeMs - compileTimeMs,
      totalTimeMs,
      diagnostics,
      ...(unsupportedFeatures.length ? { unsupportedFeatures } : {}),
      error: error instanceof Error ? error.message : String(error),
      runner: 'epik',
    };
  }
}
