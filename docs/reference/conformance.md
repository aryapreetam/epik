# Conformance & `kotlinc` Parity Matrix

<!-- Generated from .cache/conformance-diff-report.json and .cache/conformance-box-report.json via pnpm conformance:docs -->

Generated from automated local runs against `kotlinc-jvm 2.1.20` (2026-12-06) and `JetBrains/kotlin@v2.1.20` commit `658a2010` (2026-12-06).

## Executive Scorecard

| Benchmark Baseline | Scope | Verified Passing / Match | Declined Cleanly | Bad (Silent Divergence / Crash / Timeout) |
| :--- | ---: | ---: | ---: | ---: |
| **Differential Parity vs. `kotlinc 2.1.20`** | 41 tracked programs | **41/41 (100.0%)** | 0 | **0** (`0` divergent, `0` runtime errors) |
| **`JetBrains/kotlin@v2.1.20` `codegen/box`** | 4,835 in-scope of 9,503 | **592 (12.24%)** | 4,241 (`2,443` explicit `unsupported`) | **2** (`1` runtime error, `1` wrong output; `0` crashes/timeouts) |

Epik enforces a **`bad === 0`** engineering goal: valid Kotlin constructs outside the local browser compiler emit structured `kind: 'unsupported'` diagnostics (`fallback="jetbrains"` routes only those runs to JetBrains' compiler API) instead of failing silently or guessing.

---

## What Epik Supports Today (Task-Oriented Summary)

| Workload Category | Status vs. `kotlinc` | Verified Coverage | Unsupported / Boundary Behavior |
| :--- | :--- | :--- | :--- |
| **Algorithms & Data Structures** | Supported (byte-identical) | 9 differential tests + 32 `java.util` unit tests | Deep non-`tailrec` recursion (>~10k V8 frames) or `java.io.*` requires JVM; `TreeMap`/`TreeSet` currently use sorted array storage |
| **Collections, Sequences & Text** | Supported (byte-identical) | 13 differential tests + contract suite | Backed by `kotlin@1.9.25`; `Regex` uses JS `RegExp` dialect (use `RegexOption` enums instead of inline `(?i)` or `++`) |
| **Numeric Semantics & Math** | Supported (byte-identical) | 7 differential tests + IEEE/64-bit `Long` tests | Typed `Double`/`Float` format with `.0`; `Any`-erased collections follow JS IEEE-754 `number` rules (see [Language Support](./language-support.md)) |
| **Coroutines & Flow** | Core subset supported | 7 differential tests + 21 unit tests | `runBlocking`, `coroutineScope`, `launch`, `async`/`await`, `Job.cancel`/`join`, `delay`, `Mutex.withLock`, cold `flow`; `Channel`/dispatchers/virtual time are declined cleanly |
| **Language Constructs Outside Local Subset** | Explicit `kind: 'unsupported'` | Flagged statically at compile time | `interface`, `companion object`, `init`, extensions, `operator fun`, lambda destructuring, `vararg`, `reified`, `by`, `::`, `value class`, `readln()` |

---

## Tracked Differential Parity vs. `kotlinc 2.1.20` (`pnpm conformance:diff`)

All **41 tracked programs** (36 benchmarks + 5 Playground snippets) are compiled and run on both `kotlinc-jvm 2.1.20` and `@epik-js/engine`, asserting exact stdout equality:

| # | Suite | Program | Status | Epik Compile (ms) | Epik Run (ms) |
| ---: | :--- | :--- | :--- | ---: | ---: |
| 1 | `Algorithms` | `64-bit adjacent-bit swap` | **MATCH** | 1.17 | 5.38 |
| 2 | `Algorithms` | `PriorityQueue default and comparator` | **MATCH** | 1.35 | 3.05 |
| 3 | `Algorithms` | `Official ArrayDeque` | **MATCH** | 0.69 | 1.45 |
| 4 | `Algorithms` | `TreeMap and TreeSet navigation` | **MATCH** | 1.37 | 2.24 |
| 5 | `Algorithms` | `Linked nodes and trees` | **MATCH** | 0.97 | 0.70 |
| 6 | `Stdlib & Text` | `Multiline input and line parsing` | **MATCH** | 0.67 | 3.34 |
| 7 | `Stdlib & Text` | `Regex destructuring` | **MATCH** | 0.68 | 2.02 |
| 8 | `Stdlib & Text` | `Data class HashSet and HashMap contracts` | **MATCH** | 1.27 | 1.67 |
| 9 | `Stdlib & Text` | `Windowed chunked and zipWithNext` | **MATCH** | 1.15 | 1.84 |
| 10 | `Stdlib & Text` | `Enum and when` | **MATCH** | 0.88 | 0.58 |
| 11 | `Stdlib & Text` | `Sealed class and smart casts` | **MATCH** | 0.87 | 1.14 |
| 12 | `Stdlib & Text` | `Long wrapping and unsigned shifts` | **MATCH** | 0.36 | 1.11 |
| 13 | `Stdlib & Text` | `Pair and List structural hashing` | **MATCH** | 0.55 | 0.86 |
| 14 | `Stdlib & Text` | `Lazy infinite sequence` | **MATCH** | 0.54 | 0.85 |
| 15 | `Stdlib & Text` | `Named arguments and integer division` | **MATCH** | 0.39 | 0.40 |
| 16 | `Coroutines` | `runBlocking launch child completion` | **MATCH** | 0.38 | 7.76 |
| 17 | `Coroutines` | `suspend async await` | **MATCH** | 0.77 | 3.76 |
| 18 | `Coroutines` | `Nested structured scope` | **MATCH** | 0.48 | 2.45 |
| 19 | `Coroutines` | `Mutex protected updates` | **MATCH** | 0.99 | 6.72 |
| 20 | `Coroutines` | `Flow builder map and collect` | **MATCH** | 0.80 | 3.49 |
| 21 | `Coroutines` | `Flow toList terminal operator` | **MATCH** | 0.77 | 0.98 |
| 22 | `Coroutines` | `Job cancel and structured exception propagation` | **MATCH** | 2.09 | 32.55 |
| 23 | `Semantics` | `Euclidean mod vs remainder on negative Int and Long` | **MATCH** | 0.74 | 0.82 |
| 24 | `Semantics` | `Int and Long radix toString and toInt` | **MATCH** | 0.73 | 0.62 |
| 25 | `Semantics` | `Mixed Long and Double comparison and IEEE NaN` | **MATCH** | 0.42 | 0.97 |
| 26 | `Semantics` | `kotlin.math and java.lang.Math parity on Int Long Double` | **MATCH** | 1.05 | 1.36 |
| 27 | `Semantics` | `Empty sumOf Long type and Int plus Float rounding` | **MATCH** | 0.82 | 0.77 |
| 28 | `Algorithms` | `PriorityQueue contains remove clear and structural equality` | **MATCH** | 1.32 | 1.14 |
| 29 | `Algorithms` | `TreeMap headMap tailMap entries and TreeSet range views` | **MATCH** | 1.31 | 1.68 |
| 30 | `Algorithms` | `Array copyOf copyOfRange fill contentEquals and binarySearch` | **MATCH** | 1.07 | 1.94 |
| 31 | `Algorithms` | `ArrayDeque safe null removal and boundary checks` | **MATCH** | 0.51 | 0.75 |
| 32 | `Stdlib & Text` | `StringBuilder deleteCharAt insert setCharAt and substring` | **MATCH** | 0.49 | 0.63 |
| 33 | `Stdlib & Text` | `String trimStart trimEnd removeSurrounding replaceFirst and orEmpty` | **MATCH** | 0.70 | 1.11 |
| 34 | `Stdlib & Text` | `Collections windowed partialWindows coerceIn range and mapValues` | **MATCH** | 1.86 | 2.99 |
| 35 | `Semantics` | `Char case predicates and conversions` | **MATCH** | 0.27 | 1.00 |
| 36 | `Semantics` | `Numeric absoluteValue property and Int/Long overflow guards` | **MATCH** | 0.26 | 0.46 |
| 37 | `Playground` | `collections` | **MATCH** | 1.51 | 1.84 |
| 38 | `Playground` | `coroutines` | **MATCH** | 1.67 | 4.38 |
| 39 | `Playground` | `data-sealed` | **MATCH** | 1.49 | 0.84 |
| 40 | `Playground` | `algorithms` | **MATCH** | 1.78 | 1.58 |
| 41 | `Playground` | `sequences` | **MATCH** | 0.87 | 1.71 |

---

## Upstream `JetBrains/kotlin@v2.1.20` `codegen/box` Breakdown

Single-file upstream compiler tests excluding 4,668 platform-specific, multi-file, reflection, compiler-internal, or Kotlin-test helper suites:

| Category | In-Scope | Pass | Pass % | Declined | Bad |
| :--- | ---: | ---: | ---: | ---: | ---: |
| `ranges` | 824 | 80 | 9.7% | 744 | 0 |
| `inlineClasses` | 743 | 0 | 0.0% | 743 | 0 |
| `controlStructures` | 215 | 100 | 46.5% | 115 | 0 |
| `callableReference` | 213 | 1 | 0.5% | 212 | 0 |
| `inference` | 198 | 1 | 0.5% | 197 | 0 |
| `classes` | 118 | 17 | 14.4% | 101 | 0 |
| `closures` | 104 | 35 | 33.7% | 69 | 0 |
| `functions` | 101 | 11 | 10.9% | 90 | 0 |
| `bridges` | 97 | 2 | 2.1% | 95 | 0 |
| `objects` | 97 | 11 | 11.3% | 86 | 0 |
| `when` | 96 | 31 | 32.3% | 65 | 0 |
| `enum` | 95 | 14 | 14.7% | 81 | 0 |
| `properties` | 95 | 7 | 7.4% | 88 | 0 |
| `arrays` | 92 | 18 | 19.6% | 74 | 0 |
| `primitiveTypes` | 92 | 60 | 65.2% | 32 | 0 |
| `defaultArguments` | 76 | 9 | 11.8% | 67 | 0 |
| `delegatedProperty` | 67 | 0 | 0.0% | 67 | 0 |
| `multiDecl` | 64 | 1 | 1.6% | 63 | 0 |
| `regressions` | 63 | 14 | 22.2% | 49 | 0 |
| `extensionFunctions` | 55 | 1 | 1.8% | 54 | 0 |

### Top Declined Clusters (Explicitly Outside Local Subset Today)

| Count | Diagnostic Cluster |
| ---: | :--- |
| 655 | `Expected '<id>', found '<id>'` |
| 567 | `Value / inline classes are not yet supported in Epik local execution` |
| 503 | `Only safe (?.) or non-null asserted (!!.) calls are allowed on a nullable receiver of type Any?` |
| 464 | `Interfaces ('<id>') are not yet supported in Epik local execution` |
| 208 | `Custom '<id>' overloading is not yet supported in Epik local execution` |
| 189 | `Annotations ('<id>') are not supported in Epik local execution` |
| 146 | `Extension function '<id>' is not yet supported in Epik local execution` |
| 139 | `Callable references ('<id>') are not yet supported in Epik local execution` |
| 109 | `Expected identifier` |
| 106 | `Inner classes ('<id>') are not yet supported in Epik local execution` |
| 95 | `Companion objects ('<id>') are not yet supported in Epik local execution` |
| 95 | `Expected expression, found '<id>'` |

### Remaining `bad` Cases Explained (`2` of `4,835`)

Both remaining `bad` cases are upstream `JS_IR`-ignored `binaryOp` tests reflecting documented JavaScript IEEE-754 single-number boundaries rather than compiler or worker crashes:

1. `binaryOp/eqNullableDoublesToInt.kt` — `Any`-erased numeric identity where JS conflates `1.0` and `1` into IEEE-754 `number`.
2. `binaryOp/eqNullableToPrimitiveWithSideEffects.kt` — JVM-only bytecode RHS skip quirk on nullable primitive equality.

## Reproduce Locally

```bash
pnpm build:packages
pnpm conformance:diff   # Runs 41 programs vs. local kotlinc 2.1.20
pnpm conformance:box    # Runs 4,835 JetBrains/kotlin codegen/box tests
pnpm conformance:docs   # Regenerates this page from .cache/*.json
```
