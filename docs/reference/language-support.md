# Language Support & Limitations

Epik targets idiomatic Kotlin standard library, collections, algorithms, and core coroutines code in the browser. Coverage below is verified by automated unit and benchmark tests in `packages/engine`.

## Supported Features

| Category | Supported | Notes |
| :--- | :--- | :--- |
| **Core syntax** | `val`/`var`, type inference, top-level & local functions, default & named arguments, expression bodies, string templates (`$x`, `${expr}`), multiline strings (`trimIndent`), ranges (`..`, `until`, `downTo`, `step`), destructuring | Hand-written TS parser and scoped checker |
| **Control flow** | `if`/`else` expressions, `when` (subject, ranges, `is` type checks, multiple branches, `else`), `for`, `while`, `do-while`, labeled `return`, `try`/`catch`/`finally`, `throw` | Loops instrumented with `$tick()` watchdog |
| **Null safety** | Nullable types (`T?`), safe calls (`?.`), Elvis operator (`?:`), non-null assertions (`!!`), smart casts after `is` / null checks | Single `!` postfix is flagged with line/column |
| **Classes & types** | Classes, primary constructors, `val`/`var` properties, inheritance, `data class` (`equals`, `hashCode`, `toString`, `copy`, `componentN`), `sealed class`, `enum class`, `object`, extension functions | Structural equality & hashing via `Kotlin.equals` / `Kotlin.hashCode` |
| **Primitives & math** | `Int`, `Double`, `Boolean`, `Char`, 64-bit wrapping `Long` (`shl`, `shr`, `ushr`, `and`, `or`, `xor`), `Math.*`, `kotlin.math.*`, primitive arrays (`IntArray`, `LongArray`, `CharArray`, `BooleanArray`, `DoubleArray`) | Backed by `Kotlin.Long` |
| **Collections & sequences** | `listOf`, `mutableListOf`, `ArrayList`, `setOf`, `mutableSetOf`, `HashSet`, `LinkedHashSet`, `mapOf`, `mutableMapOf`, `HashMap`, `LinkedHashMap`, `ArrayDeque`, `Pair`, `Triple`, `map`, `filter`, `flatMap`, `fold`, `reduce`, `groupBy`, `associate*`, `windowed`, `chunked`, `zipWithNext`, `sorted*`, `sequence { yield(...) }` | Backed by `kotlin@1.9.25` stdlib |
| **Text & regex** | `String`, `StringBuilder`, `Regex`, `matchEntire`, `destructured`, `lines`, `split`, `joinToString`, char arithmetic (`'A' + 2`, `'Z' - 'A'`) | Verified in unit and benchmark tests |
| **`java.util.*` prelude** | `PriorityQueue` (natural order + `Comparator`), `TreeMap` (`floorKey`, `ceilingKey`, `lowerKey`, `higherKey`, `subMap`, `headMap`, `tailMap`), `TreeSet` (`first`, `last`, `subSet`, `headSet`, `tailSet`) | Implemented in `java-util-prelude.ts` |
| **Coroutines** | `suspend fun`, `runBlocking`, `coroutineScope`, `launch`, `async`/`await`, `delay`, `Mutex`/`withLock`, `flow { emit(...) }`, `map`, `filter`, `collect`, `toList` | Backed by `kotlinx-coroutines-core@1.7.3` |

---

## Known Limitations

Epik trades full JVM toolchain coverage for client-side execution with no backend infrastructure:

1. **JVM & reflection APIs:** `java.io.*`, `java.nio.*`, `java.net.*`, `java.time.*`, reflection (`::class.java`), and external Maven/Gradle libraries are not available locally. Use opt-in `fallback="jetbrains"` in `<epik-kotlin>` or select **JetBrains API** in the Playground for JVM-specific code.
2. **Advanced type system features:** Exhaustive sealed `when` expressions without an `else` branch currently infer `Any` in `checker.ts` (include an `else` branch when returning a specific type). Complex generic variance projections (`in`/`out`), inline reified type parameters, delegated properties (`by lazy`), multi-file packages, and compiler plugins (Compose, Serialization) are not yet implemented.
3. **Runtime version baseline:** Links against JetBrains' final standalone npm runtime bundles (`kotlin@1.9.25`, `kotlinx-coroutines-core@1.7.3`). Kotlin 2.x-only standard library additions are not included.
4. **Execution guardrails:** Local runs are capped at `2,500ms` wall time and `1 MB` stdout output.
