import type { Extension, Text } from '@codemirror/state';
import { linter, type Diagnostic } from '@codemirror/lint';
import { analyzeKotlin, type CompilerDiagnostic } from '@epik-js/engine/analyzer';

export function toEditorDiagnostic(doc: Text, diagnostic: CompilerDiagnostic): Diagnostic {
  const clamp = (value: number, max: number) =>
    Math.max(1, Math.min(max, Number.isNaN(value) ? 1 : Math.trunc(value)));
  const position = (line: number, col: number) => {
    const sourceLine = doc.line(clamp(line, doc.lines));
    return sourceLine.from + clamp(col, sourceLine.length + 1) - 1;
  };
  let from = position(diagnostic.line, diagnostic.col);
  let to = Math.max(from, position(diagnostic.endLine, diagnostic.endCol));
  if (from === to) {
    const line = doc.lineAt(from);
    if (from < line.to) to++;
    else if (from > line.from) from--;
  }
  return {
    from,
    to,
    message: diagnostic.message,
    severity: diagnostic.severity,
    source: diagnostic.kind === 'unsupported' ? 'Epik Local' : 'Kotlin',
  };
}

export function kotlinLinter(options: { delay?: number } = {}): Extension {
  return linter(
    (view) =>
      analyzeKotlin(view.state.doc.toString()).diagnostics.map((diagnostic) =>
        toEditorDiagnostic(view.state.doc, diagnostic)
      ),
    { delay: options.delay ?? 200 }
  );
}
