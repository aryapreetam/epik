<h1 align="center">
  <img src="docs/assets/logo.svg" width="44" height="44" alt="Epik Logo" align="absmiddle" />&nbsp;&nbsp;Epik
</h1>

<p align="center">
  In-browser Kotlin compiler, embeddable Web Component, and web playground with zero server round-trips.
</p>

<p align="center">
  <a href="https://github.com/aryapreetam/epik/actions/workflows/ci.yml">
    <img src="https://github.com/aryapreetam/epik/actions/workflows/ci.yml/badge.svg" alt="CI" />
  </a>
  <a href="./LICENSE">
    <img src="https://img.shields.io/badge/License-Apache--2.0-blue.svg" alt="License: Apache-2.0" />
  </a>
</p>

<p align="center">
  <a href="https://aryapreetam.github.io/epik/"><strong>Documentation &amp; Live Examples</strong></a>
  &nbsp;|&nbsp;
  <a href="https://aryapreetam.github.io/epik/playground/"><strong>Online Playground</strong></a>
  &nbsp;|&nbsp;
  <a href="https://aryapreetam.github.io/epik/getting-started/embed/"><strong>Embed Guide</strong></a>
  &nbsp;|&nbsp;
  <a href="https://aryapreetam.github.io/epik/getting-started/engine/"><strong>Engine API</strong></a>
  &nbsp;|&nbsp;
  <a href="https://aryapreetam.github.io/epik/reference/conformance/"><strong>Conformance Matrix</strong></a>
  &nbsp;|&nbsp;
  <a href="https://aryapreetam.github.io/epik/blog/"><strong>Blog</strong></a>
</p>

---

## What it does

Epik compiles Kotlin to JavaScript directly in the browser using a TypeScript compiler and links against JetBrains' official Apache-2.0 `kotlin@1.9.25` and `kotlinx-coroutines-core@1.7.3` distributions.

- Runs Kotlin inside a persistent browser Web Worker with zero server round-trips, a 2,500ms execution watchdog, and a 1 MB stdout cap.
- Supports Kotlin standard library collections, 64-bit `Long`, `readln()`/`readLine()` (`stdin`), `interface`/`override`, `companion object`/`init`, nested & `inner` classes, extensions, `operator fun`, `vararg`, `tailrec`, exhaustive `sealed`/`enum` `when`, `PriorityQueue`/`TreeMap`/`TreeSet`, and core coroutines (`runBlocking`, `async`, `Mutex`, `Flow`).
- Provides live semantic diagnostics and AST-backed CodeMirror 6 autocomplete without loading the Kotlin runtime on the main UI thread.
- Ships an `<epik-kotlin>` Web Component for MkDocs Material, Docusaurus, VitePress, Hugo, and plain HTML, with opt-in remote fallback to JetBrains' compiler API (`fallback="jetbrains"`).

Epik targets Kotlin/JVM-compatible behavior for stdlib, collections, algorithms, and core coroutines while executing on a JavaScript engine (`kotlin@1.9.25`). It is not a replacement for `kotlinc` / K2; JVM reflection, `java.io`/`java.net`, external JARs, and deeply recursive JVM workloads require `kotlinc` or the opt-in remote runner. See [Language Support](https://aryapreetam.github.io/epik/reference/language-support/) for exact JS runtime boundaries.

---

## Packages

| Package | Path | Description |
| :--- | :--- | :--- |
| `@epik-js/engine` | [`packages/engine`](./packages/engine) | Kotlin lexer, AST parser, scoped semantic checker, JS codegen, stdlib/coroutines bridge, Web Worker runner, and optional JetBrains API runner. Subpaths: `.`, `./analyzer`, `./runner`, `./worker`. |
| `@epik-js/codemirror` | [`packages/codemirror`](./packages/codemirror) | CodeMirror 6 Kotlin language extension with AST-backed stdlib autocomplete, KDoc popups, IntelliJ dark/light themes, and live semantic linter. |
| `@epik-js/embed` | [`packages/embed`](./packages/embed) | `<epik-kotlin>` custom element and `[data-epik]` upgrader (`epik-embed.iife.js` + on-demand `epik-worker.js`). |
| `@epik-js/playground` | [`apps/playground`](./apps/playground) | Standalone Kotlin Playground with `#code=` shareable URLs and an engine selector (`Epik Local` / `JetBrains API`). |

---

## Quick Start

### Embed in HTML or Markdown Docs

```html
<script src="https://aryapreetam.github.io/epik/assets/epik/epik-embed.iife.js" defer></script>

<div>
<epik-kotlin label="Hello.kt" playground-url="https://aryapreetam.github.io/epik/playground/">
<pre><code class="language-kotlin">fun main() {
  val nums = listOf(1, 2, 3, 4, 5)
  println(nums.filter { it % 2 != 0 }.map { it * 10 })
}</code></pre>
</epik-kotlin>
</div>
```

### Run Programmatically (Node or Web Worker)

```ts
import { executeKotlin, analyzeKotlin } from '@epik-js/engine';

const analysis = analyzeKotlin('val n: Int = "oops"');
console.log(analysis.diagnostics[0].message);
// Type mismatch: inferred type is String but Int was expected

const result = await executeKotlin(`
  fun main() {
    println((1..5).map { it * it })
  }
`);
console.log(result.output); // [1, 4, 9, 16, 25]
```

In browser UIs, import `@epik-js/engine/analyzer` and `@epik-js/engine/runner` so the Kotlin stdlib runtime stays inside the Web Worker. Install from npm via `npm install @epik-js/engine` (also available: `@epik-js/codemirror`, `@epik-js/embed`) or use the CDN `<script>` embed above. Packages are pre-1.0 (`0.0.x`), so minor breaking changes are possible before `1.0.0`.

---

## Local Development

Prerequisites: Node `>=20`, `pnpm@12`, and `mkdocs-material` (for building docs).

```bash
pnpm install
pnpm test              # Vitest: unit, contract, runner pool, 36 language/coroutine benchmarks, playground checks
pnpm lint              # Oxlint across packages, apps, scripts
pnpm typecheck         # TypeScript check across all workspace packages
pnpm dev:playground    # Start local Playground dev server
pnpm build:site        # Build packages, embed, playground, and merged MkDocs site/
pnpm test:e2e          # Playwright browser checks against merged site/
pnpm conformance:diff  # Differential parity vs. local kotlinc 2.1.20 JVM (41 tracked programs)
pnpm conformance:box   # Upstream JetBrains/kotlin@v2.1.20 codegen/box conformance suite
```

---

## License

Licensed under the [Apache License, Version 2.0](./LICENSE). See [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md) for third-party runtime attributions.
