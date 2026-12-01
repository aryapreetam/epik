import { EditorState, type Extension } from '@codemirror/state';
import { indentUnit } from '@codemirror/language';

export type IndentSize = 2 | 4;

export function normalizeIndentSize(value: string | number | null | undefined): IndentSize {
  return String(value) === '4' ? 4 : 2;
}

export function kotlinIndent(spaces: IndentSize = 2): Extension {
  return [indentUnit.of(' '.repeat(spaces)), EditorState.tabSize.of(spaces)];
}

/**
 * Re-indents leading whitespace on each line from `fromSpaces` per level to `toSpaces` per level.
 * Preserves blank lines, non-multiple remainder spaces, and interior string content.
 */
export function reindentCode(source: string, fromSpaces: IndentSize, toSpaces: IndentSize): string {
  if (fromSpaces === toSpaces) return source;
  return source
    .split('\n')
    .map((line) => {
      if (line.trim().length === 0) return line;
      const expanded = line.replace(/^\t+/, (tabs) => ' '.repeat(tabs.length * fromSpaces));
      const match = /^( +)/.exec(expanded);
      if (!match) return expanded;
      const leading = match[1].length;
      const levels = Math.floor(leading / fromSpaces);
      const remainder = leading % fromSpaces;
      return ' '.repeat(levels * toSpaces + remainder) + expanded.slice(leading);
    })
    .join('\n');
}
