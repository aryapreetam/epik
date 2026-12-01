import React, { useEffect, useMemo, useRef } from 'react';
import { Compartment, EditorState } from '@codemirror/state';
import {
  EditorView,
  dropCursor,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from '@codemirror/view';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import {
  getIntelliJTheme,
  kotlinAutocomplete,
  kotlinIndent,
  kotlinLanguage,
  kotlinLintStyle,
  kotlinLinter,
  type IndentSize,
} from '@epik-js/codemirror';

export interface CodeEditorProps {
  value: string;
  onChange: (value: string) => void;
  onRun?: () => void;
  isDark?: boolean;
  readOnly?: boolean;
  autocompleteEnabled?: boolean;
  indentSize?: IndentSize;
  className?: string;
}

export const CodeEditor: React.FC<CodeEditorProps> = ({
  value,
  onChange,
  onRun,
  isDark = true,
  readOnly = false,
  autocompleteEnabled = true,
  indentSize = 2,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  const onRunRef = useRef(onRun);
  const initialValueRef = useRef(value);
  const initialSettingsRef = useRef({ isDark, readOnly, autocompleteEnabled, indentSize });
  const autocompleteCompartment = useMemo(() => new Compartment(), []);
  const themeCompartment = useMemo(() => new Compartment(), []);
  const readOnlyCompartment = useMemo(() => new Compartment(), []);
  const indentCompartment = useMemo(() => new Compartment(), []);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    onRunRef.current = onRun;
  }, [onRun]);

  useEffect(() => {
    if (!containerRef.current) return;
    const initial = initialSettingsRef.current;

    const runShortcut = keymap.of([
      {
        key: 'Mod-Enter',
        run: () => {
          if (onRunRef.current) {
            onRunRef.current();
            return true;
          }
          return false;
        },
      },
    ]);

    const state = EditorState.create({
      doc: initialValueRef.current,
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        dropCursor(),
        history(),
        kotlinLanguage(),
        kotlinLintStyle,
        kotlinLinter({ delay: 200 }),
        indentCompartment.of(kotlinIndent(initial.indentSize)),
        autocompleteCompartment.of(kotlinAutocomplete(initial.autocompleteEnabled && !initial.readOnly)),
        themeCompartment.of(getIntelliJTheme(initial.isDark)),
        readOnlyCompartment.of([
          EditorState.readOnly.of(initial.readOnly),
          EditorView.editable.of(!initial.readOnly),
        ]),
        runShortcut,
        keymap.of([...defaultKeymap, ...historyKeymap]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            onChangeRef.current(update.state.doc.toString());
          }
        }),
        EditorView.theme({
          '&': { height: '100%', width: '100%' },
          '.cm-scroller': {
            overflow: 'auto',
            fontFamily: '"JetBrains Mono", monospace',
          },
        }),
      ],
    });

    const view = new EditorView({ state, parent: containerRef.current });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, [autocompleteCompartment, themeCompartment, readOnlyCompartment, indentCompartment]);

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: indentCompartment.reconfigure(kotlinIndent(indentSize)),
    });
  }, [indentSize, indentCompartment]);

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: autocompleteCompartment.reconfigure(kotlinAutocomplete(autocompleteEnabled && !readOnly)),
    });
  }, [autocompleteEnabled, readOnly, autocompleteCompartment]);

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: themeCompartment.reconfigure(getIntelliJTheme(isDark)),
    });
  }, [isDark, themeCompartment]);

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: readOnlyCompartment.reconfigure([
        EditorState.readOnly.of(readOnly),
        EditorView.editable.of(!readOnly),
      ]),
    });
  }, [readOnly, readOnlyCompartment]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const currentDoc = view.state.doc.toString();
    if (value !== currentDoc) {
      view.dispatch({ changes: { from: 0, to: currentDoc.length, insert: value } });
    }
  }, [value]);

  return <div ref={containerRef} className={`epik-editor-host ${className}`} />;
};
