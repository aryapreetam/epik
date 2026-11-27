# Live Examples

Every block on this page runs locally in a shared browser Web Worker via `<epik-kotlin>` with zero server round-trips.

---

## 1. Coroutines, `async`/`await`, `Mutex`, and `Flow`

Backed by JetBrains' `kotlinx-coroutines-core@1.7.3` continuation runtime:

<div class="epik-embed">
<epik-kotlin label="CoroutinesFlow.kt" playground-url="../playground/">
<pre><code class="language-kotlin">import kotlinx.coroutines.*
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.sync.*

suspend fun fetchScore(id: Int): Int {
    delay(1L)
    return id * 10
}

fun main() = runBlocking {
    val a = async { fetchScore(3) }
    val b = async { fetchScore(4) }
    println("async total : ${a.await() + b.await()}")

    val mutex = Mutex()
    var count = 0
    coroutineScope {
        repeat(4) {
            launch {
                mutex.withLock { count++ }
            }
        }
    }
    println("mutex count : $count")

    val doubled = flow {
        emit(1); emit(2); emit(3)
    }.map { it * 2 }.toList()
    println("flow output : $doubled")
}</code></pre>
</epik-kotlin>
</div>

---

## 2. Data Classes, Sealed Hierarchies & Smart Casts

Structural `equals()`, `hashCode()`, `copy()`, component destructuring, and `when` type narrowing:

<div class="epik-embed">
<epik-kotlin label="SealedWhen.kt" playground-url="../playground/">
<pre><code class="language-kotlin">sealed class Result
data class Ok(val value: Int) : Result()
data class Err(val message: String) : Result()

fun format(r: Result): String = when (r) {
    is Ok -> "Success(${r.value})"
    is Err -> "Error(${r.message})"
    else -> "Unknown"
}

fun main() {
    val seen = HashSet&lt;Ok&gt;()
    seen.add(Ok(7))
    seen.add(Ok(7))
    println("HashSet dedup size : ${seen.size}")

    val updated = Ok(7).copy(value = 42)
    val (v) = updated
    println("Formatted          : ${format(updated)} / ${format(Err("offline"))}")
    println("Destructured       : $v")
}</code></pre>
</epik-kotlin>
</div>

---

## 3. Algorithmic Collections (`PriorityQueue`, `TreeMap`, `ArrayDeque`)

Uses Epik's `java.util.*` prelude alongside `kotlin.collections`:

<div class="epik-embed">
<epik-kotlin label="Algorithms.kt" playground-url="../playground/">
<pre><code class="language-kotlin">import java.util.*

fun main() {
    val maxHeap = PriorityQueue&lt;Int&gt;(Comparator { a, b -&gt; b.compareTo(a) })
    listOf(4, 1, 9, 3, 7).forEach { maxHeap.add(it) }
    val top3 = List(3) { maxHeap.poll() }
    println("Top 3 elements : $top3")

    val tree = TreeMap&lt;Int, String&gt;()
    tree[10] = "alpha"
    tree[20] = "beta"
    tree[30] = "gamma"
    println("floorKey(25)   : ${tree.floorKey(25)}")
    println("ceilingKey(25) : ${tree.ceilingKey(25)}")

    val deque = ArrayDeque&lt;Int&gt;()
    deque.addLast(2); deque.addFirst(1); deque.addLast(3)
    println("ArrayDeque     : ${deque.toList()}")
}</code></pre>
</epik-kotlin>
</div>

---

## 4. Lazy Sequences, 64-bit `Long` & Regex Destructuring

64-bit wrapping `Long` arithmetic (`Kotlin.Long`), lazy generators, and regex groups:

<div class="epik-embed">
<epik-kotlin label="SequencesAndLong.kt" playground-url="../playground/">
<pre><code class="language-kotlin">fun main() {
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
    println("First 10 fibs : ${fibs.take(10).toList()}")
    println("1L shl 55     : ${(1L shl 55) + 3L}")

    val (item, qty) = Regex("([a-z]+):([0-9]+)").matchEntire("ore:42")!!.destructured
    println("Parsed regex  : $item x ${qty.toInt() + 1}")
}</code></pre>
</epik-kotlin>
</div>

---

## 5. Live Semantic Diagnostics

The editor flags the type mismatch before you run the code. Change `"not-an-int"` to `42` and press **Run**:

<div class="epik-embed">
<epik-kotlin label="LiveDiagnostics.kt" playground-url="../playground/">
<pre><code class="language-kotlin">fun main() {
    val answer: Int = "not-an-int"
    println("Answer = $answer")
}</code></pre>
</epik-kotlin>
</div>
