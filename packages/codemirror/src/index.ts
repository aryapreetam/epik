import type { Extension } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  completionKeymap,
  startCompletion,
} from '@codemirror/autocomplete';
import { StreamLanguage, bracketMatching, indentOnInput, indentUnit } from '@codemirror/language';
import { kotlin } from '@codemirror/legacy-modes/mode/clike';
import { kotlinCompletionSource } from './autocomplete/kotlin-completion-source.ts';
import { kotlinLinter, toEditorDiagnostic } from './linter.ts';
import {
  getIntelliJTheme,
  intellijDarkHighlightStyle,
  intellijDarkTheme,
  intellijLightHighlightStyle,
  intellijLightTheme,
} from './theme.ts';

export {
  getIntelliJTheme,
  intellijDarkHighlightStyle,
  intellijDarkTheme,
  intellijLightHighlightStyle,
  intellijLightTheme,
  kotlinCompletionSource,
  kotlinLinter,
  toEditorDiagnostic,
};
export { inspectTokenContext, inferTypeFromExpression, mapKotlinTypeToKnownType } from './autocomplete/token-inspector.ts';
export type { CompletionInspection, KnownType, VisibleSymbol } from './autocomplete/token-inspector.ts';
export { STDLIB_SCHEMA } from './autocomplete/stdlib-schema.ts';
export type { SchemaEntry } from './autocomplete/stdlib-schema.ts';

export function kotlinLanguage(): Extension {
  return [
    StreamLanguage.define(kotlin),
    bracketMatching(),
    closeBrackets(),
    indentOnInput(),
    indentUnit.of('  '),
    keymap.of(closeBracketsKeymap),
  ];
}

export function kotlinAutocomplete(enabled = true): Extension {
  if (!enabled) return [];
  return [
    autocompletion({
      override: [kotlinCompletionSource],
      activateOnTyping: true,
      icons: true,
      defaultKeymap: true,
      maxRenderedOptions: 50,
    }),
    keymap.of([
      { key: 'Ctrl-Space', run: startCompletion },
      ...completionKeymap,
    ]),
  ];
}

export const kotlinLintStyle: Extension = EditorView.theme({
  '.cm-lintRange-error': {
    backgroundImage: 'none',
    textDecoration: 'underline wavy #ef4444',
    textUnderlineOffset: '3px',
  },
  '.cm-lintRange-warning': {
    backgroundImage: 'none',
    textDecoration: 'underline wavy #f59e0b',
    textUnderlineOffset: '3px',
  },
});

export interface KotlinExtensionOptions {
  autocomplete?: boolean;
  lint?: boolean;
  lintDelay?: number;
  theme?: 'dark' | 'light' | 'none';
}

export function kotlinExtensions(options: KotlinExtensionOptions = {}): Extension[] {
  const {
    autocomplete = true,
    lint = true,
    lintDelay = 200,
    theme = 'dark',
  } = options;

  const extensions: Extension[] = [kotlinLanguage(), kotlinLintStyle];
  if (autocomplete) extensions.push(kotlinAutocomplete(true));
  if (lint) extensions.push(kotlinLinter({ delay: lintDelay }));
  if (theme === 'dark') extensions.push(getIntelliJTheme(true));
  else if (theme === 'light') extensions.push(getIntelliJTheme(false));
  return extensions;
}
