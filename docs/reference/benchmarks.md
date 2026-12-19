# Benchmarks & Bundle Sizes

Correctness and build artifacts are verified in CI (`lint`, `typecheck`, `build:site`, Vitest unit/contract/benchmark tests, and Playwright Chromium E2E tests) and locally across `kotlinc 2.1.20` differential parity and upstream `codegen/box` conformance harnesses.

## Reproducing Checks Locally

```bash
pnpm install
pnpm test              # Vitest: parser, checker, stdlib contract, coroutines, java.util prelude, runner pool, 36 benchmarks, codemirror, embed, playground snippets & share codec
pnpm lint              # Oxlint across packages/, apps/, scripts/
pnpm typecheck         # TypeScript typecheck across all workspace packages
pnpm build:site        # Builds packages, embed bundle, Playground app, and MkDocs Material site
pnpm test:e2e          # Playwright Chromium tests against merged site/ (/epik/ embeds and /epik/playground/)
pnpm conformance:box   # Runs JetBrains/kotlin@v2.1.20 compiler/testData/codegen/box against @epik-js/engine
pnpm conformance:diff  # Runs 41 tracked programs (36 benchmarks + 5 playground snippets) against Epik and local kotlinc 2.1.20 JVM; supports -- --dir <path>
```

---

## Conformance & `kotlinc` Differential Parity

Epik measures compiler compatibility against two external baselines rather than relying solely on self-authored unit tests:

1. **Upstream `JetBrains/kotlin@v2.1.20` `compiler/testData/codegen/box`** (`pnpm conformance:box`): Sparse-checks out all `9,503` official `.kt` codegen box tests into `.cache/kotlin-codegen-box/`, excludes `4,668` platform-specific, multi-file, reflection, or compiler-internal tests by documented directive rules, and evaluates the remaining `4,835` single-file tests.
2. **Differential parity against local `kotlinc 2.1.20` JVM** (`pnpm conformance:diff`): Compiles and runs all `41` tracked programs (`36` benchmarks from `packages/engine/src/compiler/benchmarks.ts` and `5` Playground examples from `apps/playground/src/snippets.ts`) on both local `kotlinc-jvm 2.1.20` (with `kotlinx-coroutines-core-jvm 1.7.3`) and `@epik-js/engine`, asserting byte-for-byte stdout equality (supports `-- --dir <path>` for custom `.kt` directories).

| Suite | Evaluated | Pass / Match | Declined | Bad (Wrong Output / Runtime Crash / Compiler Crash) |
| :--- | ---: | ---: | ---: | ---: |
| `JetBrains/kotlin@v2.1.20` `codegen/box` (in-scope) | 4,835 | 1,133 (23.43%) | 3,695 (`1,578` explicit `unsupported`, `2,117` compile-rejected) | 7 (`4` runtime errors, `3` wrong output; `0` crashes/timeouts) |
| Tracked benchmarks & snippets vs. `kotlinc 2.1.20` | 41 | 41 (100.0%) | 0 | 0 |

The `7` remaining `bad` cases in `codegen/box` are documented `JS_IR`-ignored IEEE-754 single-`number`/type-erasure boundary tests and JVM-only bytecode/cast flag edge tests (`binaryOp/eqNullableDoubles*`, `binaryOp/eqNullableToPrimitiveWithSideEffects.kt`, `basics/unchecked_cast12.kt`, `bridges/kt46389.kt`, `casts/asForConstants.kt`), with zero compiler crashes and zero timeouts. Valid Kotlin features outside Epik's local subset are flagged cleanly at compile time with structured `kind: 'unsupported'` diagnostics. See the auto-generated [Conformance Matrix](conformance.md) (`pnpm conformance:docs`) for the full `bad` list and per-directory `codegen/box` breakdown.

---

## Measured Bundle Sizes

Measured directly on the built outputs in `packages/*/dist`:

| Artifact | Purpose | Raw Size | Gzip Size |
| :--- | :--- | ---: | ---: |
| `@epik-js/engine/analyzer` (`analyzer.js` + `checker-*.js`) | Main-thread lexer, parser, and semantic checker (no Kotlin runtime) | 143.3 KB | 34.3 KB |
| `@epik-js/engine/runner` (`runner.js` + `runner-*.js`) | Main-thread worker pool & optional JetBrains API client | 14.3 KB | 4.4 KB |
| `@epik-js/codemirror` (`index.js`, peer CM6 external) | Kotlin mode, AST autocomplete, KDocs, IntelliJ themes, linter | 96.0 KB | 16.3 KB |
| `@epik-js/embed` (`epik-embed.iife.js`) | Self-contained `<epik-kotlin>` custom element + CodeMirror 6 + analyzer (no Kotlin runtime) | 599.7 KB | 176.6 KB |
| `@epik-js/embed` worker (`epik-worker.js`) | On-demand Web Worker containing compiler + `kotlin@1.9.25` + `kotlinx-coroutines-core@1.7.3` | 2,111.0 KB | 365.4 KB |

---

## Benchmark Suite Coverage (`packages/engine/src/compiler/benchmarks.ts`)

| Suite | Count | Coverage |
| :--- | ---: | :--- |
| **Algorithms & Data Structures (`Algorithms`)** | 9 | 64-bit adjacent-bit swap (`Long`), `PriorityQueue` (`Comparator`, `contains`, `remove`, `clear`), official `ArrayDeque` (including `removeFirstOrNull`/`removeLastOrNull`), `TreeMap`/`TreeSet` navigation & range views (`headMap`/`tailMap`/`subMap`/`*Entry`), array `copyOf`/`fill`/`binarySearch`, linked nodes & binary trees |
| **Idiomatic Kotlin & Text (`Stdlib & Text`)** | 13 | Multiline `trimIndent` parsing, `Regex` destructuring, `data class` `HashSet`/`HashMap` contracts, `windowed` (including `partialWindows`), `chunked`, `zipWithNext`, `enum`/`when`, `sealed class` smart casts, 64-bit `Long` wrapping/unsigned shifts, structural `Pair`/`List` hashing, lazy infinite `sequence`, `StringBuilder` (`deleteCharAt`/`insert`/`setCharAt`), `String` helpers & `orEmpty`, named arguments & char arithmetic |
| **Semantics & Numeric Parity (`Semantics`)** | 7 | Euclidean `mod` vs `rem` on negative `Int`/`Long`, radix `toString(radix)`/`toInt(radix)`, mixed `Long`/`Double` comparison & IEEE `NaN`, `kotlin.math.*` vs `java.lang.Math.*` (`Math.round` → `Long`, `kotlin.math.round` half-to-even, 64-bit `Math.max`, `Int.MIN_VALUE` `abs` wrap), empty `sumOf { Long }` & `Int + Float`, `Char` predicates, `.absoluteValue` |
| **Coroutines (`Coroutines`)** | 7 | `runBlocking` + `launch`, `suspend` + `async`/`await`, nested `coroutineScope` sibling cancellation, `Job.cancel()`/`Deferred.cancel()`, `Mutex.withLock` exception unlock, cold `flow` + `map` + `collect` & `toList` |

---

## Measuring Runtime Timing on Your Hardware

Client execution time varies by snippet size, coroutine delays, first-run JIT warmup, and device CPU. Both `<epik-kotlin>` embeds and the [Online Playground](../../playground/) report `compile`, `run`, and `total` timing in milliseconds on every run, and the Playground engine selector lets you run the same snippet on **Epik Local (Browser)** vs. **JetBrains API (Remote)** directly in your browser.
