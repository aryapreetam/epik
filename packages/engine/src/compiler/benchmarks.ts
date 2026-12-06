export interface CompilerBenchmark { suite: 'Algorithms' | 'Stdlib & Text' | 'Coroutines' | 'Semantics'; name: string; code: string; expected: string }
export const benchmarks: CompilerBenchmark[] = [
  { suite: 'Algorithms', name: '64-bit adjacent-bit swap', code: `fun swapLowestDistinctBits(x: Long): Long {
    for (i in 0 until 63) {
      if (((x shr i) and 1L) != ((x shr (i + 1)) and 1L)) return x xor ((1L shl i) or (1L shl (i + 1)))
    }
    return x
  }
  fun main() { println(swapLowestDistinctBits(6L)); println(1L shl 60) }`, expected: '5\n1152921504606846976' },
  { suite: 'Algorithms', name: 'PriorityQueue default and comparator', code: `import java.util.*
  fun main() {
    val q = PriorityQueue<Int>()
    q.add(4); q.add(1); q.add(3)
    println(q.poll()); println(q.peek())
    val reverse = PriorityQueue<Int>(Comparator { a, b -> b.compareTo(a) })
    reverse.add(2); reverse.add(9); println(reverse.poll())
  }`, expected: '1\n3\n9' },
  { suite: 'Algorithms', name: 'Official ArrayDeque', code: `fun main() {
    val q = ArrayDeque<Int>()
    q.addLast(2); q.addFirst(1); q.add(3)
    println(q.removeFirst()); println(q.removeLast()); println(q.first())
  }`, expected: '1\n3\n2' },
  { suite: 'Algorithms', name: 'TreeMap and TreeSet navigation', code: `import java.util.*
  fun main() {
    val map = TreeMap<Int, String>()
    map[3] = "c"; map[1] = "a"; map[5] = "e"
    println(map.floorKey(4)); println(map.ceilingKey(4)); println(map.lowerKey(3)); println(map.higherKey(3))
    val set = TreeSet<Int>(); set.add(5); set.add(1); set.add(3)
    println(set.first()); println(set.last()); println(map.subMap(1, 5).size)
  }`, expected: '3\n5\n1\n5\n1\n5\n2' },
  { suite: 'Algorithms', name: 'Linked nodes and trees', code: `class ListNode(var value: Int, var next: ListNode? = null)
  class TreeNode(var value: Int, var left: TreeNode? = null, var right: TreeNode? = null)
  fun main() {
    val node = ListNode(1, ListNode(2))
    val tree = TreeNode(3, TreeNode(4), TreeNode(5))
    println(node.next!!.value); println(tree.left!!.value + tree.right!!.value)
  }`, expected: '2\n9' },
  { suite: 'Stdlib & Text', name: 'Multiline input and line parsing', code: `fun main() {
    val input = """
      10
      20
      30
    """.trimIndent()
    println(input.lines().map { it.toInt() }.sum())
  }`, expected: '60' },
  { suite: 'Stdlib & Text', name: 'Regex destructuring', code: `fun main() {
    val (name, count) = Regex("([a-z]+):([0-9]+)").matchEntire("ore:42")!!.destructured
    println(name); println(count.toInt() + 1)
  }`, expected: 'ore\n43' },
  { suite: 'Stdlib & Text', name: 'Data class HashSet and HashMap contracts', code: `data class Point(val x: Int, val y: Int)
  fun main() {
    val seen = HashSet<Point>(); seen.add(Point(1, 2)); seen.add(Point(1, 2))
    val map = HashMap<Point, String>(); map[Point(1, 2)] = "found"
    println(seen.size); println(map[Point(1, 2)])
    val p = Point(3, 4); println(p.copy(x = 8)); val (x, y) = p; println(x + y)
  }`, expected: '1\nfound\nPoint(x=8, y=4)\n7' },
  { suite: 'Stdlib & Text', name: 'Windowed chunked and zipWithNext', code: `fun main() {
    val values = listOf(1, 2, 3, 4, 5)
    println(values.windowed(3).map { it.sum() })
    println(values.chunked(2))
    println(values.zipWithNext().map { it.second - it.first })
  }`, expected: '[6, 9, 12]\n[[1, 2], [3, 4], [5]]\n[1, 1, 1, 1]' },
  { suite: 'Stdlib & Text', name: 'Enum and when', code: `enum class Direction { NORTH, EAST, SOUTH, WEST }
  fun turn(d: Direction): Int = when(d) { Direction.NORTH -> 0; Direction.EAST -> 1; else -> 2 }
  fun main() { println(turn(Direction.EAST)); println(Direction.NORTH) }`, expected: '1\nNORTH' },
  { suite: 'Stdlib & Text', name: 'Sealed class and smart casts', code: `sealed class Result
  data class Success(val value: Int): Result()
  class Failure: Result()
  fun value(r: Result): Int = when(r) { is Success -> r.value; else -> -1 }
  fun main() { println(value(Success(7))); println(value(Failure())) }`, expected: '7\n-1' },
  { suite: 'Stdlib & Text', name: 'Long wrapping and unsigned shifts', code: `fun main() {
    println(Long.MAX_VALUE + 1L)
    println(-1L ushr 63)
    println((1L shl 55) + 3L)
  }`, expected: '-9223372036854775808\n1\n36028797018963971' },
  { suite: 'Stdlib & Text', name: 'Pair and List structural hashing', code: `fun main() {
    val set = HashSet<Pair<Int, Int>>(); set.add(1 to 2); set.add(1 to 2)
    val map = HashMap<List<Int>, String>(); map[listOf(1, 2)] = "yes"
    println(set.size); println(map[listOf(1, 2)])
  }`, expected: '1\nyes' },
  { suite: 'Stdlib & Text', name: 'Lazy infinite sequence', code: `fun main() {
    val values = sequence { var n = 0; while (true) { yield(n); n++ } }
    println(values.take(5).toList())
  }`, expected: '[0, 1, 2, 3, 4]' },
  { suite: 'Stdlib & Text', name: 'Named arguments and integer division', code: `fun combine(a: Int = 2, b: Int = 3): Int = a * 10 + b
  fun main() { println(combine(b = 8)); println(-7 / 2); println('A' + 2); println('Z' - 'A') }`, expected: '28\n-3\nC\n25' },
  { suite: 'Coroutines', name: 'runBlocking launch child completion', code: `import kotlinx.coroutines.*
  fun main() {
    runBlocking {
      launch { delay(1L); println("child") }
    }
  }`, expected: 'child' },
  { suite: 'Coroutines', name: 'suspend async await', code: `import kotlinx.coroutines.*
  suspend fun answer(): Int { delay(1L); return 21 }
  fun main() = runBlocking {
    val a = async { answer() }; val b = async { answer() }
    println(a.await() + b.await())
  }`, expected: '42' },
  { suite: 'Coroutines', name: 'Nested structured scope', code: `import kotlinx.coroutines.*
  fun main() = runBlocking {
    coroutineScope { launch { delay(1L); println("inner") } }
    println("outer")
  }`, expected: 'inner\nouter' },
  { suite: 'Coroutines', name: 'Mutex protected updates', code: `import kotlinx.coroutines.*
  import kotlinx.coroutines.sync.*
  fun main() = runBlocking {
    val mutex = Mutex(); var n = 0
    coroutineScope {
      launch { mutex.withLock { val old = n; delay(1L); n = old + 1 } }
      launch { mutex.withLock { val old = n; delay(1L); n = old + 1 } }
    }
    println(n)
  }`, expected: '2' },
  { suite: 'Coroutines', name: 'Flow builder map and collect', code: `import kotlinx.coroutines.*
  import kotlinx.coroutines.flow.*
  fun main() = runBlocking {
    flow { emit(1); emit(2); emit(3) }.map { it * 2 }.collect { println(it) }
  }`, expected: '2\n4\n6' },
  { suite: 'Coroutines', name: 'Flow toList terminal operator', code: `import kotlinx.coroutines.*
  import kotlinx.coroutines.flow.*
  fun main() = runBlocking {
    val result = flow { emit(1); emit(2); emit(3) }.map { it * 2 }.toList()
    println(result)
  }`, expected: '[2, 4, 6]' },
  { suite: 'Coroutines', name: 'Job cancel and structured exception propagation', code: `import kotlinx.coroutines.*
  import kotlinx.coroutines.sync.*
  fun main() {
    runBlocking {
      val job = launch {
        delay(500L)
        println("unreachable")
      }
      delay(10L)
      job.cancel()
      job.join()
      val m = Mutex()
      try {
        m.withLock { throw IllegalStateException("unlock-check") }
      } catch (e: Exception) {
        println(e.message)
      }
      m.withLock { println("reacquired") }
      try {
        coroutineScope {
          launch { delay(200L); println("sibling-unreachable") }
          launch { delay(10L); throw RuntimeException("sibling-boom") }
        }
      } catch (e: Exception) {
        println(e.message)
      }
    }
  }`, expected: 'unlock-check\nreacquired\nsibling-boom' },
  { suite: 'Semantics', name: 'Euclidean mod vs remainder on negative Int and Long', code: `fun main() {
    println("\${(-7).rem(2)}:\${(-7).mod(2)}:\${7.mod(-2)}:\${(-7).mod(-2)}")
    println("\${(-7L).rem(2L)}:\${(-7L).mod(2L)}:\${(-7L).mod(2)}")
  }`, expected: '-1:1:-1:-1\n-1:1:1' },
  { suite: 'Semantics', name: 'Int and Long radix toString and toInt', code: `fun main() {
    println("\${255.toString(16)}:\${10.toString(2)}:\${(-15).toString(16)}")
    println("\${255L.toString(16)}:\${(1L shl 40).toString(16)}")
    println("\${"ff".toInt(16)}:\${"1010".toInt(2)}:\${"zz".toIntOrNull(16)}")
  }`, expected: 'ff:1010:-f\nff:10000000000\n255:10:null' },
  { suite: 'Semantics', name: 'Mixed Long and Double comparison and IEEE NaN', code: `fun main() {
    println("\${1L < 1.5}:\${1.5 > 1L}:\${1L >= 1.5}:\${1L < 1e20}:\${1L < Double.NaN}:\${1L > Double.NaN}")
    println("\${minOf(Double.NaN, 1.0)}:\${maxOf(Double.NaN, 1.0)}")
  }`, expected: 'true:true:false:true:false:false\nNaN:NaN' },
  { suite: 'Semantics', name: 'kotlin.math and java.lang.Math parity on Int Long Double', code: `import kotlin.math.*
  fun main() {
    val a = (1L shl 55) + 1L
    val b = (1L shl 55) + 3L
    println("\${abs(Int.MIN_VALUE)}:\${abs(Long.MIN_VALUE)}:\${Math.abs(Int.MIN_VALUE)}")
    println("\${Math.max(a, b)}:\${Math.max(a, b) is Long}:\${Math.min(a, b)}")
    println("\${Math.round(-1.5)}:\${Math.round(2.5)}:\${Math.round(2.5) is Long}")
    println("\${floor(2.9)}:\${ceil(2.1)}:\${round(2.5)}:\${round(3.5)}:\${2.6.roundToInt()}:\${(-1.5).roundToLong()}")
  }`, expected: '-2147483648:-9223372036854775808:-2147483648\n36028797018963971:true:36028797018963969\n-1:3:true\n2.0:3.0:2.0:4.0:3:-1' },
  { suite: 'Semantics', name: 'Empty sumOf Long type and Int plus Float rounding', code: `fun main() {
    val emptyLong = emptyList<Int>().sumOf { it.toLong() }
    val doubles = listOf(1, 2).sumOf { 1.0 }
    val x = 1 + 0.1f
    val y = 0.1f + 1
    println("\${emptyLong is Long}:\${emptyLong}:\${doubles}:\${x == y}")
  }`, expected: 'true:0:2.0:true' },
  { suite: 'Algorithms', name: 'PriorityQueue contains remove clear and structural equality', code: `import java.util.*
  data class Task(val priority: Int, val name: String)
  fun main() {
    val pq = PriorityQueue<Task>(Comparator { a, b -> a.priority.compareTo(b.priority) })
    pq.add(Task(3, "c")); pq.add(Task(1, "a")); pq.add(Task(2, "b"))
    println("\${pq.contains(Task(2, "b"))}:\${pq.remove(Task(2, "b"))}:\${pq.contains(Task(2, "b"))}:\${pq.element().name}")
    println("\${pq.poll()!!.name}:\${pq.poll()!!.name}")
    pq.add(Task(9, "z")); pq.clear()
    println("\${pq.isEmpty()}:\${pq.size}")
  }`, expected: 'true:true:false:a\na:c\ntrue:0' },
  { suite: 'Algorithms', name: 'TreeMap headMap tailMap entries and TreeSet range views', code: `import java.util.*
  fun main() {
    val tm = TreeMap<Int, String>()
    tm[10] = "a"; tm[20] = "b"; tm[30] = "c"; tm[40] = "d"
    println("\${tm.headMap(30).size}:\${tm.tailMap(20).size}:\${tm.getOrDefault(99, "none")}")
    println("\${tm.containsValue("b")}:\${tm.firstEntry()!!.key}=\${tm.firstEntry()!!.value}:\${tm.pollLastEntry()!!.key}")
    val ts = TreeSet<Int>()
    listOf(5, 1, 3, 7, 9).forEach { ts.add(it) }
    println("\${ts.headSet(5)}:\${ts.tailSet(5)}:\${ts.subSet(3, 9)}")
  }`, expected: '2:3:none\ntrue:10=a:40\n[1, 3]:[5, 7, 9]:[3, 5, 7]' },
  { suite: 'Algorithms', name: 'Array copyOf copyOfRange fill contentEquals and binarySearch', code: `fun main() {
    val a = intArrayOf(5, 1, 4, 2, 3)
    val b = a.copyOf()
    a.sort()
    val slice = a.copyOfRange(1, 4)
    val padded = slice.copyOf(5)
    padded.fill(9, 3, 5)
    println("\${a.contentToString()}:\${b.contentEquals(intArrayOf(5, 1, 4, 2, 3))}:\${padded.contentToString()}")
    println("\${a.binarySearch(4)}:\${listOf(1, 3, 5, 7, 9).binarySearch(5)}:\${listOf(1, 3, 5, 7, 9).binarySearch(4)}")
  }`, expected: '[1, 2, 3, 4, 5]:true:[2, 3, 4, 9, 9]\n3:2:-3' },
  { suite: 'Algorithms', name: 'ArrayDeque safe null removal and boundary checks', code: `fun main() {
    val dq = ArrayDeque<Int>()
    dq.addLast(10); dq.addFirst(5); dq.addLast(20)
    println("\${dq.removeFirstOrNull()}:\${dq.removeLastOrNull()}:\${dq.removeFirstOrNull()}:\${dq.removeFirstOrNull()}:\${dq.removeLastOrNull()}")
  }`, expected: '5:20:10:null:null' },
  { suite: 'Stdlib & Text', name: 'StringBuilder deleteCharAt insert setCharAt and substring', code: `fun main() {
    val sb = StringBuilder("abcdef")
    sb.deleteCharAt(1)
    sb.insert(1, 'X')
    sb.setCharAt(0, 'Z')
    println("$sb:\${sb.substring(1, 4)}")
  }`, expected: 'ZXcdef:Xcd' },
  { suite: 'Stdlib & Text', name: 'String trimStart trimEnd removeSurrounding replaceFirst and orEmpty', code: `fun main() {
    val s: String? = null
    val xs: List<Int>? = null
    println("\${"  hi  ".trimStart()}|" + "  hi  ".trimEnd() + "|\${"[ok]".removeSurrounding("[", "]")}")
    println("\${"aba".replaceFirst("a", "X")}:\${"abc123".matches(Regex("[a-z]+[0-9]+"))}:\${s.orEmpty().length}:\${xs.orEmpty().size}")
  }`, expected: 'hi  |  hi|ok\nXba:true:0:0' },
  { suite: 'Stdlib & Text', name: 'Collections windowed partialWindows coerceIn range and mapValues', code: `fun main() {
    println(listOf(1, 2, 3, 4).windowed(3, 1, partialWindows = true))
    println("\${10.coerceIn(0..5)}:\${(-3).coerceIn(0..5)}:\${3.coerceIn(0..5)}")
    val m = mapOf("a" to 1, "b" to 2)
    println("\${m.mapValues { it.value * 10 }}:\${m.getOrElse("z") { 42 }}")
    val ml = mutableListOf(1, 2, 3, 4, 5)
    ml.removeAll { it % 2 == 0 }
    println("\${ml}:\${ml.average()}:\${ml.find { it > 2 }}:\${ml.findLast { it < 5 }}")
  }`, expected: '[[1, 2, 3], [2, 3, 4], [3, 4], [4]]\n5:0:3\n{a=10, b=20}:42\n[1, 3, 5]:3.0:3:3' },
  { suite: 'Semantics', name: 'Char case predicates and conversions', code: `fun main() {
    println("\${'A'.isUpperCase()}:\${'a'.isLowerCase()}:\${'A'.lowercaseChar()}:\${'z'.uppercaseChar()}:\${'7'.digitToInt()}:\${'F'.digitToInt(16)}")
  }`, expected: 'true:true:a:Z:7:15' },
  { suite: 'Semantics', name: 'Numeric absoluteValue property and Int/Long overflow guards', code: `import kotlin.math.absoluteValue
  fun main() {
    println("\${(-42).absoluteValue}:\${Int.MIN_VALUE.absoluteValue}:\${Long.MIN_VALUE.absoluteValue}:\${(-2.5).absoluteValue}")
  }`, expected: '42:-2147483648:-9223372036854775808:2.5' },
];
