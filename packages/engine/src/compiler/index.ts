import type { ExecutionResult } from '../types.js';
import { analyzeKotlin } from './checker.js';
import { CodeGenerator } from './codegen.js';
import { createExecutionRuntime } from './execution-runtime.js';
export { analyzeKotlin } from './checker.js';
export type { AnalysisResult, SymbolInfo } from './checker.js';

export function compileKotlin(source: string) {
  const analysis = analyzeKotlin(source);
  return {
    ...analysis,
    javascript: analysis.diagnostics.some(d => d.severity === 'error')
      ? ''
      : new CodeGenerator(
          analysis.expressionTypes,
          analysis.implicitMembers,
          analysis.callParamNames,
          analysis.whenBranchSubjectTypes,
          analysis.companionImplicitMembers,
          analysis.callCtorIndices,
          analysis.implicitMemberDepths,
          analysis.inheritedDefaults,
          analysis.privateTargets,
          analysis.inheritedBridges,
          analysis.resolvedExtensions,
          analysis.varargCalls,
          analysis.assignOpNodes,
          analysis.invokeCalls,
          analysis.inlineLambdaArgs,
          analysis.erasedCastTargets,
          analysis.indexSetExtensions,
          analysis.indexSetOverloads,
          analysis.forIteratorOps,
          analysis.overloadKeys,
          analysis.resolvedOverloads,
          analysis.extImplicitMembers,
        ).generate(analysis.program),
  };
}

export async function executeKotlin(source: string, options: { timeoutMs?: number; stdin?: string; onStdout?: (chunk: string) => void } = {}): Promise<ExecutionResult> {
  const start = performance.now();
  let compileTimeMs = 0;
  let output = '';
  let diagnostics: ExecutionResult['diagnostics'] = [];
  let unsupportedFeatures: string[] = [];
  const timeoutMs = Math.min(2500, Math.max(1, options.timeoutMs ?? 2500));
  let settled = false;
  let watchdogTimer: ReturnType<typeof setTimeout> | undefined;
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
      if (settled) return;
      if (output.length + chunk.length > 1_000_000) throw new Error('Output limit exceeded (1 MB)');
      output += chunk;
      options.onStdout?.(chunk);
    }, options.stdin);
    const deadline = performance.now() + timeoutMs;
    let ticks = 0;
    const tick = () => {
      if ((ticks++ & 1023) === 0 && performance.now() >= deadline) {
        throw new Error(`Time Limit Exceeded: ${timeoutMs}ms execution watchdog`);
      }
    };
    const run = new Function('$R', '$tick', compiled.javascript);
    const timeoutPromise = new Promise<never>((_, reject) => {
      watchdogTimer = setTimeout(() => {
        reject(new Error(`Time Limit Exceeded: ${timeoutMs}ms execution watchdog`));
      }, timeoutMs);
    });
    await Promise.race([Promise.resolve(run(runtime, tick)), timeoutPromise]);
    settled = true;
    const totalTimeMs = performance.now() - start;
    return { success: true, output, compileTimeMs, runTimeMs: totalTimeMs - compileTimeMs, totalTimeMs, diagnostics, runner: 'epik' };
  } catch (error) {
    settled = true;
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
  } finally {
    settled = true;
    if (watchdogTimer !== undefined) clearTimeout(watchdogTimer);
  }
}
