# Benchmarks & Bundle Sizes

Correctness and build artifacts are verified locally and in CI across unit tests, language benchmarks, and headless Chromium browser tests.

## Reproducing Checks Locally

```bash
pnpm install
pnpm test        # Vitest: parser, checker, coroutines, java.util prelude, runner pool, 21 benchmarks, codemirror, embed, playground snippets & share codec
pnpm lint        # Oxlint across packages/, apps/, scripts/
pnpm typecheck   # TypeScript typecheck across all workspace packages
pnpm build:site  # Builds packages, embed bundle, Playground app, and MkDocs Material site
pnpm test:e2e    # Playwright Chromium tests against merged site/ (/epik/ embeds and /epik/playground/)
```

---

## Measured Bundle Sizes

Measured directly on the built outputs in `packages/*/dist`:

| Artifact | Purpose | Raw Size | Gzip Size |
| :--- | :--- | ---: | ---: |
| `@epik-js/engine/analyzer` (`analyzer.js` + `checker-*.js`) | Main-thread lexer, parser, and semantic checker (no Kotlin runtime) | 63.1 KB | 16.3 KB |
| `@epik-js/engine/runner` (`runner.js` + `runner-*.js`) | Main-thread worker pool & optional JetBrains API client | 10.5 KB | 3.0 KB |
| `@epik-js/codemirror` (`index.js`, peer CM6 external) | Kotlin mode, AST autocomplete, KDocs, IntelliJ themes, linter | 93.1 KB | 15.7 KB |
| `@epik-js/embed` (`epik-embed.iife.js`) | Self-contained `<epik-kotlin>` custom element + CodeMirror 6 + analyzer (no Kotlin runtime) | 519.6 KB | 154.4 KB |
| `@epik-js/embed` worker (`epik-worker.js`) | On-demand Web Worker containing compiler + `kotlin@1.9.25` + `kotlinx-coroutines-core@1.7.3` | 1,935.6 KB | 324.5 KB |

---

## Benchmark Suite Coverage (`packages/engine/src/compiler/benchmarks.ts`)

| Suite | Count | Coverage |
| :--- | ---: | :--- |
| **Algorithms & Data Structures (`Algorithms`)** | 5 | 64-bit adjacent-bit swap (`Long`), `PriorityQueue` with custom `Comparator`, official `ArrayDeque`, `TreeMap`/`TreeSet` navigation, linked nodes & binary trees |
| **Idiomatic Kotlin & Text (`Stdlib & Text`)** | 10 | Multiline `trimIndent` parsing, `Regex` destructuring, `data class` `HashSet`/`HashMap` contracts, `windowed`/`chunked`/`zipWithNext`, `enum`/`when`, `sealed class` smart casts, 64-bit `Long` wrapping/unsigned shifts, structural `Pair`/`List` hashing, lazy infinite `sequence`, named arguments & char arithmetic |
| **Coroutines (`Coroutines`)** | 6 | `runBlocking` + `launch`, `suspend` + `async`/`await`, nested `coroutineScope`, `Mutex.withLock`, cold `flow` + `map` + `collect` & `toList` |

---

## Measuring Runtime Timing on Your Hardware

Client execution time varies by snippet size, coroutine delays, first-run JIT warmup, and device CPU. Both `<epik-kotlin>` embeds and the [Online Playground](../playground/) report `compile`, `run`, and `total` timing in milliseconds on every run, and the Playground engine selector lets you run the same snippet on **Epik Local (Browser)** vs. **JetBrains API (Remote)** directly in your browser.
