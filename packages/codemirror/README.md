# `@epik-js/codemirror`

CodeMirror 6 Kotlin language extension with AST-backed member autocomplete, stdlib KDoc popups, IntelliJ dark/light themes, indentation helpers, and live semantic diagnostics powered by `@epik-js/engine/analyzer`.

Requires CodeMirror 6 (`@codemirror/*`) as peer dependencies so your application keeps a single `@codemirror/state` instance.

## Quick Start

```ts
import { EditorState } from '@codemirror/state';
import { EditorView, lineNumbers } from '@codemirror/view';
import { kotlinExtensions } from '@epik-js/codemirror';

new EditorView({
  state: EditorState.create({
    doc: `fun main() {\n  println(listOf(1, 2, 3).sum())\n}`,
    extensions: [
      lineNumbers(),
      ...kotlinExtensions({
        autocomplete: true,
        indentSize: 2,
        lint: true,
        theme: 'dark',
      }),
    ],
  }),
  parent: document.getElementById('editor')!,
});
```

## License

Apache-2.0.
