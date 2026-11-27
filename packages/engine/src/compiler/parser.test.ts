import { describe, expect, it } from 'vitest';
import { parseKotlin } from './parser.ts';
import { CodeGenerator } from './codegen.ts';
import { benchmarks } from './benchmarks.ts';

describe('clean-room Kotlin parser', () => {
  it('parses nested string templates and escapes', () => {
    const parsed = parseKotlin('fun main() { println("result: ${listOf("x").first()}") }');
    expect(parsed.diagnostics).toEqual([]);
  });

  it('reports invalid single non-null assertion with exact location', () => {
    const parsed = parseKotlin('fun main() {\n  val x = listOf(1)\n  println(x[0]!)\n}');
    expect(parsed.diagnostics[0]).toMatchObject({ line: 3, col: 15, endLine: 3, endCol: 16 });
  });

  it('supports nested generic types and function parameters', () => {
    expect(
      parseKotlin('fun f(x: HashMap<Int, List<Long>>, p: (Int) -> Boolean): Boolean = p(2)').diagnostics
    ).toEqual([]);
  });

  it('rejects unterminated strings and comments', () => {
    expect(parseKotlin('val x = "oops').diagnostics[0].message).toContain('Unterminated');
    expect(parseKotlin('/* oops').diagnostics[0].message).toContain('Unterminated');
  });

  it('keeps string contents as escaped data in JavaScript output', () => {
    const program = parseKotlin('fun main() { println("\\\"; globalThis.pwned = true; //") }');
    expect(program.diagnostics).toEqual([]);
    const js = new CodeGenerator(new Map()).generate(program);
    expect(() => new Function('$R', '$tick', js)).not.toThrow();
    expect(js).toContain('\\"; globalThis.pwned');
  });

  for (const benchmark of benchmarks) {
    it(`parses and emits benchmark: ${benchmark.suite} / ${benchmark.name}`, () => {
      const program = parseKotlin(benchmark.code);
      expect(program.diagnostics).toEqual([]);
      expect(() => new Function('$R', '$tick', new CodeGenerator(new Map()).generate(program))).not.toThrow();
    });
  }
});
