# Conformance & `kotlinc` Parity Matrix

<!-- Generated from .cache/conformance-diff-report.json and .cache/conformance-box-report.json via pnpm conformance:docs -->

Generated from automated local runs against `kotlinc-jvm 2.1.20` (2026-12-15) and `JetBrains/kotlin@v2.1.20` commit `658a2010` (2026-12-15).

## Executive Scorecard

| Benchmark Baseline | Scope | Verified Passing / Match | Declined Cleanly | Bad (Silent Divergence / Crash / Timeout) |
| :--- | ---: | ---: | ---: | ---: |
| **Differential Parity vs. `kotlinc 2.1.20`** | 41 tracked programs | **41/41 (100.0%)** | 0 | **0** (`0` divergent, `0` runtime errors) |
| **`JetBrains/kotlin@v2.1.20` `codegen/box`** | 4,835 in-scope of 9,503 | **1,133 (23.43%)** | 3,695 (`1,578` explicit `unsupported`) | **7** (`4` runtime-error, `3` wrong-output) |

Epik enforces a **`bad === 0`** engineering goal: valid Kotlin constructs outside the local browser compiler emit structured `kind: 'unsupported'` diagnostics (`fallback="jetbrains"` routes only those runs to JetBrains' compiler API) instead of failing silently or guessing.

---

## What Epik Supports Today (Task-Oriented Summary)

| Workload Category | Status vs. `kotlinc` | Verified Coverage | Unsupported / Boundary Behavior |
| :--- | :--- | :--- | :--- |
| **Algorithms & Data Structures** | Supported (byte-identical) | 9 differential tests + 32 `java.util` unit tests + `tailrec` lowering | Deep non-`tailrec` recursion (>~10k V8 frames) or `java.io.*` requires JVM; `TreeMap`/`TreeSet` currently use sorted array storage |
| **Collections, Sequences & Text** | Supported (byte-identical) | 13 differential tests + contract suite | Backed by `kotlin@1.9.25`; `Regex` uses JS `RegExp` dialect (use `RegexOption` enums instead of inline `(?i)` or `++`) |
| **Numeric Semantics & Math** | Supported (byte-identical) | 7 differential tests + IEEE/64-bit `Long` tests | Typed `Double`/`Float` format with `.0`; `Any`-erased collections follow JS IEEE-754 `number` rules (see [Language Support](./language-support.md)) |
| **OOP, Extensions & Type System** | Core Kotlin `1.9.25` subset | `codegen/box` classes/objects/when/functions + contract tests | `interface` + default bodies, `companion object`, `init`, secondary ctors, `inner class`, `object`, extensions, `operator fun`, `vararg`/`*`, non-reified `inline`, exhaustive `sealed`/`enum` `when`, subtype LUB |
| **Standard Input (`stdin`)** | Supported (`readln` / `readLine`) | `RunOptions.stdin`, `<epik-kotlin stdin show-stdin>`, Playground `Input (stdin)` tab | Line-buffered string input (file/stream `java.io.*` I/O requires JVM or remote fallback) |
| **Coroutines & Flow** | Core subset supported | 7 differential tests + 21 unit tests | `runBlocking`, `coroutineScope`, `launch`, `async`/`await`, `Job.cancel`/`join`, `delay`, `Mutex.withLock`, cold `flow`; `Channel`/dispatchers/virtual time are declined cleanly |
| **Language Constructs Outside Local Subset** | Explicit `kind: 'unsupported'` | Flagged statically at compile time | `reified` type parameters, delegation (`by`), callable references (`::`), `value` classes, `lateinit`, `in`/`out` variance projections, annotations (`@`), `java.math.BigInteger`, `java.util.BitSet` |

---

## Tracked Differential Parity vs. `kotlinc 2.1.20` (`pnpm conformance:diff`)

All **41 tracked programs** (36 benchmarks + 5 Playground snippets) are compiled and run on both `kotlinc-jvm 2.1.20` and `@epik-js/engine`, asserting exact stdout equality:

| # | Suite | Program | Status | Epik Compile (ms) | Epik Run (ms) |
| ---: | :--- | :--- | :--- | ---: | ---: |
| 1 | `Algorithms` | `64-bit adjacent-bit swap` | **MATCH** | 1.43 | 5.60 |
| 2 | `Algorithms` | `PriorityQueue default and comparator` | **MATCH** | 1.83 | 1.07 |
| 3 | `Algorithms` | `Official ArrayDeque` | **MATCH** | 0.95 | 1.47 |
| 4 | `Algorithms` | `TreeMap and TreeSet navigation` | **MATCH** | 2.00 | 4.14 |
| 5 | `Algorithms` | `Linked nodes and trees` | **MATCH** | 1.17 | 0.53 |
| 6 | `Stdlib & Text` | `Multiline input and line parsing` | **MATCH** | 0.87 | 3.75 |
| 7 | `Stdlib & Text` | `Regex destructuring` | **MATCH** | 0.54 | 2.01 |
| 8 | `Stdlib & Text` | `Data class HashSet and HashMap contracts` | **MATCH** | 1.86 | 2.05 |
| 9 | `Stdlib & Text` | `Windowed chunked and zipWithNext` | **MATCH** | 1.23 | 1.81 |
| 10 | `Stdlib & Text` | `Enum and when` | **MATCH** | 1.00 | 0.59 |
| 11 | `Stdlib & Text` | `Sealed class and smart casts` | **MATCH** | 1.02 | 0.93 |
| 12 | `Stdlib & Text` | `Long wrapping and unsigned shifts` | **MATCH** | 0.33 | 1.14 |
| 13 | `Stdlib & Text` | `Pair and List structural hashing` | **MATCH** | 0.82 | 0.85 |
| 14 | `Stdlib & Text` | `Lazy infinite sequence` | **MATCH** | 0.71 | 0.87 |
| 15 | `Stdlib & Text` | `Named arguments and integer division` | **MATCH** | 0.55 | 0.42 |
| 16 | `Coroutines` | `runBlocking launch child completion` | **MATCH** | 0.49 | 9.11 |
| 17 | `Coroutines` | `suspend async await` | **MATCH** | 0.92 | 3.65 |
| 18 | `Coroutines` | `Nested structured scope` | **MATCH** | 0.61 | 3.54 |
| 19 | `Coroutines` | `Mutex protected updates` | **MATCH** | 1.36 | 6.56 |
| 20 | `Coroutines` | `Flow builder map and collect` | **MATCH** | 0.81 | 2.54 |
| 21 | `Coroutines` | `Flow toList terminal operator` | **MATCH** | 0.78 | 0.87 |
| 22 | `Coroutines` | `Job cancel and structured exception propagation` | **MATCH** | 2.20 | 24.23 |
| 23 | `Semantics` | `Euclidean mod vs remainder on negative Int and Long` | **MATCH** | 0.72 | 0.63 |
| 24 | `Semantics` | `Int and Long radix toString and toInt` | **MATCH** | 0.74 | 0.61 |
| 25 | `Semantics` | `Mixed Long and Double comparison and IEEE NaN` | **MATCH** | 0.69 | 0.89 |
| 26 | `Semantics` | `kotlin.math and java.lang.Math parity on Int Long Double` | **MATCH** | 1.68 | 1.49 |
| 27 | `Semantics` | `Empty sumOf Long type and Int plus Float rounding` | **MATCH** | 1.18 | 1.06 |
| 28 | `Algorithms` | `PriorityQueue contains remove clear and structural equality` | **MATCH** | 1.75 | 1.15 |
| 29 | `Algorithms` | `TreeMap headMap tailMap entries and TreeSet range views` | **MATCH** | 1.61 | 1.66 |
| 30 | `Algorithms` | `Array copyOf copyOfRange fill contentEquals and binarySearch` | **MATCH** | 1.18 | 2.08 |
| 31 | `Algorithms` | `ArrayDeque safe null removal and boundary checks` | **MATCH** | 0.60 | 0.72 |
| 32 | `Stdlib & Text` | `StringBuilder deleteCharAt insert setCharAt and substring` | **MATCH** | 0.78 | 0.65 |
| 33 | `Stdlib & Text` | `String trimStart trimEnd removeSurrounding replaceFirst and orEmpty` | **MATCH** | 0.66 | 1.03 |
| 34 | `Stdlib & Text` | `Collections windowed partialWindows coerceIn range and mapValues` | **MATCH** | 1.93 | 2.71 |
| 35 | `Semantics` | `Char case predicates and conversions` | **MATCH** | 0.37 | 0.82 |
| 36 | `Semantics` | `Numeric absoluteValue property and Int/Long overflow guards` | **MATCH** | 0.27 | 0.43 |
| 37 | `Playground` | `collections` | **MATCH** | 0.90 | 1.09 |
| 38 | `Playground` | `coroutines` | **MATCH** | 1.95 | 4.58 |
| 39 | `Playground` | `data-sealed` | **MATCH** | 1.52 | 0.77 |
| 40 | `Playground` | `algorithms` | **MATCH** | 1.42 | 1.25 |
| 41 | `Playground` | `sequences` | **MATCH** | 0.95 | 1.65 |

---

## Upstream `JetBrains/kotlin@v2.1.20` `codegen/box` Breakdown

Single-file upstream compiler tests excluding 4,668 platform-specific, multi-file, reflection, compiler-internal, or Kotlin-test helper suites:

| Category | In-Scope | Pass | Pass % | Declined | Bad |
| :--- | ---: | ---: | ---: | ---: | ---: |
| `ranges` | 824 | 83 | 10.1% | 741 | 0 |
| `inlineClasses` | 743 | 2 | 0.3% | 741 | 0 |
| `controlStructures` | 215 | 138 | 64.2% | 77 | 0 |
| `callableReference` | 213 | 3 | 1.4% | 210 | 0 |
| `inference` | 198 | 7 | 3.5% | 191 | 0 |
| `classes` | 118 | 55 | 46.6% | 63 | 0 |
| `closures` | 104 | 68 | 65.4% | 36 | 0 |
| `functions` | 101 | 46 | 45.5% | 55 | 0 |
| `bridges` | 97 | 17 | 17.5% | 79 | 1 |
| `objects` | 97 | 45 | 46.4% | 52 | 0 |
| `when` | 96 | 41 | 42.7% | 55 | 0 |
| `enum` | 95 | 23 | 24.2% | 72 | 0 |
| `properties` | 95 | 26 | 27.4% | 69 | 0 |
| `arrays` | 92 | 41 | 44.6% | 51 | 0 |
| `primitiveTypes` | 92 | 66 | 71.7% | 26 | 0 |
| `defaultArguments` | 76 | 51 | 67.1% | 25 | 0 |
| `delegatedProperty` | 67 | 0 | 0.0% | 67 | 0 |
| `multiDecl` | 64 | 14 | 21.9% | 50 | 0 |
| `regressions` | 63 | 28 | 44.4% | 35 | 0 |
| `extensionFunctions` | 55 | 8 | 14.5% | 47 | 0 |

### Top Declined Clusters (Explicitly Outside Local Subset Today)

| Count | Diagnostic Cluster |
| ---: | :--- |
| 674 | `Value / inline classes are not yet supported in Epik local execution` |
| 643 | `Expected '<id>', found '<id>'` |
| 590 | `Only safe (?.) or non-null asserted (!!.) calls are allowed on a nullable receiver of type Any?` |
| 214 | `Annotations ('<id>') are not supported in Epik local execution` |
| 207 | `Callable references ('<id>') are not yet supported in Epik local execution` |
| 134 | `Expected identifier` |
| 104 | `Expected expression, found '<id>'` |
| 63 | `Delegated properties ('<id>') are not yet supported in Epik local execution` |
| 62 | `Generic variance modifier ('<id>') is not yet supported in Epik local execution` |
| 53 | `Class delegation ('<id>') is not yet supported in Epik local execution` |
| 43 | `Inheriting from '<id>' is not yet supported in Epik local execution` |
| 41 | `Type mismatch: inferred type is Int but Long was expected` |

### Remaining `bad` Cases Explained (7 of 4,835)

Remaining `bad` cases consist of documented JS IEEE-754 `number`/type-erasure boundaries and JVM-only bytecode/cast flag tests (`JS_IR`-ignored or `-Xbinary=genericSafeCasts=true`), with zero compiler crashes and zero worker timeouts:

1. `basics/unchecked_cast12.kt` (`runtime-error`) — `Unsupported Kotlin property: s`
2. `binaryOp/eqNullableDoublesToInt.kt` (`runtime-error`) — `eq_double_any(0.0, 0)`
3. `binaryOp/eqNullableDoublesToIntWithTP.kt` (`runtime-error`) — `eq_double_any(0.0, 0)`
4. `binaryOp/eqNullableDoublesWithTP.kt` (`runtime-error`) — `!eq_double_doubleN(0.0, -0.0)`
5. `binaryOp/eqNullableToPrimitiveWithSideEffects.kt` (`wrong-output`) — `Expected "OK", got "OKOK"`
6. `bridges/kt46389.kt` (`wrong-output`) — `Expected "OK", got "KK"`
7. `casts/asForConstants.kt` (`wrong-output`) — `Expected "OK", got "fail 2"`

## Reproduce Locally

```bash
pnpm build:packages
pnpm conformance:diff   # Runs 41 programs vs. local kotlinc 2.1.20
pnpm conformance:box    # Runs 4,835 JetBrains/kotlin codegen/box tests
pnpm conformance:docs   # Regenerates this page from .cache/*.json
```
