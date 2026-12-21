# CodeMirror 6 Extension (`@epik-js/codemirror`)

`@epik-js/codemirror` packages Epik's Kotlin editor support as a framework-free CodeMirror 6 extension. Both `@epik-js/embed` and the Epik Playground use it.

## Installation

```bash
npm install @epik-js/codemirror @codemirror/autocomplete @codemirror/commands @codemirror/language @codemirror/legacy-modes @codemirror/lint @codemirror/state @codemirror/view @lezer/highlight
```

!!! note "Pre-1.0 release (`0.0.x`)"
    `@epik-js/codemirror` is published on npm as a pre-1.0 package; minor API adjustments may happen before `1.0.0`.

## Included Extensions

- `kotlinLanguage()` — Kotlin syntax highlighting, bracket matching, and auto-closing brackets.
- `kotlinIndent(2 | 4)` & `reindentCode()` — Configurable 2-space (default) or 4-space indentation and leading-whitespace re-indentation helper.
- `kotlinAutocomplete()` — Uses `@epik-js/engine/analyzer` (`analyzeKotlin` and `tokenize`) to infer receiver types (such as `numbers.` → `List`, `map.` → `Map`, `pq.` → `PriorityQueue`) and display stdlib KDoc popups with cursor tabstops.
- `kotlinLinter()` — Debounced inline error and warning underlines from `analyzeKotlin`.
- `getIntelliJTheme()` — Dark (Darcula) and light IntelliJ editor themes and completion tooltip styles.

## Basic Usage

```ts
import { EditorState } from '@codemirror/state';
import { EditorView, lineNumbers } from '@codemirror/view';
import { kotlinExtensions } from '@epik-js/codemirror';

const view = new EditorView({
  state: EditorState.create({
    doc: `fun main() {\n  val nums = listOf(1, 2, 3)\n  println(nums.map { it * 2 })\n}`,
    extensions: [
      lineNumbers(),
      ...kotlinExtensions({
        autocomplete: true,
        indentSize: 2, // 2 | 4
        lint: true,
        lintDelay: 200,
        theme: 'dark', // 'dark' | 'light' | 'none'
      }),
    ],
  }),
  parent: document.getElementById('editor')!,
});
```

## Dynamic Reconfiguration with Compartments

To toggle themes or autocomplete at runtime without recreating the editor:

```ts
import { Compartment } from '@codemirror/state';
import {
  getIntelliJTheme,
  kotlinAutocomplete,
  kotlinLanguage,
  kotlinLinter,
  kotlinLintStyle,
} from '@epik-js/codemirror';

const themeCompartment = new Compartment();
const acCompartment = new Compartment();

const extensions = [
  kotlinLanguage(),
  kotlinLintStyle,
  kotlinLinter({ delay: 200 }),
  themeCompartment.of(getIntelliJTheme(true)),
  acCompartment.of(kotlinAutocomplete(true)),
];
```

!!! note "Main-thread bundle size"
    `@epik-js/codemirror` imports only `@epik-js/engine/analyzer` and does not pull `kotlin@1.9.25` or `kotlinx-coroutines-core@1.7.3` into the main UI bundle.
