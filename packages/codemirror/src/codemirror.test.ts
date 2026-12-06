import { describe, expect, it } from 'vitest';
import { Text } from '@codemirror/state';
import { analyzeKotlin } from '@epik-js/engine/analyzer';
import { inspectTokenContext, normalizeIndentSize, reindentCode, toEditorDiagnostic } from './index.ts';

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

  it('re-indents code losslessly between 2-space and 4-space indentation', () => {
    const twoSpace = 'fun main() {\n  val x = listOf(\n    1,\n    2\n  )\n  println(x)\n}';
    const fourSpace = 'fun main() {\n    val x = listOf(\n        1,\n        2\n    )\n    println(x)\n}';
    expect(reindentCode(twoSpace, 2, 4)).toBe(fourSpace);
    expect(reindentCode(fourSpace, 4, 2)).toBe(twoSpace);
    expect(reindentCode(twoSpace, 2, 2)).toBe(twoSpace);
  });

  it('normalizes indent size to 2 by default and accepts 4', () => {
    expect(normalizeIndentSize(undefined)).toBe(2);
    expect(normalizeIndentSize('2')).toBe(2);
    expect(normalizeIndentSize('4')).toBe(4);
    expect(normalizeIndentSize('8')).toBe(2);
  });

  it('tags unsupported diagnostics with "Epik Local" and regular errors with "Kotlin"', () => {
    const source = 'inline fun <reified T> id() {}\nfun bad() { val x: Int = "oops" }';
    const doc = Text.of(source.split('\n'));
    const analysis = analyzeKotlin(source);
    const mapped = analysis.diagnostics.map((diag) => toEditorDiagnostic(doc, diag));

    const unsupportedDiag = mapped.find((d) => d.message.includes('reified'));
    const typeDiag = mapped.find((d) => d.message.includes('Type mismatch'));

    expect(unsupportedDiag?.source).toBe('Epik Local');
    expect(typeDiag?.source).toBe('Kotlin');
  });
});
