import { describe, expect, it } from 'vitest';
import { analyzeKotlin, executeKotlin } from './index.ts';

async function runClean(code: string): Promise<string> {
  const analysis = analyzeKotlin(code);
  const errors = analysis.diagnostics.filter(d => d.severity === 'error');
  expect(errors).toEqual([]);
  const res = await executeKotlin(code);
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

  it('reports structured kind: unsupported for readln/readLine/readlnOrNull instead of runtime crash', async () => {
    for (const fn of ['readln()', 'readLine()', 'readlnOrNull()']) {
      const analysis = analyzeKotlin(`fun main() { println(${fn}) }`);
      expect(analysis.diagnostics.some(d => d.kind === 'unsupported' && d.feature === 'stdin-io')).toBe(true);
      const res = await executeKotlin(`fun main() { println(${fn}) }`);
      expect(res.success).toBe(false);
      expect(res.unsupportedFeatures).toEqual(['stdin-io']);
    }
  });
});
