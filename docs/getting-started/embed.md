# Embed Widget (`@epik-js/embed`)

`@epik-js/embed` provides a framework-agnostic `<epik-kotlin>` Web Component for running Kotlin snippets directly in the browser with zero server round-trips.

## Live Demo

Edit the snippet below and press **Run**. Semantic diagnostics and stdlib autocomplete (`cart.`) run on the main thread from `@epik-js/engine/analyzer`; the Kotlin runtime worker loads on demand when you run code.

<div class="epik-embed">
<epik-kotlin label="EmbedDemo.kt" playground-url="../../playground/">
<pre><code class="language-kotlin">data class Item(val name: String, val price: Int)

fun main() {
  val cart = listOf(
    Item("Keyboard", 120),
    Item("Mouse", 60),
    Item("Monitor", 340)
  )
  val expensive = cart.filter { it.price >= 100 }.map { it.name }
  println("Premium items : $expensive")
  println("Cart total    : $${cart.sumOf { it.price }}")
}</code></pre>
</epik-kotlin>
</div>

---

## Installation & Usage

### Script Tag (Static Sites, Blogs, Docs)

Include the script tag once per page. Its companion `epik-worker.js` is resolved relative to the script URL and fetched on demand through a cached `Blob` URL when loaded cross-origin:

```html
<script src="https://aryapreetam.github.io/epik/assets/epik/epik-embed.iife.js" defer></script>
```

Embed runnable Kotlin using `<epik-kotlin>` or `<code data-epik>`:

=== "Custom Element (`<epik-kotlin>`)"

    ```html
    <div>
    <epik-kotlin label="Main.kt" theme="auto" indent="2" playground-url="https://aryapreetam.github.io/epik/playground/">
    <pre><code class="language-kotlin">fun main() {
      println("Hello from Epik!")
    }</code></pre>
    </epik-kotlin>
    </div>
    ```

    !!! tip "HTML Escaping for Generics"
        Inside raw HTML `<pre><code>` blocks, escape `<` and `>` in Kotlin generic type arguments (`List&lt;Int&gt;`, `PriorityQueue&lt;Int&gt;`) so the browser HTML parser does not interpret them as HTML tags.

=== "Attribute Upgrade (`data-epik`)"

    ```html
    <pre><code class="language-kotlin" data-epik data-label="QuickStart.kt" data-indent="2">
    fun main() {
      println((1..5).sum())
    }
    </code></pre>
    ```

=== "ESM / Bundler Import"

    ```bash
    npm install @epik-js/embed
    ```

    ```ts
    import '@epik-js/embed';
    import { configureEpikEmbed } from '@epik-js/embed';
    // With Vite, bundle the companion worker cleanly via ?url:
    import workerUrl from '@epik-js/embed/worker?url';

    configureEpikEmbed({ workerUrl });
    ```

    For non-Vite bundlers or static self-hosting, copy `node_modules/@epik-js/embed/dist/epik-worker.js` to your public assets directory and pass `workerUrl: '/assets/epik-worker.js'`.

---

## Documentation Platform Integrations

=== "MkDocs Material"

    1. Add `epik-embed.iife.js` to `mkdocs.yml`:
       ```yaml
       extra_javascript:
         - https://aryapreetam.github.io/epik/assets/epik/epik-embed.iife.js
       ```
    2. Wrap `<epik-kotlin>` inside a block-level `<div>` in Markdown (Python-Markdown treats unknown custom element tags as inline unless wrapped in a `<div>` or `<pre data-epik>`):
       ```html
       <div>
       <epik-kotlin label="Main.kt">
       <pre><code class="language-kotlin">fun main() {
         println("Hello MkDocs!")
       }</code></pre>
       </epik-kotlin>
       </div>
       ```
    3. `@epik-js/embed` subscribes to Material's `document$` stream for `navigation.instant` and tracks Material's light/dark toggle (`body[data-md-color-scheme="slate"]`) when `theme="auto"`.

=== "Docusaurus / VitePress"

    Load the script in `docusaurus.config.ts` (`scripts: [{ src: '...', defer: true }]`) or `.vitepress/config.ts` (`head: [['script', { src: '...', defer: '' }]]`), then place `<epik-kotlin>` in MDX/Markdown pages.

    With `theme="auto"`, the component tracks `html[data-theme="dark"]`, `html.dark`, and `prefers-color-scheme`.

=== "Hugo / Plain HTML"

    Add the `<script defer>` tag to your base layout `<head>` and place `<epik-kotlin>` in content templates or shortcodes.

---

## Attributes Reference

| Attribute | Values | Default | Description |
| :--- | :--- | :--- | :--- |
| `label` | `string` | `Main.kt` | Header filename/label shown in the toolbar. |
| `theme` | `auto` \| `dark` \| `light` | `auto` | Tracks MkDocs Material / `data-theme` / `prefers-color-scheme`, or forces a specific IntelliJ theme. |
| `indent` | `2` \| `4` | `2` | Spaces per indent level for Tab/Enter and buffer re-indentation when updated dynamically. |
| `fallback` | `never` \| `jetbrains` | `never` | Opt-in remote fallback to JetBrains' Kotlin API only when local compilation reports `kind: 'unsupported'` diagnostics (for example, unsupported JVM reflection — syntax and type errors stay local). |
| `runner` | `epik` \| `api` | `epik` | Execution backend (`epik` local Web Worker or `api` JetBrains remote compiler). |
| `autorun` | boolean attribute | `false` | Runs the snippet once when connected. |
| `readonly` | boolean attribute | `false` | Disables editing while keeping the **Run** button active. |
| `playground-url` | URL string | *(hidden)* | Adds an **Open in Playground ↗** link with the current code encoded into `#code=...`. |
| `worker-src` | URL string | auto-resolved | Explicit URL for `epik-worker.js` when self-hosted separately. |
| `stdin` | `string` | `""` | Pre-fills standard input (`readln()`, `readlnOrNull()`, `readLine()`); reveals the input box when non-empty. |
| `show-stdin` | boolean attribute | `false` | Always renders the editable **Input (stdin)** box above the output panel (also supported via `data-stdin` / `data-show-stdin`). |

---

## Events & JavaScript API

Every `<epik-kotlin>` element exposes programmatic methods and dispatches a composed `epik-result` event:

```ts
const el = document.querySelector('epik-kotlin');
el.addEventListener('epik-result', (event) => {
  console.log(event.detail.output, event.detail.totalTimeMs);
});

el.code = 'fun main() { println(42) }';
const result = await el.run();
el.reset();
el.destroy(); // Tears down the internal CodeMirror view (also called automatically on DOM disconnect)
```

---

## Styling & Theming

Customize embeds across the Shadow DOM boundary with CSS custom properties, `::part()`, and `:state()` selectors:

```css
epik-kotlin {
  --epik-radius: 12px;
  --epik-accent: #6366f1;
  --epik-run-bg: #16a34a;
  --epik-max-height: 360px;
}

epik-kotlin::part(run-button) {
  letter-spacing: 0.02em;
}

epik-kotlin:state(error)::part(container) {
  border-color: #ef4444;
}
```

- **Parts:** `container`, `toolbar`, `editor`, `stdin`, `output`, `run-button`
- **Custom States (`ElementInternals`):** `:state(running)`, `:state(success)`, `:state(error)`

---

## Self-Hosting & Content Security Policy (CSP)

1. **Self-hosting:** Copy both `epik-embed.iife.js` and `epik-worker.js` into the same static directory (for example `/assets/epik/`). The embed resolves `./epik-worker.js` relative to the script URL automatically, or pass `worker-src="/assets/epik/epik-worker.js"` (or `configureEpikEmbed({ workerUrl })`). Hosting both files on your own origin avoids cross-origin `Blob` worker loading.
2. **CSP directives for local execution:** Compiled Kotlin executes inside a DOM-less Web Worker via `new Function(...)`, which currently requires `script-src 'unsafe-eval'` on the host page CSP. When loading `epik-embed.iife.js` cross-origin from CDN without self-hosting `epik-worker.js`, also allow `worker-src blob:` and `connect-src` for the CDN origin.
3. **Strict `'unsafe-eval'`-blocked sites:** If your host policy disallows `'unsafe-eval'`, set `runner="api"` to route execution to JetBrains' remote compiler API (`connect-src https://api.kotlinlang.org`). Removing the `'unsafe-eval'` requirement via a non-`eval` worker execution mode is planned on the roadmap.
