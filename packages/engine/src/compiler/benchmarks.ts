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
  fun main() = runBlocking {
    launch { delay(1L); println("child") }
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
];
