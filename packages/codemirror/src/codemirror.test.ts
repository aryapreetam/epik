import { describe, expect, it } from 'vitest';
import { Text } from '@codemirror/state';
import { analyzeKotlin } from '@epik-js/engine/analyzer';
import { inspectTokenContext, toEditorDiagnostic } from './index.ts';

describe('@epik-js/codemirror', () => {
  it('maps semantic compiler diagnostics to exact CodeMirror offsets', () => {
    const source = 'fun main() {\n  val x: Int = "bad"\n}';
    const doc = Text.of(source.split('\n'));
    const analysis = analyzeKotlin(source);
    expect(analysis.diagnostics.length).toBeGreaterThan(0);

    const mapped = toEditorDiagnostic(doc, analysis.diagnostics[0]);
    expect(mapped.severity).toBe('error');
    expect(mapped.from).toBeGreaterThan(0);
    expect(mapped.to).toBeGreaterThan(mapped.from);
    expect(mapped.message).toContain('Type mismatch');
  });

  it('infers member receiver type for Kotlin stdlib completion', () => {
    const code = 'fun main() {\n  val nums = listOf(1, 2, 3)\n  nums.\n}';
    const cursor = code.indexOf('nums.') + 'nums.'.length;
    const inspection = inspectTokenContext(code, cursor);
    expect(inspection?.contextType).toBe('member');
    expect(inspection?.receiverType).toBe('List');
  });
});
