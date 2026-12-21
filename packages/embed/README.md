# `@epik-js/embed`

Self-contained `<epik-kotlin>` Web Component and `[data-epik]` upgrader for embedding interactive Kotlin snippets with live diagnostics, autocomplete, and on-demand Web Worker execution.

All editor, analyzer, and worker dependencies are pre-bundled into `dist/`.

## Script Tag Usage

```html
<script src="https://aryapreetam.github.io/epik/assets/epik/epik-embed.iife.js" defer></script>

<div>
<epik-kotlin label="Hello.kt">
<pre><code class="language-kotlin">fun main() {
  println(listOf(1, 2, 3).map { it * 10 })
}</code></pre>
</epik-kotlin>
</div>
```

## Bundler Usage

```bash
npm install @epik-js/embed
```

With Vite, import the companion worker using `?url`:

```ts
import '@epik-js/embed';
import { configureEpikEmbed } from '@epik-js/embed';
import workerUrl from '@epik-js/embed/worker?url';

configureEpikEmbed({ workerUrl });
```

For other bundlers or static self-hosting, copy `node_modules/@epik-js/embed/dist/epik-worker.js` into your public assets directory and pass its URL:

```ts
import '@epik-js/embed';
import { configureEpikEmbed } from '@epik-js/embed';

configureEpikEmbed({ workerUrl: '/assets/epik-worker.js' });
```

## License

Apache-2.0.
