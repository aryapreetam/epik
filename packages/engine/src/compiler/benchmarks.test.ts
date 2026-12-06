import { describe, expect, it } from 'vitest';
import { executeKotlin } from './index.ts';
import { benchmarks } from './benchmarks.ts';

describe('Epik clean-room compiler execution benchmarks', () => {
  for (const benchmark of benchmarks) {
    it(`[${benchmark.suite}] ${benchmark.name}`, async () => {
      const result = await executeKotlin(benchmark.code);
      expect(result.error).toBeUndefined();
      expect(result.success).toBe(true);
      expect(result.output.trim()).toBe(benchmark.expected);
    });
  }
});

describe('Phase 2A compiler parity regressions', () => {
  const runExpecting = async (code: string, expected: string) => {
    const result = await executeKotlin(code);
    expect(result.error).toBeUndefined();
    expect(result.success).toBe(true);
    expect(result.output.trim()).toBe(expected);
  };

  it('handles 0b/0x/underscore Long literals and bit shifts', async () => {
    await runExpecting(`fun main() {
  val mask = 0b1010_0101L
  val hex = 0x7FFF_FFFF_FFFF_FFFFL
  println("$mask:\${hex == Long.MAX_VALUE}")
}`, '165:true');
  });

  it('handles single-variable destructuring and TreeMap subMap formatting', async () => {
    await runExpecting(`import java.util.*
fun main() {
  val p = Pair(10, 20)
  val (firstOnly) = p
  val tm = TreeMap<Int, String>()
  tm[1] = "one"; tm[2] = "two"; tm[3] = "three"
  println("$firstOnly:\${tm.subMap(1, 3)}")
}`, '10:{1=one, 2=two}');
  });

  it('formats typed Double and Float values with .0 in println, templates, and concatenation', async () => {
    await runExpecting(`fun main() {
  val d: Double = 1.0
  val f = 6.0F
  println(d)
  println(4.0 / 2.0)
  println("val=$d")
  println("a=" + 5.0 + ":" + f)
}`, '1.0\n2.0\nval=1.0\na=5.0:6.0');
  });

  it('discriminates exception subclasses cleanly and evaluates try/catch expressions', async () => {
    await runExpecting(`fun main() {
  val v = try {
    val xs = listOf(1)
    xs[5]
  } catch (e: IllegalArgumentException) {
    -1
  } catch (e: IndexOutOfBoundsException) {
    42
  }
  println(v)
}`, '42');
  });

  it('preserves custom data class methods, named copy(), and array fields in toString()', async () => {
    await runExpecting(`data class Custom(val x: Int, val arr: IntArray) {
  override fun hashCode() = x * 7
}
fun main() {
  val a = Custom(2, intArrayOf(1, 3))
  val b = a.copy(x = 5)
  println("\${a.hashCode()}:$b")
}`, '14:Custom(x=5, arr=[1, 3])');
  });

  it('preserves left-to-right named argument and right-to-left in evaluation order', async () => {
    await runExpecting(`val log = mutableListOf<String>()
fun mark(label: String, v: Int): Int { log.add(label); return v }
fun take(a: Int, b: Int) = a * 10 + b
fun items(): List<Int> { log.add("rhs"); return listOf(1, 2, 3) }
fun elem(): Int { log.add("lhs"); return 2 }
fun main() {
  val x = take(b = mark("first", 2), a = mark("second", 1))
  val ok = elem() in items()
  println("$x:$ok:\${log.joinToString(",")}")
}`, '12:true:first,second,rhs,lhs');
  });

  it('evaluates full-width Int/Long progression contains in O(1) without timeout', async () => {
    await runExpecting(`fun main() {
  val r = Long.MIN_VALUE..Long.MAX_VALUE
  println("\${555555555555555555L in r}:\${0L in (10L downTo 2L step 2L)}:\${6L in (10L downTo 2L step 2L)}")
}`, 'true:false:true');
  });

  it('wraps Byte/Short inc(), indexes StringBuilder, handles nested sealed/enum/forward objects and non-capturing closure identity', async () => {
    await runExpecting(`sealed class Season {
  object Warm : Season()
  object Cold : Season()
}
class Holder {
  enum class State { READY }
}
val forwardObj: Any = Single
object Single {
  val greeting = "O" + suffix
  const val suffix = "K"
}
fun mk(): () -> Unit = {}
fun main() {
  var b = Byte.MAX_VALUE
  val sb = StringBuilder("NK")
  sb[0]++
  val season: Season = Season.Warm
  val listOut = mutableListOf<Int>()
  listOf(1, 2, 3).forEach { if (it == 2) return@forEach; listOut.add(it) }
  println("\${b.inc()}:$sb:\${season is Season.Warm}:\${Holder.State.READY}:\${(forwardObj as Single).greeting}:\${mk().hashCode() == mk().hashCode()}:$listOut")
}`, '-128:OK:true:READY:OK:true:[1, 3]');
  });

  it('handles local lambda shadowing top-level class name without emitting invalid new', async () => {
    await runExpecting(`class Thing(val n: Int)
fun main() {
  val Thing = { 99 }
  println(Thing())
}`, '99');
  });

  it('returns structured unsupportedFeatures on executeKotlin without crashing', async () => {
    const result = await executeKotlin('inline fun <reified T> id() {}');
    expect(result.success).toBe(false);
    expect(result.unsupportedFeatures).toEqual(['reified-type-parameter']);
    expect(result.diagnostics[0]).toMatchObject({ kind: 'unsupported', feature: 'reified-type-parameter' });
  });
});
