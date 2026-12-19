# Frequently Asked Questions

## Why does Epik use `kotlin@1.9.25` and `kotlinx-coroutines-core@1.7.3` instead of Maven Central's `kotlin-stdlib-js` (`2.x`)?

`kotlin@1.9.25` and `kotlinx-coroutines-core@1.7.3` are the final standalone JavaScript bundles JetBrains published to npm (`npm view kotlin dist-tags` and `npm view kotlinx-coroutines-core dist-tags` both report those versions as `latest`).

Artifacts such as `org.jetbrains.kotlin:kotlin-stdlib-js:2.x` and `org.jetbrains.kotlinx:kotlinx-coroutines-core-js` on Maven Central are **`.klib` archives**, not ready-to-run `.js` files. A `.klib` contains serialized Kotlin IR and metadata meant for Gradle and `kotlinc-js`, which compile your project together with the library and tree-shake unused symbols during a build.

Because Epik compiles arbitrary user snippets in the browser without Gradle or a server-side `kotlinc-js` process, it needs a complete, non-tree-shaken JS runtime exporting all stdlib and coroutines symbols. Upgrading past `1.9.25` / `1.7.3` requires maintaining a custom `.klib` → ESM exporter pipeline. That upgrade path is planned after core `1.9.25` language parity is complete.

---

## How much of Kotlin does Epik support, and what is intentionally out of scope?

Measured against two external baselines (full breakdown in the [Conformance Matrix](./reference/conformance.md)):

- **Tracked differential suite (`pnpm conformance:diff`):** `41/41` (`100%`) programs match local `kotlinc-jvm 2.1.20` stdout byte-for-byte.
- **Upstream `JetBrains/kotlin@v2.1.20` `codegen/box`:** Out of `9,503` total tests, `4,668` are excluded up front (`multi-file`, `jvm-only`, `reflection`, `coroutine-compiler-helpers`, `compiler-internals`, `multiplatform`, etc.). Across the `4,835` single-file in-scope tests, **`1,133` (`23.43%`) pass**, **`3,695` are cleanly declined** (`1,578` explicit `kind: 'unsupported'`, `2,117` compile-rejected), and **`7` are `bad`** (`0` crashes, `0` timeouts — IEEE-754 single-`number`/`Any`-erasure edges and JVM-only bytecode/cast flag tests).

Coverage is concentrated in idiomatic Kotlin used for learning, algorithms, and core libraries (`primitiveTypes` `71.7%`, `closures` `65.4%`, `controlStructures` `64.2%`, `classes` `46.6%`, `objects` `46.4%`, `functions` `45.5%`, `arrays` `44.6%`, `when` `42.7%`):

- **Supported locally:** Collections, lazy sequences, `PriorityQueue`/`TreeMap`/`TreeSet`, 64-bit `Long`, `kotlin.math.*`, regex/strings, line-buffered `stdin` (`readln`/`readlnOrNull`/`readLine`), core coroutines (`suspend`, `runBlocking`, `coroutineScope`, `launch`, `async`/`await`, `Job.cancel`/`join`, `delay`, `Mutex.withLock`, cold `Flow`), classes, `interface` (abstract and default bodies), `override`, `companion object`, `init {}`, secondary constructors, nested/`inner` classes, `object`/`data object`, `data class`, exhaustive `sealed`/`enum`/`Boolean` `when`, subtype LUB inference, `operator fun`, extensions, `vararg`/`*`, non-reified `inline`, `tailrec`, and control-flow smart casts.
- **Out of scope for local browser execution:** `java.io.*` files/sockets, `java.net.*`, `java.nio.*`, `java.time.*`, runtime reflection (`::class.java`), external Maven/Gradle libraries, and compiler plugins (Compose, Serialization).
- **Not yet implemented locally (emits structured `kind: 'unsupported'` diagnostics):** `value`/`inline` classes, `reified` type parameters, callable references (`::`), delegation (`by`), variance modifiers (`in`/`out`), annotations (`@`), `infix` functions, `lateinit`, `typealias`, `UInt`/`ULong`, `java.math.BigInteger`, `java.util.BitSet`, and multi-file packages.

See [Language Support & Limitations](./reference/language-support.md) for the exact JS runtime boundaries.

---

## Why aren't the `@epik-js/*` packages published to npm yet, and how can I use Epik today?

Browser embeds and the Playground already work today with zero installation via the hosted `<epik-kotlin>` CDN bundle (`epik-embed.iife.js` + `epik-worker.js`) — see the [Embed Widget Guide](./getting-started/embed.md).

The `@epik-js/engine`, `@epik-js/codemirror`, and `@epik-js/embed` workspace packages remain versioned `0.0.1` inside the monorepo while external TypeScript/bundler verification and automated `0.1.0` releases are finalized. Until `0.1.0` ships on npm, programmatic callers can clone the repository and build locally with `pnpm build:packages` (see the [Engine API Guide](./getting-started/engine.md) and [CodeMirror Extension Guide](./getting-started/codemirror.md)).

---

## Does Epik send my code or `stdin` to any server?

**No, by default.** Compilation, semantic diagnostics, autocomplete, and execution all happen locally in your browser with zero network calls.

Requests are sent to JetBrains' remote compiler API (`api.kotlinlang.org`) only if you explicitly opt in:

- **`fallback="jetbrains"`** on `<epik-kotlin>` (or **Epik Local + Fallback** in the Playground) forwards a run **only** when local compilation reports `kind: 'unsupported'` (such as JVM APIs or reflection). Regular syntax typos and type errors stay local.
- **`runner="api"`** (or **JetBrains API** in the Playground) sends every run directly to `api.kotlinlang.org`.

---

## What happens if I embed `<epik-kotlin>` on my docs site or blog?

- **Framework support:** Works in plain HTML, MkDocs Material, Docusaurus, VitePress, and Hugo using a single `<script defer>` tag and zero build plugins.
- **Page load impact:** Editor rendering, syntax highlighting, live diagnostics, and autocomplete load from `@epik-js/engine/analyzer` (`143.3 KB` raw / `34.3 KB` gzip) without pulling the Kotlin runtime onto the main thread. The execution worker (`epik-worker.js`, `2,111.0 KB` raw / `365.4 KB` gzip) downloads only when a reader clicks **Run**, and every `<epik-kotlin>` embed on a page shares that single worker.
- **Runaway code (`while (true) {}`):** Code runs off the main thread in an isolated Web Worker with a `2,500ms` timeout and `1 MB` stdout limit, so infinite loops and oversized prints stop cleanly without freezing the browser tab.
- **Offline & Content Security Policy (CSP):** Cached snippets run offline when `fallback="never"`. Code executes inside a DOM-less Web Worker; for hosts enforcing strict CSP directives or self-hosting `epik-worker.js`, see [Self-Hosting & Content Security Policy](./getting-started/embed.md#self-hosting-content-security-policy-csp).
