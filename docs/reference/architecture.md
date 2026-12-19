# Architecture & Trade-Offs

## Compilation & Execution Pipeline

Epik compiles Kotlin source to JavaScript in TypeScript without proprietary compiler binaries or a mandatory backend execution server.

```mermaid
flowchart LR
    Src["Kotlin Source"] --> Lex["Lexer & AST Parser\n(parser.ts)"]
    Lex --> Check["Scoped Semantic Checker\n(checker.ts)"]
    Check -->|"Live Diagnostics\n+ Type Map"| Editor["@epik-js/codemirror\n(Diagnostics & Autocomplete)"]
    Check --> Gen["JS Code Generator\n(codegen.ts)"]
    Gen --> Worker["Persistent Web Worker\n($tick watchdog + 1MB stdout cap)"]
    Worker --> Stdlib["JetBrains kotlin@1.9.25\n+ kotlinx-coroutines-core@1.7.3\n+ java.util prelude"]
    Stdlib --> Out["Streaming stdout & ExecutionResult"]
```

---

## Key Architectural Decisions

### 1. Separating Analysis from Execution

The bundled worker (`epik-worker.js`) containing JetBrains' `kotlin@1.9.25` and `kotlinx-coroutines-core@1.7.3` runtime is `2,111.0 KB` uncompressed (`365.4 KB` gzipped). Keeping that bundle off the main UI thread avoids blocking page load and typing responsiveness.

`@epik-js/engine` exposes separate subpaths:
- `@epik-js/engine/analyzer` (`143.3 KB` raw / `34.3 KB` gzip): Lexer, parser, and semantic checker only. Used on the main thread by `@epik-js/codemirror` for inline diagnostics and member completion.
- `@epik-js/engine/runner` (`14.3 KB` raw / `4.4 KB` gzip): Main-thread Web Worker client and optional JetBrains API client.
- `@epik-js/engine/worker`: Compiler plus Kotlin stdlib/coroutines runtime, loaded inside a Web Worker.

### 2. Persistent Worker Pool and Two-Tier Watchdog

Creating a fresh Web Worker on every execution re-initializes the thread and re-evaluates `kotlin.js` and `kotlinx-coroutines-core.js`. `EpikRunner` keeps one warm worker isolate across interactive runs:
- **Request ID scoping:** Every run request and stdout chunk is tagged with a unique `requestId`, discarding stale messages after cancellation or recycling.
- **Cooperative loop ticks (`$tick()`):** Codegen injects bitmask-sampled `$tick()` checks (`(ticks++ & 1023) === 0`) into loop headers so tight infinite loops exit early.
- **Hard termination watchdog:** A parent-thread timer (`<= 2500ms`) calls `worker.terminate()` to abort native hangs (such as catastrophic regex backtracking) and creates a clean worker on the next run.
- **Periodic recycling:** Recycles the persistent worker after 100 runs (`maxRunsBeforeRecycle`) to bound heap growth.

### 3. On-Demand Cross-Origin Worker Loading

Browsers block `new Worker('https://other-origin/worker.js')` for cross-origin scripts. `@epik-js/embed` checks the worker origin on the first run:
- **Same-origin:** Creates `new Worker(url)` directly.
- **Cross-origin:** Fetches `epik-worker.js` with CORS once, caches an in-memory `Blob` URL, and starts `new Worker(blobUrl)`. All `<epik-kotlin>` embeds on a page share that single worker isolate.

---

## Trade-Offs vs. JetBrains' `kotlin-playground`

Epik does not replace `kotlinc` / K2. Each approach serves a different scope:

- **JetBrains `kotlin-playground` (server-side JVM):** Runs the full K2 compiler with complete Kotlin specification parity, JVM APIs, and compiler plugins, at the cost of HTTP round-trips, server infrastructure, rate limits, and no offline support.
- **Epik (client-side Web Worker):** Runs Kotlin stdlib, collections, algorithms, and core coroutines in the browser with zero server round-trips and offline support, at the cost of a bounded language subset and no JVM reflection or external JARs.
- **Opt-in remote fallback:** When a snippet needs JVM APIs outside Epik's client runtime, setting `fallback="jetbrains"` on `<epik-kotlin>` (or selecting **JetBrains API** in the Playground) delegates execution to `api.kotlinlang.org`.
