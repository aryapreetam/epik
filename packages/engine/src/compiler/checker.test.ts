import { describe, expect, it } from 'vitest';
import { analyzeKotlin, analyzeProgram, type AnalysisResult } from './checker.js';
import { diagnostic, type Node } from './ast.js';
import { parseKotlin } from './parser.js';

function valid(source: string): AnalysisResult {
  const result = analyzeKotlin(source);
  expect(result.diagnostics).toEqual([]);
  return result;
}
function symbol(result: AnalysisResult, name: string) {
  const found = result.symbols.find(s => s.name === name);
  expect(found, `symbol ${name}`).toBeDefined();
  return found!;
}
function typeAt(result: AnalysisResult, text: string, kind?: Node['kind']): string | undefined {
  const entry = [...result.expressionTypes].find(([node]) => result.program.source.slice(node.start, node.end) === text && (!kind || node.kind === kind));
  expect(entry, `type of ${text}`).toBeDefined();
  return entry?.[1];
}
function locatedError(marked: string, message: string) {
  const start = marked.indexOf('«'), end = marked.indexOf('»') - 1;
  expect(start).toBeGreaterThanOrEqual(0);
  const source = marked.replace('«', '').replace('»', '');
  const result = analyzeKotlin(source);
  expect(result.program.diagnostics).toEqual([]);
  expect(result.diagnostics).toContainEqual(diagnostic(source, { start, end }, message));
  return result;
}
function allNodes(value: unknown): Node[] {
  if (!value || typeof value !== 'object') return [];
  const children = Object.values(value).flatMap(allNodes);
  return 'kind' in value && 'start' in value ? [value as Node, ...children] : children;
}

describe('checker API and recovery', () => {
  it('analyzes an existing AST without replacing nodes or mutating parser diagnostics', () => {
    const program = parseKotlin('val value = listOf(1, 2).map { it + 1 }\nprintln(value)');
    const before = structuredClone(program);
    const result = analyzeProgram(program);
    expect(result.program).toBe(program);
    expect(program).toEqual(before);
    expect(result.diagnostics).toEqual([]);
    for (const node of allNodes(program.body)) expect(result.expressionTypes.has(node), `${node.kind} at ${node.start}`).toBe(true);
    expect(symbol(result, 'value').type).toBe('List<Int>');
  });

  it('preserves surviving symbols and parser diagnostics in incomplete autocomplete input', () => {
    const source = 'val before = 1\nval unfinished =\nval after = "ok"\nbefore.';
    const program = parseKotlin(source);
    const original = [...program.diagnostics];
    const result = analyzeProgram(program);
    expect(original.length).toBeGreaterThan(0);
    expect(result.diagnostics).toEqual(expect.arrayContaining(original));
    expect(program.diagnostics).toEqual(original);
    expect(symbol(result, 'before').type).toBe('Int');
    // Recovery belongs to the parser: every declaration it retains is still analyzed.
    for (const node of program.body) if (node.kind === 'variable') expect(result.symbols.some(s => node.names.includes(s.name))).toBe(true);
  });

  it('survives unsupported postfix ! without changing parser recovery', () => {
    const program = parseKotlin('val before = 1\nval broken = before!\nval after = 2');
    const original = structuredClone(program);
    const result = analyzeProgram(program);
    expect(program).toEqual(original);
    expect(symbol(result, 'before').type).toBe('Int');
    for (const node of allNodes(program.body)) expect(result.expressionTypes.has(node)).toBe(true);
  });

  it('does not execute infinite loops while checking them', () => {
    const result = valid('fun forever(): Int { while (true) { println("still checking") } }');
    expect(symbol(result, 'forever').type).toBe('()->Int');
  });
});

describe('source-located diagnostics', () => {
  it.each([
    ['fun wrong(): Int {\n  return «"text"»\n}', 'Type mismatch: inferred type is String but Int was expected'],
    ['fun wrong(): Int = «"text"»', 'Type mismatch: inferred type is String but Int was expected'],
    ['val value: Int = «"text"»', 'Type mismatch: inferred type is String but Int was expected'],
    ['fun consume(n: Int) {}\nconsume(«"text"»)', 'Type mismatch: inferred type is String but Int was expected'],
    ['fun consume(n: Int) {}\nconsume(n = «"text"»)', 'Type mismatch: inferred type is String but Int was expected'],
    ['fun wrong(): Int { return «null» }', 'Type mismatch: inferred type is Nothing? but Int was expected'],
    ['fun wrong(): Int { «return» }', 'Type mismatch: inferred type is Unit but Int was expected'],
    ['fun «wrong»(): Int { val n = 1 }', "A 'return' expression is required in a function with a block body"],
    ['fun «wrong»(ok: Boolean): Int { if (ok) { return 1 } }', "A 'return' expression is required in a function with a block body"],
    ['val n = 1\n«n» = 2', 'Val cannot be reassigned'],
    ['val n = 1\n«n» += 2', 'Val cannot be reassigned'],
    ['val n = 1\n«n»++', 'Val cannot be reassigned'],
    ['val n = 1\n--«n»', 'Val cannot be reassigned'],
    ['fun change(n: Int) { «n»++ }', 'Val cannot be reassigned'],
    ['println(«missing»)', 'Unresolved reference: missing'],
    ['val word = "hello"\nword.«notAMethod»()', 'Unresolved reference: notAMethod'],
    ['val word: String? = null\n«word».length', 'Only safe (?.) or non-null asserted (!!.) calls are allowed on a nullable receiver of type String?'],
    ['val word: String? = null\n«word».uppercase()', 'Only safe (?.) or non-null asserted (!!.) calls are allowed on a nullable receiver of type String?'],
    ['val values: IntArray? = null\n«values»[0]', 'Only safe (?.) or non-null asserted (!!.) calls are allowed on a nullable receiver of type IntArray?'],
    ['var n = 1\nn = «"text"»', 'Type mismatch: inferred type is String but Int was expected'],
    ['val values = intArrayOf(1)\nvalues[0] = «"text"»', 'Type mismatch: inferred type is String but Int was expected'],
    ['val values = mutableListOf(1)\nvalues.add(«"text"»)', 'Type mismatch: inferred type is String but Int was expected'],
    ['fun consume(n: Int) {}\n«consume»()', 'No value passed for parameter n'],
    ['fun consume(n: Int) {}\nconsume(1, «2»)', 'Too many arguments'],
    ['fun consume(n: Int) {}\nconsume(other = «1»)', 'Cannot find a parameter with this name: other'],
    ['fun consume(n: Int = «"text"») {}', 'Type mismatch: inferred type is String but Int was expected'],
  ])('%s', (source, message) => { locatedError(source, message); });

  it('suppresses cascades through an unknown expression', () => {
    const result = locatedError('fun answer(): Int {\n return «missing».noSuchMethod()[0] + 1\n}', 'Unresolved reference: missing');
    expect(result.diagnostics).toHaveLength(1);
    expect(typeAt(result, 'missing.noSuchMethod()[0] + 1')).toBe('Unknown');
  });

  it('reports only the first unknown member of a chain', () => {
    const result = locatedError('val value: Int = "ok".«missing»().another().length', 'Unresolved reference: missing');
    expect(result.diagnostics).toHaveLength(1);
  });
});

describe('numeric and nullable expression types', () => {
  it.each([
    ['7 / 2', 'Int'], ['7L / 2', 'Long'], ['7 / 2.0', 'Double'], ['7L + 2', 'Long'],
    ['2 + 7L', 'Long'], ['7L + 2.0', 'Double'], ['7 % 2', 'Int'], ["'z' - 'a'", 'Int'],
    ["'a' + 1", 'Char'], ["'z' - 1", 'Char'], ['-7L', 'Long'], ['7 shl 1', 'Int'],
    ['"count: " + 2', 'String'], ['1..3', 'IntRange'], ['1L..3L', 'LongRange'], ["'a'..'z'", 'CharRange'],
  ])('infers %s as %s', (expression, type) => {
    const result = valid(`val answer = ${expression}`);
    expect(symbol(result, 'answer').type).toBe(type);
    expect(typeAt(result, expression)).toBe(type);
  });

  it('tracks safe calls, assertion, Elvis and nested nullable member chains', () => {
    const result = valid(`val text: String? = null
val length = text?.trim()?.length
val fallback = text?.length ?: 0
val asserted = text!!.length
val mapped = text?.let { it.length }
val rendered = text.toString()`);
    expect(symbol(result, 'length').type).toBe('Int?');
    expect(symbol(result, 'fallback').type).toBe('Int');
    expect(symbol(result, 'asserted').type).toBe('Int');
    expect(symbol(result, 'mapped').type).toBe('Int?');
    expect(symbol(result, 'rendered').type).toBe('String');
    expect(typeAt(result, 'text!!')).toBe('String');
  });

  it('accepts null returns for nullable functions and infers nullable branches', () => {
    const result = valid(`fun maybe(ok: Boolean): Int? { if (ok) { return 1 } else { return null } }
val value = if (true) { 1 } else { null }`);
    expect(symbol(result, 'value').type).toBe('Int?');
  });

  it('smart casts null checks, short-circuit conditions and type checks', () => {
    valid(`fun length(text: String?): Int {
  if (text != null && text.length > 0) { return text.length }
  if (text == null) { return 0 } else { return text.length }
}
fun size(value: Any): Int {
  if (value is String) { return value.length } else { return 0 }
}`);
  });
});

describe('collections, lambdas, member chains and iteration', () => {
  it('propagates collection element types through inferred lambda parameters and chains', () => {
    const result = valid(`val parsed = "1,2,3".split(",").map { it.toInt() }.filter { it > 1 }.sorted()
val total = parsed.sum()
val joined = parsed.joinToString(separator = ",") { it.toString() }
for (item in parsed) { val doubled = item * 2 }`);
    expect(symbol(result, 'parsed').type).toBe('List<Int>');
    expect(symbol(result, 'total').type).toBe('Int');
    expect(symbol(result, 'joined').type).toBe('String');
    expect(symbol(result, 'item').type).toBe('Int');
    expect(symbol(result, 'doubled').type).toBe('Int');
    expect(typeAt(result, 'it.toInt()')).toBe('Int');
    expect(result.symbols.filter(s => s.name === 'it').map(s => s.type)).toEqual(['String', 'Int', 'Int']);
    for (const node of allNodes(result.program.body)) expect(result.expressionTypes.has(node), `${node.kind} at ${node.start}`).toBe(true);
  });

  it('infers maps, entries, nullable lookup, mutation and destructuring', () => {
    const result = valid(`val table = hashMapOf("one" to 1, "two" to 2)
val entries = table.entries
val firstKey = table.entries.first().key
val found = table["one"]
table["three"] = 3
val previous = table.put("four", 4)
val fetched = table.getOrPut("five") { 5 }
for (entry in table) { val key = entry.key; val value = entry.value }
for ((key2, value2) in table.entries) { println(key2 + value2) }`);
    const expected = { table: 'HashMap<String,Int>', entries: 'Set<Entry<String,Int>>', firstKey: 'String', found: 'Int?', previous: 'Int?', fetched: 'Int', entry: 'Entry<String,Int>', key: 'String', value: 'Int', key2: 'String', value2: 'Int' };
    for (const [name, type] of Object.entries(expected)) expect(symbol(result, name).type).toBe(type);
  });

  it('preserves explicit generic constructors and expected empty collection types', () => {
    const result = valid(`val map = HashMap<String,Int>()
map.put("one", 1)
val list: List<Int> = emptyList()
val values = arrayOf<String>("a", "b")
val nullableValues = arrayOfNulls<String>(2)
val nested = listOf(listOf(1, 2))`);
    expect(symbol(result, 'map').type).toBe('HashMap<String,Int>');
    expect(symbol(result, 'values').type).toBe('Array<String>');
    expect(symbol(result, 'nullableValues').type).toBe('Array<String?>');
    expect(symbol(result, 'nested').type).toBe('List<List<Int>>');
    expect(typeAt(result, 'emptyList()')).toBe('List<Int>');
  });

  it('infers object arrays, primitive arrays and each loop variable', () => {
    const result = valid(`val items = Array(3) { index -> index.toString() }
val ints = IntArray(3) { it * 2 }
val longs = longArrayOf(1L, 2L)
val words = arrayOf("hello", "world")
for (word in words) { println(word.length) }
for (number in ints) { println(number / 2) }
for (letter in "abc") { println(letter.code) }
for (ranged in 1L..3L) { println(ranged) }
for ((index, value) in items.withIndex()) { println(index); println(value.length) }`);
    const expected = { items: 'Array<String>', ints: 'IntArray', longs: 'LongArray', words: 'Array<String>', word: 'String', number: 'Int', letter: 'Char', ranged: 'Long', index: 'Int', value: 'String' };
    for (const [name, type] of Object.entries(expected)) expect(symbol(result, name).type).toBe(type);
  });

  it('infers higher-order generic results for grouping, folding and flattening', () => {
    const result = valid(`val numbers = listOf(1, 2, 3)
val grouped = numbers.groupBy { it.toString() }
val mapped = numbers.associateWith { it.toString() }
val total = numbers.fold(0) { acc, number -> acc + number }
val flattened = numbers.flatMap { listOf(it, it + 1) }
val filtered = listOf("x", null).filterNotNull()
val scaled = mapOf("x" to 1).mapValues { it.value.toLong() }`);
    const expected = { grouped: 'Map<String,List<Int>>', mapped: 'Map<Int,String>', total: 'Int', flattened: 'List<Int>', filtered: 'List<String>', scaled: 'Map<String,Long>' };
    for (const [name, type] of Object.entries(expected)) expect(symbol(result, name).type).toBe(type);
  });

  it('uses a function-typed parameter when checking calls and lambdas', () => {
    const result = valid(`fun select(value: Int, predicate: (Int)->Boolean): Boolean { return predicate(value) }
val accepted = select(3) { number -> number > 0 }
val implicit = select(4) { it % 2 == 0 }
val predicate: (Int)->Boolean = { it > 0 }
val direct = predicate(1)`);
    expect(symbol(result, 'predicate').type).toBe('(Int)->Boolean');
    expect(symbol(result, 'number').type).toBe('Int');
    expect(symbol(result, 'accepted').type).toBe('Boolean');
    expect(symbol(result, 'direct').type).toBe('Boolean');
  });

  it('locates mismatched arguments to function values', () => {
    locatedError('fun select(predicate: (Int)->Boolean): Boolean { return predicate(«"bad"») }', 'Type mismatch: inferred type is String but Int was expected');
  });

  it('locates a mismatched lambda result', () => {
    locatedError('fun select(predicate: (Int)->Boolean) {}\nselect { «"bad"» }', 'Type mismatch: inferred type is String but Boolean was expected');
  });

  it('accepts ordinary stdlib operations without unknown-method diagnostics', () => {
    valid(`val values = mutableListOf(3, 1, 2)
values.add(4)
values.sort()
values.removeAt(0)
values.forEach { println(it) }
val chosen = values.firstOrNull { it > 2 } ?: 0
val copy = values.toIntArray().copyOf()
val result = " Hello ".trim().lowercase().replace("h", "H").substring(0, 2)
val builder = StringBuilder().append(result).append(chosen).reverse().toString()
val matched = Regex("a+").matches("aaa")
val digit = '7'.digitToInt()
val maximum = Int.MAX_VALUE`);
  });
});

describe('lexical scopes, declarations and class members', () => {
  it('keeps separate symbols and expression types for shadowed variables', () => {
    const result = valid(`val value = 1
fun outer(value: String): Int {
  val length = value.length
  if (true) { val value = 3L; println(value + 1) }
  return length
}
val outside = value + 1`);
    const values = result.symbols.filter(s => s.name === 'value');
    expect(values.map(s => s.type)).toEqual(['Int', 'String', 'Long']);
    expect(values.map(s => s.kind)).toEqual(['variable', 'parameter', 'variable']);
    const [global, parameter, local] = values;
    expect(global.scopeStart).toBe(0);
    expect(global.scopeEnd).toBe(result.program.source.length);
    expect(local.scopeStart).toBeGreaterThan(parameter.scopeStart);
    expect(local.scopeEnd).toBeLessThan(parameter.scopeEnd);
    expect(symbol(result, 'outside').type).toBe('Int');
    for (const item of values) expect(result.program.source.slice(item.start, item.end)).toBe('value');
  });

  it('does not leak block variables, loop variables, parameters or catch parameters', () => {
    for (const [declaration, name] of [
      ['if (true) { val hidden = 1 }', 'hidden'],
      ['for (item in listOf(1)) { println(item) }', 'item'],
      ['fun f(param: Int) {}', 'param'],
      ['try { println(1) } catch (err: Exception) { println(err.message) }', 'err'],
    ]) locatedError(`${declaration}\nprintln(«${name}»)`, `Unresolved reference: ${name}`);
  });

  it('supports local forward function declarations and inferred return types', () => {
    const result = valid(`fun outer(): Int {
  val result = later(2)
  fun later(n: Int) = n + 1
  return result
}
val top = future()
fun future() = "ready"`);
    expect(symbol(result, 'later').type).toBe('(Int)->Int');
    expect(symbol(result, 'result').type).toBe('Int');
    expect(symbol(result, 'top').type).toBe('String');
    expect(result.symbols.filter(s => s.name === 'n')).toHaveLength(1);
  });

  it('handles mutually recursive explicitly typed functions without recursing forever', () => {
    valid(`fun even(n: Int): Boolean { if (n == 0) { return true } else { return odd(n - 1) } }
fun odd(n: Int): Boolean { if (n == 0) { return false } else { return even(n - 1) } }`);
  });

  it('resolves constructors, fields, mutable members and implicit method receivers', () => {
    const result = valid(`class Counter(var value: Int, val label: String) {
  var step = 1
  fun next(): Int { value += step; return read() }
  fun read(): Int { return this.value }
  fun rename(label: String): String { return label.uppercase() }
}
val counter = Counter(1, "counter")
counter.value++
counter.step = 2
val after = counter.next()
val caption = counter.rename("new").lowercase()`);
    expect(symbol(result, 'Counter').kind).toBe('class');
    expect(symbol(result, 'counter').type).toBe('Counter');
    expect(symbol(result, 'step').type).toBe('Int');
    expect(symbol(result, 'step').isVal).toBe(false);
    expect(symbol(result, 'after').type).toBe('Int');
    expect(symbol(result, 'caption').type).toBe('String');
    expect(typeAt(result, 'this.value')).toBe('Int');
    for (const node of allNodes(result.program.body)) expect(result.expressionTypes.has(node), `${node.kind} at ${node.start}`).toBe(true);
  });

  it('checks constructor arguments and val fields', () => {
    locatedError('class Box(val value: Int)\nval box = Box(«"bad"»)', 'Type mismatch: inferred type is String but Int was expected');
    locatedError('class Box(val value: Int)\nval box = Box(1)\nbox.«value»++', 'Val cannot be reassigned');
    locatedError('class Box(val value: Int) { fun change() { «value» = 2 } }', 'Val cannot be reassigned');
  });

  it('does not expose constructor-only parameters as properties', () => {
    locatedError('class Box(seed: Int) { val value = seed }\nval box = Box(1)\nbox.«seed»', 'Unresolved reference: seed');
  });

  it('supports implicit receiver scope functions', () => {
    const result = valid(`val result = StringBuilder().apply { append("hi"); append(1) }.toString()
val length = "hello".run { length }
val withLength = with("hello") { length }`);
    expect(symbol(result, 'result').type).toBe('String');
    expect(symbol(result, 'length').type).toBe('Int');
    expect(symbol(result, 'withLength').type).toBe('Int');
  });
});

describe('return-path analysis', () => {
  it.each([
    'fun f(ok: Boolean): Int { if (ok) { return 1 } else { return 2 } }',
    'fun f(ok: Boolean): Int { if (ok) { return 1 } else { throw Exception("no") } }',
    'fun f(n: Int): Int { when (n) { 0 -> return 1; else -> return 2 } }',
    'fun f(ok: Boolean): Int { when (ok) { true -> return 1; false -> return 2 } }',
    'fun f(n: Int): Int { return when (n) { 0 -> 1; else -> 2 } }',
    'fun f(): Int { throw IllegalStateException("no") }',
    'fun f(): Int { error("no") }',
    'fun f(): Int { try { return 1 } catch (err: Exception) { return 2 } }',
    'fun f(): Int { try { println(1) } finally { return 2 } }',
    'fun f(): Unit { println("ok") }',
  ])('accepts complete paths: %s', source => { valid(source); });

  it.each([
    'fun «f»(n: Int): Int { when (n) { 0 -> return 1 } }',
    'fun «f»(n: Int): Int { when (n) { 0 -> return 1; else -> println(n) } }',
    'fun «f»(): Int { try { return 1 } catch (err: Exception) { println(err) } }',
    'fun «f»(): Int { while (true) { break } }',
    'fun «f»(): Int { val action = { return 1 } }',
  ])('rejects incomplete paths: %s', source => {
    locatedError(source, "A 'return' expression is required in a function with a block body");
  });
});

describe('unsupported feature diagnostics (Phase 2A)', () => {
  const expectUnsupported = (source: string, feature: string) => {
    const result = analyzeKotlin(source);
    expect(result.diagnostics.some(d => d.kind === 'unsupported' && d.feature === feature), `${source} -> expected ${feature}, got ${JSON.stringify(result.diagnostics)}`).toBe(true);
  };

  it('flags unsupported Kotlin language and platform features with structured metadata', () => {
    expectUnsupported('inline fun <reified T> id() {}', 'reified-type-parameter');
    expectUnsupported('class Box<out T>(val v: T)', 'variance-projection');
    expectUnsupported('val lazyVal: Int by lazy { 1 }', 'delegated-property');
    expectUnsupported('fun main() { println(String::class) }', 'reflection');
    expectUnsupported('fun f() = 1\nfun main() { val ref = ::f }', 'callable-reference');
    expectUnsupported('import java.io.File\nfun main() {}', 'jvm-platform-api');
    expectUnsupported('import java.util.Collections\nfun main() {}', 'jvm-platform-api');
    expectUnsupported('@file:Suppress("UNUSED")\nfun main() {}', 'annotations');
    expectUnsupported('value class Meter(val n: Int)', 'inline-class');
    expectUnsupported('class Holder { lateinit var name: String }', 'lateinit-property');
    expectUnsupported('class MyEx : Exception("boom")', 'subclass-builtin');
    expectUnsupported('fun checkCast(x: Any) = x as Array<Int>', 'reified-array-cast');
    expectUnsupported('fun badRange() = 1.0..2.0', 'comparable-range');
    expectUnsupported('fun main() { sequence { yield(1); return } }', 'non-local-return');
    expectUnsupported('fun main() { while (true) { listOf(1).forEach { break } } }', 'non-local-break-continue');
    expectUnsupported('fun checkBig(x: Any) = x is BigInteger', 'unsupported-stdlib-type');
  });

  it('keeps regular user syntax/type errors unclassified (never kind="unsupported")', () => {
    for (const source of [
      'fun f(x: Any) = x is List<Int>',
      'fun f(x: Any) = x is TypoType',
      'fun f() { try { println(1) } catch (e: TypoEx) {} }',
      'fun f(): Int { val action = { return 1 }; return 0 }',
      'val n: Int = "bad"',
    ]) {
      const result = analyzeKotlin(source);
      expect(result.diagnostics.length, source).toBeGreaterThan(0);
      expect(result.diagnostics.every(d => d.kind !== 'unsupported'), `${source}: ${JSON.stringify(result.diagnostics)}`).toBe(true);
    }
  });

  it('continues accepting valid labeled return@forEach cleanly', () => {
    valid('fun main() { listOf(1, 2, 3).forEach { if (it == 2) return@forEach; println(it) } }');
  });

  it('accepts Nothing expressions (return/throw/break/continue), post-guard null narrowing, and tailrec cleanly', () => {
    valid(`
      fun lookup(m: Map<String, Int>, key: String): Int {
        val v = m[key] ?: return -1
        return v + 1
      }
      fun guard(s: String?): Int {
        if (s == null || s == "skip") return 0
        return s.length
      }
      fun loopJump(xs: List<Int?>): Int {
        var sum = 0
        for (x in xs) {
          val n = x ?: continue
          if (n < 0) break
          sum += n
        }
        return sum
      }
      tailrec fun sumTo(n: Long, acc: Long = 0L): Long =
        if (n <= 0L) acc else sumTo(n - 1L, acc + n)
      fun main() {
        run { if (lookup(mapOf("a" to 10), "a") > 5) return }
        println(guard("hi") + loopJump(listOf(1, null, 2, -1, 9)) + sumTo(100L).toInt())
      }
    `);
  });

  it('accepts companion objects, init blocks, secondary constructors, interfaces, inner classes, object expressions, and lambda destructuring', () => {
    valid(`
      interface Describable {
        val label: String
        fun describe(): String = "desc=$label"
      }
      open class Base(val id: Int) : Describable {
        override val label: String get() = "id:$id"
        var log: String = ""
        init { log += "init:$id;" }
        constructor() : this(42) { log += "sec;" }
        companion object Factory {
          const val VERSION = 1
          fun zero() = Base(0)
        }
      }
      class Child(val name: String) : Base(7), Comparable<Child> {
        inner class Tag(val prefix: String) {
          fun render() = "$prefix:$name:$id"
        }
        override fun describe(): String = super.describe() + ":$name"
        override fun compareTo(other: Child): Int = name.compareTo(other.name)
      }
      fun main() {
        val b = Base()
        val c = Child("alpha")
        val cmp = object : Comparable<Child> {
          override fun compareTo(other: Child) = 0
        }
        val m = mapOf("k" to 1, "v" to 2)
        val pairs = m.map { (k, v) -> "$k=$v" }
        val pq = PriorityQueue<Child>(object : Comparator<Child> {
          override fun compare(a: Child, b: Child) = a.name.compareTo(b.name)
        })
        pq.add(c)
        println("\${b.log}|\${Base.VERSION}|\${Base.zero().id}|\${c.Tag("t").render()}|\${pairs.size}|\${cmp is Comparable}")
      }
    `);
  });

  it('supports operator overloading, extensions, vararg, spread, and non-reified inline functions', () => {
    valid(`data class P(val x: Int) {
  operator fun plus(o: P) = P(x + o.x)
  operator fun get(i: Int) = x + i
}
fun <T> List<T>.second(): T = this[1]
fun sum(vararg xs: Int) = xs.sum()
inline fun repeatTwice(f: () -> Unit) { f(); f() }
fun main(): Int {
  val p = P(1) + P(2)
  val a = intArrayOf(1, 2)
  repeatTwice { return p[0] + sum(*a, 3) + listOf("x", "y").second().length }
  return 0
}`);
    locatedError(
      "fun take(xs: IntArray) {}\nfun main() { val a = intArrayOf(1); take(*«a») }",
      "The spread operator ('*') can only be applied to a 'vararg' parameter",
    );
    locatedError(
      'inline fun runCross(crossinline f: () -> Unit) { f() }\nfun main() { runCross { «return» } }',
      "'return' is not allowed here",
    );
  });

  it('supports exhaustive sealed/enum when and subtype LUB inference', () => {
    valid(`sealed interface Shape
data class Circle(val r: Int) : Shape
data class Rect(val w: Int, val h: Int) : Shape
data object Dot : Shape

enum class Color { RED, GREEN, BLUE }

sealed class Node {
  data class Leaf(val v: Int) : Node()
  sealed class Branch : Node()
  data class PairNode(val a: Node, val b: Node) : Branch()
  data object Nil : Branch()
}

fun area(s: Shape): Int = when (s) {
  is Circle -> s.r * s.r
  is Rect -> s.w * s.h
  Dot -> 1
}

fun code(c: Color): Int = when (c) {
  Color.RED -> 1
  Color.GREEN -> 2
  Color.BLUE -> 3
}

fun evalNode(n: Node?): Int = when (n) {
  is Node.Leaf -> n.v
  is Node.PairNode -> evalNode(n.a) + evalNode(n.b)
  Node.Nil -> 0
  null -> -1
}

fun pick(flag: Boolean): Shape = if (flag) Circle(2) else Dot
fun items(): List<Shape> = listOf(Circle(1), Rect(2, 3), Dot)
`);
    locatedError(
      `sealed class S
class A : S()
class B : S()
fun f(s: S): Int = «when (s) {
  is A -> 1
}»`,
      'Type mismatch: inferred type is Any but Int was expected',
    );
    locatedError(
      `enum class E { ONE, TWO }
fun f(e: E?): Int = «when (e) {
  E.ONE -> 1
  E.TWO -> 2
}»`,
      'Type mismatch: inferred type is Any but Int was expected',
    );
  });
});
