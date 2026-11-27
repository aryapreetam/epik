export interface PlaygroundSnippet {
  id: string;
  name: string;
  code: string;
}

export const SNIPPETS: PlaygroundSnippet[] = [
  {
    id: 'collections',
    name: 'Collections & Pipelines',
    code: `// Epik — In-browser Kotlin execution (zero server round-trips)
fun main() {
    val numbers = listOf(3, 1, 4, 1, 5, 9, 2, 6)
    val sorted = numbers.sorted()
    val doubled = sorted.map { it * 2 }

    println("Original : $numbers")
    println("Sorted   : $sorted")
    println("Doubled  : $doubled")
    println("Sum      : \${numbers.sum()}")
}
`,
  },
  {
    id: 'coroutines',
    name: 'Coroutines & Flow',
    code: `import kotlinx.coroutines.*
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.sync.*

suspend fun compute(x: Int): Int {
    delay(1L)
    return x * x
}

fun main() = runBlocking {
    val a = async { compute(6) }
    val b = async { compute(7) }
    println("async sum = \${a.await() + b.await()}")

    val mutex = Mutex()
    var counter = 0
    coroutineScope {
        repeat(5) {
            launch {
                mutex.withLock { counter++ }
            }
        }
    }
    println("mutex counter = $counter")

    val squares = flow {
        for (i in 1..4) emit(i)
    }.map { it * it }.toList()
    println("flow squares = $squares")
}
`,
  },
  {
    id: 'data-sealed',
    name: 'Data Classes & Sealed When',
    code: `sealed class Outcome
data class Success(val value: Int) : Outcome()
data class Failure(val reason: String) : Outcome()

fun describe(outcome: Outcome): String = when (outcome) {
    is Success -> "OK: \${outcome.value}"
    is Failure -> "ERR: \${outcome.reason}"
    else -> "Unknown"
}

fun main() {
    val results = listOf<Outcome>(Success(42), Failure("timeout"))
    for (r in results) {
        println(describe(r))
    }

    val p1 = Success(10)
    val p2 = p1.copy(value = 20)
    val (v) = p2
    println("copied = $p2, destructured = $v")
}
`,
  },
  {
    id: 'algorithms',
    name: 'PriorityQueue & TreeMap',
    code: `import java.util.*

fun main() {
    val minHeap = PriorityQueue<Int>()
    listOf(9, 2, 7, 1, 5).forEach { minHeap.add(it) }
    val sorted = mutableListOf<Int>()
    while (minHeap.isNotEmpty()) {
        sorted.add(minHeap.poll()!!)
    }
    println("MinHeap drain : $sorted")

    val map = TreeMap<Int, String>()
    map[10] = "ten"
    map[30] = "thirty"
    map[20] = "twenty"
    println("floorKey(25)  : \${map.floorKey(25)}")
    println("ceilingKey(25): \${map.ceilingKey(25)}")
    println("subMap(10,30) : \${map.subMap(10, 30)}")
}
`,
  },
  {
    id: 'sequences',
    name: 'Lazy Sequences & Windowed',
    code: `fun main() {
    val fibs = sequence {
        var a = 0L
        var b = 1L
        while (true) {
            yield(a)
            val next = a + b
            a = b
            b = next
        }
    }

    val first10 = fibs.take(10).toList()
    println("Fibonacci(10) : $first10")
    println("Windowed sums : \${first10.windowed(3).map { it.sum() }}")
}
`,
  },
];

export const DEFAULT_KOTLIN_CODE = SNIPPETS[0].code;
