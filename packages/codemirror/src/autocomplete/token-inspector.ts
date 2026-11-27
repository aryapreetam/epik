import { analyzeKotlin, tokenize, type Node } from '@epik-js/engine/analyzer';

export type KnownType =
  | 'List' | 'String' | 'Map' | 'Set' | 'Int' | 'Long' | 'Double' | 'Char'
  | 'Boolean' | 'PriorityQueue' | 'ArrayDeque' | 'TreeMap' | 'TreeSet'
  | 'StringBuilder' | 'IntArray' | 'Array' | 'Any';

type Analysis = ReturnType<typeof analyzeKotlin>;
export type VisibleSymbol = Analysis['symbols'][number];

export interface CompletionInspection {
  contextType: 'member' | 'topLevel';
  receiverExpr?: string;
  receiverType?: KnownType;
  query: string;
  from: number;
  symbols: VisibleSymbol[];
}

const knownTypes: Record<string, KnownType> = {
  List: 'List', MutableList: 'List', ArrayList: 'List', Iterable: 'List',
  Collection: 'List', MutableCollection: 'List', Sequence: 'List',
  String: 'String', CharSequence: 'String', StringBuilder: 'StringBuilder',
  Map: 'Map', MutableMap: 'Map', HashMap: 'Map', LinkedHashMap: 'Map', TreeMap: 'TreeMap',
  Set: 'Set', MutableSet: 'Set', HashSet: 'Set', LinkedHashSet: 'Set', TreeSet: 'TreeSet',
  PriorityQueue: 'PriorityQueue', ArrayDeque: 'ArrayDeque',
  Array: 'Array', IntArray: 'IntArray', LongArray: 'Array', DoubleArray: 'Array',
  FloatArray: 'Array', CharArray: 'Array', BooleanArray: 'Array', ByteArray: 'Array', ShortArray: 'Array',
  Int: 'Int', Short: 'Int', Byte: 'Int', Long: 'Long', Double: 'Double', Float: 'Double',
  Char: 'Char', Boolean: 'Boolean',
};

export function mapKotlinTypeToKnownType(rawType: string): KnownType {
  const base = rawType.trim().split(/[<?!]/, 1)[0].trim().split('.').pop() ?? '';
  return Object.hasOwn(knownTypes, base) ? knownTypes[base] : 'Any';
}

const placeholder = '__epik_completion__';
let cachedSource: string | undefined;
let cachedAnalysis: Analysis | undefined;

function analyze(source: string): Analysis | undefined {
  if (source === cachedSource) return cachedAnalysis;
  cachedSource = source;
  try {
    cachedAnalysis = analyzeKotlin(source);
  } catch {
    cachedAnalysis = undefined;
  }
  return cachedAnalysis;
}

function closeDelimiters(source: string): string {
  const stack: string[] = [];
  const pairs: Record<string, string> = { '(': ')', '[': ']', '{': '}' };
  for (const token of tokenize(source)) {
    if (token.kind !== 'symbol') continue;
    if (Object.hasOwn(pairs, token.text)) stack.push(pairs[token.text]);
    else if (token.text === stack.at(-1)) stack.pop();
  }
  // A newline keeps synthetic closing braces out of a trailing line comment.
  return source + '\n' + stack.reverse().join('');
}

function walkNodes(value: unknown, visit: (node: Node) => void): void {
  if (!value || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    for (const item of value) walkNodes(item, visit);
    return;
  }
  const record = value as Record<string, unknown>;
  if (typeof record.kind === 'string' && typeof record.start === 'number' && typeof record.end === 'number') {
    visit(value as Node);
  }
  for (const child of Object.values(record)) {
    if (child && typeof child === 'object') walkNodes(child, visit);
  }
}

function completionNode(analysis: Analysis, from: number): Node | undefined {
  let found: Node | undefined;
  walkNodes(analysis.program.body, node => {
    if ((node.kind === 'member' || node.kind === 'identifier') &&
        node.name === placeholder && node.end === from + placeholder.length) found = node;
  });
  return found;
}

function analysisAtCursor(doc: string, from: number, cursor: number): Analysis | undefined {
  const suffixLength = /^[A-Za-z0-9_]*/.exec(doc.slice(cursor))![0].length;
  const prefix = doc.slice(0, from) + placeholder;
  const inputs = [prefix + doc.slice(cursor + suffixLength), prefix];
  let fallback: Analysis | undefined;
  for (const input of inputs) {
    try {
      const result = analyze(closeDelimiters(input));
      if (!result) continue;
      if (completionNode(result, from)) return result;
      fallback ??= result;
    } catch {
      // An unfinished literal after the cursor must not discard the enclosing scope.
    }
  }
  return fallback;
}

function visibleSymbols(analysis: Analysis | undefined, pos: number): VisibleSymbol[] {
  if (!analysis) return [];
  const candidates = analysis.symbols.filter(symbol =>
    symbol.name !== placeholder && symbol.scopeStart <= pos && pos < symbol.scopeEnd &&
    (symbol.start <= pos || symbol.kind === 'function' || symbol.kind === 'class')
  ).sort((a, b) => b.scopeStart - a.scopeStart || a.scopeEnd - b.scopeEnd || b.start - a.start);
  const seen = new Set<string>();
  return candidates.filter(symbol => {
    if (seen.has(symbol.name)) return false;
    seen.add(symbol.name);
    return true;
  });
}

function constructorFallback(receiver: Node, analysis: Analysis, symbols: VisibleSymbol[]): KnownType {
  // The checker may not yet model platform collection constructors; never override a resolved type.
  if (receiver.kind === 'call') {
    const callee = receiver.callee;
    if (callee.kind === 'identifier' &&
        ['PriorityQueue', 'TreeSet'].includes(callee.name) &&
        !symbols.some(symbol => symbol.name === callee.name)) {
      return mapKotlinTypeToKnownType(callee.name);
    }
  }
  if (receiver.kind !== 'identifier') return 'Any';
  const symbol = symbols.find(symbol => symbol.name === receiver.name);
  if (!symbol) return 'Any';
  let result: KnownType = 'Any';
  walkNodes(analysis.program.body, node => {
    if (node.kind === 'variable' && node.init?.kind === 'call' && node.names.includes(symbol.name) &&
        node.start <= symbol.start && symbol.end <= node.end) {
      result = constructorFallback(node.init, analysis, symbols);
    }
  });
  return result;
}

export function inspectTokenContext(docText: string, cursorPos: number): CompletionInspection | null {
  const cursor = Math.max(0, Math.min(docText.length, cursorPos));
  const before = docText.slice(0, cursor);
  let tokens;
  try {
    tokens = tokenize(before).filter(token => token.kind !== 'eof' && token.kind !== 'newline');
  } catch {
    return null;
  }
  const last = tokens.at(-1);
  if (before.slice(last?.end ?? 0).includes('//')) return null;
  if (last && last.end === cursor && (last.kind === 'string' || last.kind === 'char' || last.kind === 'number')) return null;

  const word = last?.kind === 'id' && last.end === cursor ? last : undefined;
  const query = word ? before.slice(word.start) : '';
  const from = word?.start ?? cursor;
  const dot = word ? tokens.at(-2) : last;
  const isMember = dot?.text === '.' || dot?.text === '?.';
  const analysis = analysisAtCursor(docText, from, cursor);
  const symbols = visibleSymbols(analysis, from);

  if (isMember) {
    const node = analysis && completionNode(analysis, from);
    const receiver = node?.kind === 'member' ? node.object : undefined;
    const type = receiver && analysis?.expressionTypes.get(receiver);
    const scopedType = receiver?.kind === 'identifier'
      ? symbols.find(symbol => symbol.name === receiver.name)?.type
      : undefined;
    const resolvedType = type && type !== 'Unknown' ? type : scopedType;
    const receiverType = (!resolvedType || resolvedType === 'Unknown') && receiver && analysis
      ? constructorFallback(receiver, analysis, symbols)
      : mapKotlinTypeToKnownType(resolvedType ?? 'Any');
    return {
      contextType: 'member',
      receiverExpr: receiver ? docText.slice(receiver.start, receiver.end) : undefined,
      receiverType,
      query,
      from,
      symbols,
    };
  }

  return { contextType: 'topLevel', query, from, symbols };
}

export function inferTypeFromExpression(expr: string, fullDoc: string, cursorPos = fullDoc.length): KnownType {
  const trimmed = expr.trim();
  if (!trimmed) return 'Any';
  const before = fullDoc.slice(0, cursorPos);
  const occurrence = before.lastIndexOf(trimmed);
  const prefix = occurrence >= 0 ? before.slice(0, occurrence + trimmed.length) : `${before}\n${trimmed}`;
  const inspection = inspectTokenContext(prefix + '.', prefix.length + 1);
  return inspection?.receiverType ?? 'Any';
}
