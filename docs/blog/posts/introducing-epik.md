---
date: 2026-12-07
slug: introducing-epik
description: >-
  Why I built Epik to practice Kotlin directly in the browser, with an offline
  playground, embeddable <epik-kotlin> snippets, and optional JetBrains API fallback.
categories:
  - Releases
---

# Epik: Client-Side Kotlin Execution in the Browser

I built Epik because I wanted a fast, offline-friendly way to practice Kotlin in the browser. Cloud sandboxes required a server round-trip for every edit, broke without internet, and offered limited local completions. Opening IntelliJ IDEA or waiting for a Gradle build — or configuring a local JVM notebook kernel — felt too heavy just to practice a 15-line snippet.

Epik gives you a full-screen Kotlin playground and an embeddable `<epik-kotlin>` widget that compile and run idiomatic Kotlin inside your browser tab, with an optional switch to JetBrains' remote compiler API when you need JVM libraries.

<!-- more -->

## Problems With Browser Kotlin Practice

When you only want to practice Kotlin syntax, collections, algorithms, or coroutines, existing workflows introduce friction:

1. **Remote sandboxes add latency:** Sending every snippet over HTTP means waiting on network round-trips, hitting rate limits, and losing execution entirely offline.
2. **Desktop IDEs start slow for small scripts:** Booting IntelliJ IDEA and syncing Gradle works well for multi-module apps, not quick daily Kotlin practice snippets.
3. **Plain web editors lack Kotlin feedback:** Many lightweight browser boxes skip type checking and standard library autocomplete until you hit Run and get a server error back.

Epik separates lightweight editor analysis from execution: parsing, type checking, and member completions (`list.`, `map.`, `pq.`) happen directly on the main UI thread as you type, while compilation and execution run inside a background Web Worker (`kotlin@1.9.25` + `kotlinx-coroutines-core@1.7.3`) so the page stays responsive.

---

## A Simple Example Running Locally

Edit the snippet below and press **Run** (`⌘+Enter` / `Ctrl+Enter`). Everything runs in your browser tab with no backend call. If you introduce a type mismatch (such as changing `15` to `"15"`) or type a dot after a variable (`practice.`), the editor shows diagnostics and completions immediately:

<div class="epik-embed">
<epik-kotlin label="PracticeBasics.kt" playground-url="../../../../../playground/">
<pre><code class="language-kotlin">data class Session(val topic: String, val minutes: Int)

fun main() {
  val practice = listOf(
    Session("Collections", 15),
    Session("Null Safety", 20),
    Session("Coroutines", 25)
  )
  val totalMinutes = practice.sumOf { it.minutes }
  val focused = practice.filter { it.minutes >= 20 }.map { it.topic }
  println("Focused topics : $focused")
  println("Total minutes  : $totalMinutes")
}</code></pre>
</epik-kotlin>
</div>

---

## Practicing Coroutines Without a JVM

Epik also bundles JetBrains' `kotlinx-coroutines-core@1.7.3` runtime in the worker, so `suspend` functions, `runBlocking`, `launch`, `async`/`await`, `delay`, `Mutex`, and `Flow` run offline too:

<div class="epik-embed">
<epik-kotlin label="CoroutinesQuickStart.kt" playground-url="../../../../../playground/">
<pre><code class="language-kotlin">import kotlinx.coroutines.*

suspend fun loadScore(id: Int): Int {
  delay(5L)
  return id * 10
}

fun main() = runBlocking {
  val first = async { loadScore(2) }
  val second = async { loadScore(5) }
  println("Combined score : ${first.await() + second.await()}")
}</code></pre>
</epik-kotlin>
</div>

---

## The Standalone Playground

For longer practice sessions, open the [Online Playground](../../../../../playground/). It ships with starter snippets (`Collections`, `Coroutines`, `Data & Sealed Classes`, `Algorithms`, `Lazy Sequences`), a live **Problems** drawer, light/dark themes, a `2`- vs `4`-space indentation switcher, and shareable `#code=` links encoded right in the URL.

From the **Execution Engine** selector in the Playground toolbar, you can pick how each run executes:

- **Epik Local (Browser):** Default offline mode inside the Web Worker.
- **Epik Local + JetBrains Fallback:** Runs locally first and forwards only unsupported JVM/language constructs to JetBrains' API.
- **JetBrains API (Remote):** Runs directly on `api.kotlinlang.org` when you want server-side `kotlinc`.

---

## Embedding Runnable Kotlin Anywhere (`<epik-kotlin>`)

You can turn static Kotlin code blocks on documentation pages, tutorials, or Markdown notes into live widgets with two tags:

```html
<script src="https://aryapreetam.github.io/epik/assets/epik/epik-embed.iife.js" defer></script>

<div>
<epik-kotlin label="Hello.kt" playground-url="https://aryapreetam.github.io/epik/playground/">
<pre><code class="language-kotlin">fun main() {
  println((1..5).filter { it % 2 == 1 })
}</code></pre>
</epik-kotlin>
</div>
```

### Optional JetBrains API Fallback

Epik targets Kotlin standard library collections, math, `PriorityQueue`/`TreeMap`/`TreeSet`, OOP (`interface`, `companion object`, `init`, nested/`inner` classes), extensions, `operator fun`, `vararg`, `tailrec`, `readln()` (`stdin`), exhaustive `sealed`/`enum` `when`, sequences, and core coroutines (`41/41` tracked examples match local `kotlinc 2.1.20` byte-for-byte, alongside `1,133` passing upstream `JetBrains/kotlin@v2.1.20` `codegen/box` tests). Desktop JVM APIs (`java.io.*`, `java.time.*`, reflection) and not-yet-implemented constructs (`value` classes, `by` delegation, `reified` generics, `::` references) fail compile checks with explicit unsupported messages instead of guessing.

Adding `fallback="jetbrains"` on `<epik-kotlin>` keeps regular runs offline and sends only those explicit unsupported snippets to JetBrains' remote API while keeping syntax typos and type errors local:

```html
<epik-kotlin label="JvmFallbackExample.kt" fallback="jetbrains">
<pre><code class="language-kotlin">fun main() {
  println(System.getProperty("java.version"))
}</code></pre>
</epik-kotlin>
```

---

## Where to Go Next

Try snippets directly in the [Online Playground](../../../../../playground/) or browse [Live Examples](../../examples.md). To embed Epik in your own docs, read the [Embed Guide](../../getting-started/embed.md), and check [Language Support & Limitations](../../reference/language-support.md) plus the [Conformance Matrix](../../reference/conformance.md) for current compiler coverage and boundaries.
