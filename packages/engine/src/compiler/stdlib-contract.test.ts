import { describe, expect, it } from 'vitest';
import { analyzeKotlin, executeKotlin } from './index.js';

async function runClean(code: string, stdin?: string): Promise<string> {
  const analysis = analyzeKotlin(code);
  const errors = analysis.diagnostics.filter(d => d.severity === 'error');
  expect(errors).toEqual([]);
  const res = await executeKotlin(code, stdin !== undefined ? { stdin } : undefined);
  expect(res.error).toBeUndefined();
  expect(res.success).toBe(true);
  return res.output.trim();
}

describe('Checker <-> Runtime stdlib contract (no checker-accepted runtime crashes)', () => {
  it('executes every declared kotlin.math.* and Math.* API without runtime failure', async () => {
    const out = await runClean(`import kotlin.math.*
fun main() {
  val d = 4.0
  println(listOf(
    floor(2.9), ceil(2.1), round(2.5), round(3.5), sqrt(d),
    truncate(-3.9), log2(8.0), log10(100.0), log(8.0, 2.0),
    hypot(3.0, 4.0), sign(-5.0)
  ).joinToString(","))
  println("\${sin(0.0)}:\${cos(0.0)}:\${tan(0.0)}:\${asin(0.0)}:\${acos(1.0)}:\${atan(0.0)}:\${atan2(0.0, 1.0)}:\${ln(1.0)}:\${exp(0.0)}")
  println("\${Math.floor(2.9)}:\${Math.ceil(2.1)}:\${Math.sqrt(9.0)}:\${Math.pow(2.0, 3.0)}:\${Math.log(1.0)}:\${Math.log10(1000.0)}:\${Math.exp(0.0)}")
  println("\${Math.PI > 3.14}:\${Math.E > 2.71}:\${2.0.pow(5)}:\${2.0.pow(3.0)}")
  println("\${min(3, 7)}:\${max(3, 7)}:\${min(1L, 9L)}:\${max(1L, 9L)}")
}`);
    expect(out).toBe([
      '2,3,2,4,2,-3,3,2,3,5,-1',
      '0.0:1.0:0.0:0.0:0.0:0.0:0.0:0.0:1.0',
      '2.0:3.0:3.0:8.0:0.0:3.0:1.0',
      'true:true:32.0:8.0',
      '3:7:1:9',
    ].join('\n'));
  });

  it('executes all declared collection, list, map, and array methods without runtime failure', async () => {
    const out = await runClean(`fun main() {
  val nums = listOf(1, 2, 3, 4)
  val seen = mutableListOf<Int>()
  nums.onEach { seen.add(it) }.onEachIndexed { i, v -> if (i == 0) seen.add(v * 10) }
  println("\${nums.asReversed()}:\${nums.shuffled().size}:\${nums.getOrElse(9) { -1 }}:\${nums.elementAtOrNull(9)}")
  println("\${nums.min()}:\${nums.max()}:\${nums.minOf { -it }}:\${nums.maxOf { it * 2 }}")
  println("\${nums.toTypedArray().contentToString()}:\${intArrayOf(3, 1, 2).asList().sorted()}")
  val m = mapOf("x" to 1, "y" to 2)
  println("\${m.mapKeys { it.key.uppercase() }}:\${m.toMap().size}:\${m.toMutableMap().size}")
  val ms = mutableSetOf(1, 2, 3, 4)
  ms.removeAll { it > 2 }
  println(ms.sorted())
  val sorted = mutableListOf(3, 1, 2)
  sorted.sortByDescending { it }
  sorted.sortWith(Comparator { a, b -> a.compareTo(b) })
  println(sorted)
}`);
    expect(out).toBe([
      '[4, 3, 2, 1]:4:-1:null',
      '1:4:-4:8',
      '[1, 2, 3, 4]:[1, 2, 3]',
      '{X=1, Y=2}:2:2',
      '[1, 2]',
      '[1, 2, 3]',
    ].join('\n'));
  });

  it('executes all declared TreeMap, TreeSet, PriorityQueue, and StringBuilder methods', async () => {
    const out = await runClean(`import java.util.*
fun main() {
  val tm = TreeMap<Int, String>()
  tm[1] = "one"; tm[2] = "two"; tm[3] = "three"
  println("\${tm.computeIfAbsent(4) { "four" }}:\${tm.getOrPut(5) { "five" }}:\${tm.lastEntry()!!.key}")
  println("\${tm.floorEntry(2)!!.value}:\${tm.ceilingEntry(3)!!.value}:\${tm.lowerEntry(2)!!.key}:\${tm.higherEntry(2)!!.key}")
  println("\${tm.pollFirstEntry()!!.key}:\${tm.subMap(2, true, 4, true).size}")
  val pq = PriorityQueue<Int>()
  pq.offer(5); pq.offer(2); pq.offer(8)
  println("\${pq.remove()}:\${pq.peek()}")
  val sb = StringBuilder("hello world")
  sb.deleteRange(5, 11)
  sb.deleteAt(0)
  sb.setLength(3)
  println(sb.toString())
}`);
    expect(out).toBe([
      'four:five:5',
      'two:three:1:3',
      '1:3',
      '2:5',
      'ell',
    ].join('\n'));
  });

  it('supports Deferred.cancel and Deferred.join in coroutines', async () => {
    const out = await runClean(`import kotlinx.coroutines.*
fun main() = runBlocking {
  val d = async {
    delay(500L)
    99
  }
  delay(10L)
  d.cancel()
  d.join()
  println("deferred-cancelled")
}`);
    expect(out).toBe('deferred-cancelled');
  });

  it('implements readln, readLine, and readlnOrNull with EOF and newline parity', async () => {
    const out = await runClean(`fun main() {
  println(readln())
  println(readLine() ?: "<null>")
  println(readlnOrNull() ?: "<null>")
  println(readLine() ?: "<eof>")
}`, 'hello\n\r\nworld\r\n');
    expect(out).toBe('hello\n\nworld\n<eof>');

    const empty = await executeKotlin(`fun main() { println(readln()) }`, { stdin: '' });
    expect(empty.success).toBe(false);
    expect(empty.error).toContain('EOF');
  });

  it('executes Step 4 OOP constructs: companion, init/secondary constructors, interfaces, Comparable/Comparator objects, inner classes, and lambda destructuring', async () => {
    const out = await runClean(`import java.util.*
interface Measurable {
  val unit: String
  fun score(): Int
  fun summary(): String = "$unit:\${score()}"
}
open class Node(val label: String, val weight: Int) : Measurable, Comparable<Node> {
  override val unit: String get() = "wt"
  var trace: String = ""
  init { trace += "init($label,$weight)" }
  constructor(label: String) : this(label, STEP) { trace += "->sec1" }
  constructor(prefix: String, num: Int, extra: Int) : this("$prefix$num") { trace += "->sec2($extra)" }
  override fun score(): Int = weight + VERSION
  override fun compareTo(other: Node): Int = weight.compareTo(other.weight)
  inner class Badge(val tag: String) {
    fun show() = "$tag:$label:\${summary()}"
  }
  companion object {
    const val VERSION = 1
    var STEP = 10
    fun create(label: String): Node = Node(label)
  }
}
fun main() {
  val n1 = Node("a", 5)
  val n2 = Node.create("b")
  val n3 = Node("c", 2, 9)
  println("\${n1.summary()}|\${n2.trace}|\${n3.trace}")
  println(n2.Badge("B").show())
  val list = listOf(n1, n2, Node("d", 1))
  println(list.sorted().map { it.label })
  val pq = PriorityQueue<Node>(object : Comparator<Node> {
    override fun compare(a: Node, b: Node): Int = b.weight.compareTo(a.weight)
  })
  for (n in list) pq.add(n)
  println("\${pq.poll()!!.label}:\${pq.poll() is Measurable}")
  val m = mapOf("x" to 3, "y" to 4)
  println(m.map { (k, v) -> "$k=$v" })
  val total = m.entries.fold(0) { acc, (_, v) -> acc + v }
  println(total)
}`);
    expect(out).toBe([
      'wt:6|init(b,10)->sec1|init(c2,10)->sec1->sec2(9)',
      'B:b:wt:11',
      '[d, a, b]',
      'b:true',
      '[x=3, y=4]',
      '7',
    ].join('\n'));
  });

  it('executes operator overloading, generic/nullable/member extensions, vararg + spread, and non-reified inline', async () => {
    const out = await runClean(`
data class Vec(val x: Int, val y: Int) : Comparable<Vec> {
  operator fun plus(o: Vec) = Vec(x + o.x, y + o.y)
  operator fun unaryMinus() = Vec(-x, -y)
  operator fun times(k: Int) = Vec(x * k, y * k)
  operator fun invoke(offset: Int) = x + y + offset
  override fun compareTo(other: Vec) = (x * x + y * y).compareTo(other.x * other.x + other.y * other.y)
}
operator fun Int.times(v: Vec) = v * this
fun <T> MutableList<T>.swap(i: Int, j: Int) {
  val tmp = this[i]; this[i] = this[j]; this[j] = tmp
}
fun String?.orDefault(fallback: String = "none"): String = this ?: fallback
class TagBox(val prefix: String) {
  fun String.tagged() = "$prefix:$this"
  fun wrap(s: String) = s.tagged()
}
fun sumAll(base: Int, vararg xs: Int): Int {
  var total = base
  for (x in xs) total += x
  return total
}
class Grid(val cols: Int) {
  private val data = IntArray(cols * cols)
  operator fun get(r: Int, c: Int) = data[r * cols + c]
  operator fun set(r: Int, c: Int, v: Int) { data[r * cols + c] = v }
}
class Bag : Iterable<Int> {
  override operator fun iterator(): MutableIterator<Int> = mutableListOf(2, 4, 6).iterator()
}
inline fun findEven(xs: List<Int>, onEven: (Int) -> Unit): Int {
  for (x in xs) if (x % 2 == 0) onEven(x)
  return -1
}
fun search(): Int {
  findEven(listOf(1, 3, 8, 10)) { return it }
  return 0
}
fun main() {
  val v = Vec(1, 2) + 2 * Vec(3, 4)
  println("\${-v}|invoke=\${v(10)}|cmp=\${Vec(1, 1) < Vec(2, 2)}")
  val list = mutableListOf(10, 20, 30)
  list.swap(0, 2)
  list += 40
  println("$list|\${(null as String?).orDefault()}|\${TagBox("T").wrap("ok")}")
  val arr = intArrayOf(3, 4)
  println("\${sumAll(1, 2, *arr, 5)}|\${sumAll(10)}|\${sumAll(1, xs = arr)}")
  val g = Grid(2)
  g[1, 0] = 99
  var customSum = 0
  for (x in Bag()) customSum += x
  println("\${g[1, 0]}|iter=$customSum|inline=\${search()}")
}
`);
    expect(out).toBe([
      'Vec(x=-7, y=-10)|invoke=27|cmp=true',
      '[30, 20, 10, 40]|none|T:ok',
      '15|10|8',
      '99|iter=12|inline=8',
    ].join('\n'));
  });

  it('executes exhaustive sealed/enum when, data objects, and subtype LUB collections', async () => {
    const out = await runClean(`
sealed interface Expr
data class Num(val v: Int) : Expr
data class Add(val a: Expr, val b: Expr) : Expr
data object Zero : Expr

enum class Op { PLUS, MINUS }

fun eval(e: Expr): Int = when (e) {
  is Num -> e.v
  is Add -> eval(e.a) + eval(e.b)
  Zero -> 0
}

fun applyOp(op: Op?, a: Int, b: Int): Int = when (op) {
  Op.PLUS -> a + b
  Op.MINUS -> a - b
  null -> 0
}

fun main() {
  val exprs: List<Expr> = listOf(Num(3), Add(Num(4), Zero))
  val sum = exprs.sumOf { eval(it) }
  println("$Zero|$sum|\${applyOp(Op.PLUS, 5, 2)}|\${applyOp(null, 5, 2)}")
}
`);
    expect(out).toBe('Zero|7|7|0');
  });

  it('handles recursive generic LUB without cycles and inner subclass secondary constructors', async () => {
    const out = await runClean(`
interface Boxed<T>
class Alpha : Boxed<Alpha>
class Beta : Boxed<Beta>

open class OuterBase(val tag: String)
open class OuterHost(val prefix: String) {
  inner open class InnerA : OuterBase {
    constructor(p: String) : super("\${prefix}:$p")
  }
  inner class InnerB : InnerA {
    constructor(p: String) : super("B($p)")
  }
  fun render() = InnerA("one").tag + "|" + InnerB("two").tag
}

fun pick(flag: Boolean) = if (flag) Alpha() else Beta()

fun main() {
  println(OuterHost("H").render())
  println(pick(true) is Alpha)
}
`);
    expect(out).toBe('H:one|H:B(two)\ntrue');
  });
});
