# Language Support & Limitations

Epik targets **Kotlin/JVM-compatible behavior** for idiomatic Kotlin standard library, collections, algorithms, and core coroutines code running in the browser. Coverage below is verified by automated unit/contract tests, 36 benchmark tests in `packages/engine`, [Benchmarks & Bundle Sizes](./benchmarks.md), and the auto-generated [Conformance Matrix](./conformance.md).

## Supported Features

| Category | Supported | Notes |
| :--- | :--- | :--- |
| **Core syntax** | `val`/`var`, type inference, top-level & local functions, `tailrec`, `vararg` + `*` spread, non-reified `inline fun`, `run`/`with`, `readln()`/`readlnOrNull()`/`readLine()`, default & named arguments, expression bodies, string templates, multiline strings (`trimIndent`), ranges (`..`, `until`, `downTo`, `step`), destructuring (including lambda `{ (k, v) -> }` and `_` skips) | Hand-written TS parser, scoped checker, and loop-lowered `tailrec` |
| **Control flow** | `if`/`else` expressions, exhaustive `sealed`/`enum`/`Boolean` `when` (subject, ranges, `is`, singletons, `else`) with subtype LUB inference, `for`, `while`, `do-while`, `break`/`continue` in loop conditions, labeled `return`, `Nothing` control-flow expressions (`?: return`/`throw`), `try`/`catch`/`finally` | Loops instrumented with bitmask-sampled `$tick()` watchdog |
| **Null safety** | Nullable types (`T?`), safe calls (`?.`), Elvis operator (`?:`), non-null assertions (`!!`), smart casts after `is` / null checks / `&&` / `\|\|` / early-exit guards | Single `!` postfix is flagged with line/column |
| **Classes & types** | Classes, `interface` (abstract & default bodies), `override`, `companion object`, `init {}`, secondary constructors, nested & `inner class`, anonymous `object`, `object`, `data object`, `data class` (`equals`, `hashCode`, `toString`, `copy`, `componentN`), `sealed`, `enum`, `Comparable<T>`, extensions & `operator fun` | Structural equality & hashing via `Kotlin.equals` / `Kotlin.hashCode` |
| **Primitives & math** | `Int`, `Double`, `Float`, `Boolean`, `Char`, 64-bit wrapping `Long` (`shl`, `shr`, `ushr`, `and`, `or`, `xor`), `Math.*`, `kotlin.math.*`, primitive arrays (`IntArray`, `LongArray`, `CharArray`, `BooleanArray`, `DoubleArray`) | 32-bit `Int` multiply (`K.imul`), `ArithmeticException` on `Int` `/ 0`, `Math.fround` for `Float`, `Kotlin.Long` |
| **Collections & sequences** | `listOf`, `mutableListOf`, `ArrayList`, `setOf`, `mutableSetOf`, `HashSet`, `LinkedHashSet`, `mapOf`, `mutableMapOf`, `HashMap`, `LinkedHashMap`, `ArrayDeque`, `Pair`, `Triple`, `map`, `filter`, `flatMap`, `fold`, `reduce`, `groupBy`, `associate*`, `windowed`, `chunked`, `zipWithNext`, `sorted*`, `sequence { yield(...) }` | Backed by `kotlin@1.9.25` stdlib |
| **Text & regex** | `String`, `StringBuilder`, `Regex`, `matchEntire`, `destructured`, `lines`, `split`, `joinToString`, char arithmetic (`'A' + 2`, `'Z' - 'A'`) | Verified in unit and benchmark tests |
| **`java.util.*` prelude** | `PriorityQueue` (natural order + `Comparator`), `TreeMap` (`floorKey`, `ceilingKey`, `lowerKey`, `higherKey`, `subMap`, `headMap`, `tailMap`), `TreeSet` (`first`, `last`, `subSet`, `headSet`, `tailSet`) | Implemented in `java-util-prelude.ts` |
| **Coroutines** | `suspend fun`, `runBlocking`, `coroutineScope`, `launch`, `async`/`await`, `Job.cancel`/`join`, `delay`, `Mutex`/`withLock`, `flow { emit(...) }`, `map`, `filter`, `collect`, `toList` | Backed by `kotlinx-coroutines-core@1.7.3` |

---

## Target Semantics & JS Runtime Boundaries

Epik uses a single canonical **Kotlin/JVM-compatible** semantics target so examples, algorithmic code, and opt-in JetBrains API fallbacks (`confType: 'java'`) stay aligned. Because execution runs on a JavaScript engine backed by `kotlin@1.9.25` (`kotlin-stdlib-js`), four runtime boundaries differ from Kotlin/JVM:

1. **`Any`-erased numbers & equality:** JavaScript has a single IEEE-754 `number` primitive. Typed `Double`/`Float` values format with `.0` in `println`, string templates, and string concatenation (`println(1.0)` prints `1.0`), whereas `Any`-erased numbers inside stdlib collections print `[1]` for `listOf(1.0)` and `(1.0 as Any) is Int` evaluates to `true`.
2. **Regex flavor:** `Regex` runs on the host JS `RegExp` engine instead of `java.util.regex.Pattern`. Java-only patterns such as possessive quantifiers (`++`) and inline flags (`(?i)`) are not supported; pass `RegexOption.IGNORE_CASE` or `RegexOption.MULTILINE` instead.
3. **Call-stack depth:** Deep non-tail-recursive recursion is bounded by the JS engine call stack (~10,000 frames in V8), unlike JVM `-Xss` configurations. Large deeply recursive JVM workloads or programs requiring `java.io.BufferedReader` fast I/O should run on `kotlinc` (JVM).
4. **Runtime version baseline:** Links against JetBrains' final standalone npm runtime bundles (`kotlin@1.9.25`, `kotlinx-coroutines-core@1.7.3`). Kotlin 2.x-only standard library additions are not included.

---

## Known Limitations

Epik trades full JVM toolchain coverage for client-side execution with no backend infrastructure:

1. **JVM & reflection APIs:** `java.io.*` (other than `readln()`/`readlnOrNull()`/`readLine()` over supplied `stdin`), `java.nio.*`, `java.net.*`, `java.time.*`, `java.math.BigInteger`, `java.util.BitSet`, reflection (`::class.java`), and external Maven/Gradle libraries are not available locally. Unsupported Kotlin features emit structured diagnostics with `kind: 'unsupported'`; opt-in `fallback="jetbrains"` in `<epik-kotlin>` (or **Epik Local + JetBrains Fallback** in the Playground) falls back to the remote JetBrains API only for these unsupported constructs while keeping genuine syntax and type errors local.
2. **Language & type-system gaps:** `lateinit`, `value`/`inline` classes, `UInt`/`ULong`, `in`/`out` variance projections, `reified` type parameters, callable references (`::fn`, `::class`), delegated properties and class delegation (`by`), annotations (`@`), subclassing built-in classes, multi-file packages, and compiler plugins (Compose, Serialization) are not yet implemented.
3. **Execution guardrails:** Local runs default to `2,500ms` wall time (configurable via `timeoutMs`) and `1 MB` stdout output.
