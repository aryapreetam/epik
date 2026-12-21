<h1 align="center" style="border-bottom: none; margin-top: 0;">
  <img src="assets/logo.svg" width="44" height="44" alt="Epik Logo" align="absmiddle"/>
  <span style="vertical-align: middle; margin-left: 8px;">Epik</span>
</h1>

<p align="center">
  In-browser Kotlin compiler, embeddable Web Component, and web playground with zero server round-trips.
</p>

<p align="center">
  <a href="https://github.com/aryapreetam/epik/actions/workflows/ci.yml">
    <img src="https://github.com/aryapreetam/epik/actions/workflows/ci.yml/badge.svg" alt="CI Status">
  </a>
  <a href="https://github.com/aryapreetam/epik/blob/main/LICENSE">
    <img src="https://img.shields.io/badge/License-Apache--2.0-blue.svg" alt="Apache-2.0 License">
  </a>
</p>

<p align="center" markdown="1">
[**Playground**](./playground/) | [**Embed Guide**](getting-started/embed.md) | [**Engine API**](getting-started/engine.md) | [**Examples**](examples.md) | [**Conformance**](reference/conformance.md) | [**Blog**](blog/index.md)
</p>

---

## Try It in the Browser

Edit the snippet below and press **Run** (`⌘+Enter` / `Ctrl+Enter`). Compilation and execution run locally in a browser Web Worker using Epik's TypeScript compiler and JetBrains' Apache-2.0 `kotlin@1.9.25` and `kotlinx-coroutines-core@1.7.3` distributions, with zero server round-trips.

<div class="epik-embed">
<epik-kotlin label="HelloEpik.kt" playground-url="./playground/">
<pre><code class="language-kotlin">fun main() {
  val numbers = listOf(3, 1, 4, 1, 5, 9, 2, 6)
  val evens = numbers.filter { it % 2 == 0 }.sorted()
  println("Numbers : $numbers")
  println("Evens   : $evens")
  println("Sum     : ${numbers.sum()}")
}</code></pre>
</epik-kotlin>
</div>

---

## Local Execution vs. Remote Sandboxes

Standard Kotlin browser embeds send every run over HTTP to a remote JVM container, which adds network latency, requires backend infrastructure, enforces rate limits, and fails offline.

Epik runs Kotlin on the client inside a Web Worker, trading full JVM toolchain coverage for zero server round-trips and offline operation:

| Dimension | Remote JVM Playground | Epik (`@epik-js/*`) |
| :--- | :--- | :--- |
| **Execution location** | Remote JVM container over HTTP | Local browser Web Worker (zero server round-trips) |
| **Backend infrastructure** | Containerized JVM cluster | None (static assets only) |
| **Offline support** | None | Works offline once assets are cached |
| **Diagnostics & autocomplete** | Server-polled or static | Local AST checker and CodeMirror 6 completion |
| **JVM / reflection APIs** | Native | Opt-in JetBrains API fallback (`fallback="jetbrains"`) |

---

## Packages

| Package | Role | Runtime Dependencies |
| :--- | :--- | :--- |
| `@epik-js/engine` | Kotlin lexer, AST parser, scoped semantic checker, JS codegen, stdlib/coroutines bridge, Web Worker runner, and optional JetBrains API runner. | `kotlin@1.9.25`, `kotlinx-coroutines-core@1.7.3` (no UI deps) |
| `@epik-js/codemirror` | CodeMirror 6 Kotlin language extension with AST-backed member autocomplete, stdlib KDocs, IntelliJ dark/light themes, and live semantic diagnostics. | `@epik-js/engine/analyzer`, CodeMirror 6 (no React) |
| `@epik-js/embed` | Framework-agnostic `<epik-kotlin>` Web Component and `[data-epik]` upgrader with on-demand Web Worker loading. | Self-contained browser bundle |

---

## Quick Start

=== "Embed in HTML / Docs"

    Load `epik-embed.iife.js` once and place `<epik-kotlin>` in HTML or Markdown:

    ```html
    <script src="https://aryapreetam.github.io/epik/assets/epik/epik-embed.iife.js" defer></script>

    <div>
    <epik-kotlin label="Collections.kt">
    <pre><code class="language-kotlin">fun main() {
      println(listOf(1, 2, 3).map { it * 10 })
    }</code></pre>
    </epik-kotlin>
    </div>
    ```

    Works in MkDocs Material, Docusaurus, VitePress, Hugo, and plain HTML. See the [Embed Widget Guide](getting-started/embed.md).

=== "Programmatic Engine API (JS / TS)"

    Install `@epik-js/engine` (`npm install @epik-js/engine`) and run Kotlin directly in Node or a Web Worker:

    ```ts
    import { executeKotlin, analyzeKotlin } from '@epik-js/engine';

    const analysis = analyzeKotlin('val x: Int = "oops"');
    console.log(analysis.diagnostics);
    // [{ line: 1, col: 14, endLine: 1, endCol: 20, message: 'Type mismatch: inferred type is String but Int was expected', severity: 'error' }]

    const result = await executeKotlin(`
      fun main() {
        println((1..5).map { it * it })
      }
    `);
    console.log(result.output);      // "[1, 4, 9, 16, 25]\n"
    console.log(result.totalTimeMs);
    ```

    See the [Engine API Guide](getting-started/engine.md).

=== "Browser Worker Runner"

    Keep the Kotlin runtime off the main UI thread by importing the `/runner` subpath (with Vite, pass `@epik-js/engine/worker?worker`):

    ```ts
    import { EpikRunner } from '@epik-js/engine/runner';
    import EpikWorker from '@epik-js/engine/worker?worker';

    const runner = new EpikRunner({
      createWorker: () => new EpikWorker(),
    });
    const res = await runner.run('fun main() { println("Running locally") }', {
      onStdout: (chunk) => console.log(chunk),
    });
    ```

    Without Vite, pass a custom `createWorker` pointing at your bundled worker script (or omit it only when serving `dist/` unbundled via `import.meta.url`). See the [Engine API Guide](getting-started/engine.md).

=== "ES Module (CDN Bundle)"

    Import the self-contained ES module directly in modern browsers without a bundler:

    ```html
    <script type="module">
      import {
        configureEpikEmbed,
        mountEpikEmbeds,
      } from 'https://aryapreetam.github.io/epik/assets/epik/epik-embed.js';

      configureEpikEmbed({
        workerUrl: 'https://aryapreetam.github.io/epik/assets/epik/epik-worker.js',
      });
      mountEpikEmbeds(document);
    </script>
    ```

---

## Further Reading

- [Live Examples](examples.md) — Coroutines, Flow, sealed classes, `PriorityQueue`, `TreeMap`, and lazy sequences.
- [Online Playground](./playground/) — Full-screen Kotlin editor with `#code=` shareable URLs and an `Epik Local` / `JetBrains API` engine switcher.
- [Architecture & Trade-Offs](reference/architecture.md) — Compilation pipeline, bundle split, and limitations vs. `kotlinc`.
- [Language Support](reference/language-support.md) — Supported Kotlin features and known gaps.
- [Conformance Matrix](reference/conformance.md) — Auto-generated `kotlinc 2.1.20` differential parity and upstream `codegen/box` breakdown.
- [FAQ](faq.md) — Kotlin `1.9.25` vs. `.klib`, support scope, npm installation, privacy, and `<epik-kotlin>` embedding behavior.
- [Introducing Epik (Blog)](blog/posts/introducing-epik.md) — Why I built Epik for Kotlin practice, interactive examples, the Playground, and `<epik-kotlin>` embeds.
