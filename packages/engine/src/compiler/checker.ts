import { diagnostic, type CompilerDiagnostic, type Node, type Parameter, type Program, type Span } from './ast.ts';
import { parseKotlin } from './parser.ts';

export interface SymbolInfo {
  name: string;
  type: string;
  isVal: boolean;
  start: number;
  end: number;
  scopeStart: number;
  scopeEnd: number;
  kind: 'variable' | 'parameter' | 'function' | 'class';
}

export interface AnalysisResult {
  diagnostics: CompilerDiagnostic[];
  symbols: SymbolInfo[];
  expressionTypes: Map<Node, string>;
  program: Program;
  implicitMembers: Set<Node>;
  callParamNames: Map<Node, string[]>;
  whenBranchSubjectTypes?: Map<object, string>;
}

const ownGet = <T>(record: Record<string, T>, key: string): T | undefined =>
  Object.prototype.hasOwnProperty.call(record, key) ? record[key] : undefined;

type FunctionNode = Extract<Node, { kind: 'function' }>;
type ClassNode = Extract<Node, { kind: 'class' }>;
interface Binding {
  info: SymbolInfo;
  declaration?: Node;
  scope: Scope;
  signature?: Signature;
  members?: Scope;
  state?: 'checking' | 'done';
}
interface Scope extends Span {
  parent?: Scope;
  bindings: Map<string, Binding>;
  refinements: Map<string, string>;
  receiver?: string;
}
interface Signature {
  params: string[];
  result: string;
  names?: string[];
  optional?: number[];
  variadic?: boolean;
  generics?: string[];
}
interface Context {
  returnType?: string;
  lambdaReturnType?: string;
  lambdaLabel?: string;
  lambdaReturns?: string[];
  inExpression?: boolean;
  inLambda?: boolean;
}
const UNKNOWN = 'Unknown';
const nonNull = (type: string) => type.endsWith('?') ? type.slice(0, -1) : type;
const nullable = (type: string) => type === UNKNOWN || type.endsWith('?') ? type : `${type}?`;
const clean = (type: string) => type.replace(/\s+/g, '').replace(/\b(?:kotlin\.collections\.|kotlin\.)/g, '');

// Split type arguments without splitting nested generics or function parameters.
function splitTypes(text: string): string[] {
  if (!text) return [];
  const parts: string[] = [];
  let depth = 0, from = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '<' || text[i] === '(') depth++;
    if (text[i] === ')' || (text[i] === '>' && text[i - 1] !== '-')) depth--;
    if (text[i] === ',' && depth === 0) { parts.push(text.slice(from, i)); from = i + 1; }
  }
  parts.push(text.slice(from));
  return parts;
}
function functionParts(type: string): { params: string[]; result: string } | undefined {
  if (!type.startsWith('(')) return undefined;
  let depth = 0;
  for (let i = 0; i < type.length; i++) {
    if (type[i] === '(') depth++;
    if (type[i] === ')' && --depth === 0 && type.slice(i + 1, i + 3) === '->') {
      return { params: splitTypes(type.slice(1, i)), result: type.slice(i + 3) };
    }
  }
  return undefined;
}
function typeParts(type: string): { base: string; args: string[] } {
  const plain = nonNull(type);
  const open = plain.indexOf('<');
  return open < 0 ? { base: plain, args: [] } : { base: plain.slice(0, open), args: splitTypes(plain.slice(open + 1, -1)) };
}
const fnType = (params: string[], result: string) => `(${params.join(',')})->${result}`;
const generic = (base: string, ...args: string[]) => `${base}<${args.join(',')}>`;
const listBases = new Set(['List', 'MutableList', 'ArrayList', 'Collection', 'MutableCollection', 'Iterable', 'Sequence', 'SequenceScope', 'Deferred', 'Set', 'MutableSet', 'HashSet', 'LinkedHashSet', 'ArrayDeque', 'PriorityQueue', 'TreeSet']);
const mapBases = new Set(['Map', 'MutableMap', 'HashMap', 'LinkedHashMap', 'SortedMap', 'TreeMap']);
const numbers = new Set(['Byte', 'Short', 'Int', 'Long', 'Float', 'Double', 'Number']);
const unsupportedStdlibTypes = new Set([
  'UInt', 'ULong', 'UByte', 'UShort', 'BigInteger', 'BigDecimal', 'BitSet',
  'AutoCloseable', 'Closeable', 'Iterator', 'MutableIterator', 'ListIterator',
  'AbstractList', 'AbstractMap', 'AbstractSet', 'Random', 'Duration', 'Result',
  'KClass', 'Annotation', 'StackOverflowError', 'OutOfMemoryError', 'IOException',
  'FileNotFoundException', 'SecurityException', 'ConcurrentModificationException',
  'Thread', 'StringBuffer', 'File', 'Scanner',
]);
const primitiveArrays = new Set(['IntArray', 'LongArray', 'DoubleArray', 'FloatArray', 'CharArray', 'BooleanArray', 'ByteArray', 'ShortArray']);
function elementType(type: string): string {
  const { base, args } = typeParts(type);
  if (base === 'String' || base === 'CharSequence') return 'Char';
  if (primitiveArrays.has(base)) return base.slice(0, -5);
  if (base.endsWith('Range') || base.endsWith('Progression')) return base.startsWith('Char') ? 'Char' : base.startsWith('Long') ? 'Long' : 'Int';
  if (mapBases.has(base)) return generic('Entry', args[0] ?? UNKNOWN, args[1] ?? UNKNOWN);
  if (listBases.has(base) || base === 'Array') return args[0] ?? UNKNOWN;
  return UNKNOWN;
}
function compatible(actual: string, expected: string, supertypes?: Map<string, string>): boolean {
  if (actual === UNKNOWN || expected === UNKNOWN || expected === '*' || expected.startsWith('$') || actual === 'Nothing') return true;
  if (actual === expected) return true;
  const af = functionParts(actual), ef = functionParts(expected);
  if (af || ef) return !!af && !!ef && af.params.length === ef.params.length && af.params.every((p, i) => compatible(ef.params[i], p, supertypes)) && compatible(af.result, ef.result, supertypes);
  if (actual.endsWith('?') && !expected.endsWith('?')) return false;
  if (actual === 'Nothing?') return expected.endsWith('?');
  const a = typeParts(actual), e = typeParts(expected);
  if (e.base === 'Any' || (e.base === 'Number' && numbers.has(a.base))) return true;
  let isSuper = false;
  if (supertypes) {
    let cur: string | undefined = a.base;
    while (cur) {
      if (cur === e.base) { isSuper = true; break; }
      cur = supertypes.get(cur);
    }
  }
  const family = isSuper
    || a.base === e.base
    || (['Iterable', 'Collection'].includes(e.base) && (listBases.has(a.base) || a.base === 'Array'))
    || (['List', 'MutableList'].includes(e.base) && ['List', 'MutableList', 'ArrayList'].includes(a.base))
    || (['Set', 'MutableSet', 'HashSet'].includes(e.base) && ['Set', 'MutableSet', 'HashSet', 'LinkedHashSet'].includes(a.base))
    || (['Map', 'MutableMap', 'HashMap'].includes(e.base) && mapBases.has(a.base))
    || (e.base === 'CharSequence' && a.base === 'String');
  return family && (e.args.length === 0 || (a.args.length === e.args.length && a.args.every((t, i) => compatible(t, e.args[i], supertypes))));
}
function common(a: string, b: string): string {
  if (a === b || b === 'Nothing') return a;
  if (a === 'Nothing') return b;
  if (a === UNKNOWN || b === UNKNOWN) return UNKNOWN;
  if (a === 'Nothing?') return nullable(b);
  if (b === 'Nothing?') return nullable(a);
  const ap = typeParts(a), bp = typeParts(b);
  let result: string;
  if (ap.base === bp.base && ap.args.length === bp.args.length) result = ap.args.length ? generic(ap.base, ...ap.args.map((t, i) => common(t, bp.args[i]))) : ap.base;
  else if (numbers.has(ap.base) && numbers.has(bp.base)) result = 'Number';
  else result = 'Any';
  return a.endsWith('?') || b.endsWith('?') ? nullable(result) : result;
}
function substitute(type: string, env: Map<string, string>): string {
  return type.replace(/\$[A-Z]\w*/g, key => env.get(key) ?? UNKNOWN);
}
function bind(pattern: string, actual: string, env: Map<string, string>): void {
  if (actual === UNKNOWN || actual === 'Nothing') return;
  if (/^\$\w+\??$/.test(pattern)) {
    const key = nonNull(pattern), value = pattern.endsWith('?') ? nonNull(actual) : actual;
    env.set(key, env.has(key) ? common(env.get(key)!, value) : value);
    return;
  }
  const pf = functionParts(pattern), af = functionParts(actual);
  if (pf && af) { pf.params.forEach((p, i) => bind(p, af.params[i] ?? UNKNOWN, env)); bind(pf.result, af.result, env); return; }
  const p = typeParts(pattern), a = typeParts(actual);
  p.args.forEach((arg, i) => bind(arg, a.args[i] ?? UNKNOWN, env));
}
function sig(params: string[], result: string, extras: Partial<Signature> = {}): Signature { return { params, result, ...extras }; }

// Only compile-time signatures live here: no runtime or editor dependencies.
const functions: Record<string, Signature[]> = {
  println: [sig(['Any?'], 'Unit', { optional: [0] })], print: [sig(['Any?'], 'Unit')],
  readln: [sig([], 'String')], readLine: [sig([], 'String?')], readlnOrNull: [sig([], 'String?')],
  listOf: [sig(['$T'], 'List<$T>', { variadic: true, generics: ['$T'] })],
  mutableListOf: [sig(['$T'], 'MutableList<$T>', { variadic: true, generics: ['$T'] })],
  arrayListOf: [sig(['$T'], 'ArrayList<$T>', { variadic: true, generics: ['$T'] })],
  setOf: [sig(['$T'], 'Set<$T>', { variadic: true, generics: ['$T'] })],
  mutableSetOf: [sig(['$T'], 'MutableSet<$T>', { variadic: true, generics: ['$T'] })],
  hashSetOf: [sig(['$T'], 'HashSet<$T>', { variadic: true, generics: ['$T'] })],
  linkedSetOf: [sig(['$T'], 'LinkedHashSet<$T>', { variadic: true, generics: ['$T'] })],
  arrayOf: [sig(['$T'], 'Array<$T>', { variadic: true, generics: ['$T'] })],
  emptyList: [sig([], 'List<$T>', { generics: ['$T'] })], emptySet: [sig([], 'Set<$T>', { generics: ['$T'] })],
  emptyArray: [sig([], 'Array<$T>', { generics: ['$T'] })], emptyMap: [sig([], 'Map<$K,$V>', { generics: ['$K', '$V'] })],
  arrayOfNulls: [sig(['Int'], 'Array<$T?>', { generics: ['$T'] })],
  mapOf: [sig(['Pair<$K,$V>'], 'Map<$K,$V>', { variadic: true, generics: ['$K', '$V'] })],
  mutableMapOf: [sig(['Pair<$K,$V>'], 'MutableMap<$K,$V>', { variadic: true, generics: ['$K', '$V'] })],
  hashMapOf: [sig(['Pair<$K,$V>'], 'HashMap<$K,$V>', { variadic: true, generics: ['$K', '$V'] })],
  linkedMapOf: [sig(['Pair<$K,$V>'], 'LinkedHashMap<$K,$V>', { variadic: true, generics: ['$K', '$V'] })],
  Array: [sig(['Int', '(Int)->$T'], 'Array<$T>', { generics: ['$T'] })],
  List: [sig(['Int', '(Int)->$T'], 'List<$T>', { generics: ['$T'] })],
  MutableList: [sig(['Int', '(Int)->$T'], 'MutableList<$T>', { generics: ['$T'] })],
  Pair: [sig(['$A', '$B'], 'Pair<$A,$B>', { generics: ['$A', '$B'] })],
  Triple: [sig(['$A', '$B', '$C'], 'Triple<$A,$B,$C>', { generics: ['$A', '$B', '$C'] })],
  repeat: [sig(['Int', '(Int)->Unit'], 'Unit')],
  require: [sig(['Boolean', '()->Any'], 'Unit', { optional: [1] })], check: [sig(['Boolean', '()->Any'], 'Unit', { optional: [1] })],
  requireNotNull: [sig(['$T?', '()->Any'], '$T', { optional: [1] })], checkNotNull: [sig(['$T?', '()->Any'], '$T', { optional: [1] })],
  error: [sig(['Any'], 'Nothing')], TODO: [sig(['String'], 'Nothing', { optional: [0] })],
  run: [sig(['()->$R'], '$R')], with: [sig(['$T', '()->$R'], '$R')],
  minOf: [sig(['$T'], '$T', { variadic: true })], maxOf: [sig(['$T'], '$T', { variadic: true })],
  abs: [sig(['$T'], '$T')], min: [sig(['$T', '$T'], '$T')], max: [sig(['$T', '$T'], '$T')],
  sqrt: [sig(['Double'], 'Double')], floor: [sig(['Double'], 'Double')], ceil: [sig(['Double'], 'Double')], round: [sig(['Double'], 'Double'), sig(['Float'], 'Float')],
  ln: [sig(['Double'], 'Double')], log: [sig(['Double', 'Double'], 'Double')], log2: [sig(['Double'], 'Double')], log10: [sig(['Double'], 'Double')],
  exp: [sig(['Double'], 'Double')], sin: [sig(['Double'], 'Double')], cos: [sig(['Double'], 'Double')], tan: [sig(['Double'], 'Double')],
  asin: [sig(['Double'], 'Double')], acos: [sig(['Double'], 'Double')], atan: [sig(['Double'], 'Double')], atan2: [sig(['Double', 'Double'], 'Double')],
  hypot: [sig(['Double', 'Double'], 'Double')], truncate: [sig(['Double'], 'Double')], sign: [sig(['Double'], 'Double'), sig(['Int'], 'Int'), sig(['Long'], 'Int')],
  Regex: [sig(['String'], 'Regex')], StringBuilder: [sig(['String'], 'StringBuilder', { optional: [0] }), sig(['Int'], 'StringBuilder')],
  String: [sig([], 'String'), sig(['String'], 'String'), sig(['CharArray'], 'String'), sig(['CharArray', 'Int', 'Int'], 'String'), sig(['ByteArray'], 'String'), sig(['StringBuilder'], 'String')],
  Comparator: [sig(['($T,$T)->Int'], 'Comparator<$T>', { generics: ['$T'] })],
  sequence: [sig(['(SequenceScope<$T>)->Unit'], 'Sequence<$T>', { generics: ['$T'] })],
  PriorityQueue: [sig([], 'PriorityQueue<$T>', { generics: ['$T'] }), sig(['Comparator<$T>'], 'PriorityQueue<$T>', { generics: ['$T'] }), sig(['Int', 'Comparator<$T>'], 'PriorityQueue<$T>', { generics: ['$T'], optional: [0, 1] }), sig(['Collection<$T>'], 'PriorityQueue<$T>', { generics: ['$T'] })],
  TreeSet: [sig([], 'TreeSet<$T>', { generics: ['$T'] }), sig(['Comparator<$T>'], 'TreeSet<$T>', { generics: ['$T'] }), sig(['Collection<$T>'], 'TreeSet<$T>', { generics: ['$T'] })],
  runBlocking: [sig(['(CoroutineScope)->$R'], '$R', { generics: ['$R'] })],
  coroutineScope: [sig(['(CoroutineScope)->$R'], '$R', { generics: ['$R'] })],
  launch: [sig(['(CoroutineScope)->Unit'], 'Job')],
  async: [sig(['(CoroutineScope)->$R'], 'Deferred<$R>', { generics: ['$R'] })],
  delay: [sig(['Long'], 'Unit'), sig(['Int'], 'Unit')],
  flow: [sig(['(FlowCollector<$T>)->Unit'], 'Flow<$T>', { generics: ['$T'] })],
  flowOf: [sig(['$T'], 'Flow<$T>', { variadic: true, generics: ['$T'] })],
  Mutex: [sig(['Boolean'], 'Mutex', { optional: [0] })],
  yield: [sig(['$E'], 'Unit', { generics: ['$E'] })],
  yieldAll: [sig(['Iterable<$E>'], 'Unit', { generics: ['$E'] }), sig(['Sequence<$E>'], 'Unit', { generics: ['$E'] })],
  emit: [sig(['$E'], 'Unit', { generics: ['$E'] })],
};
for (const base of primitiveArrays) {
  const item = base.slice(0, -5);
  functions[base] = [sig(['Int', `(Int)->${item}`], base, { optional: [1] })];
  functions[`${item[0].toLowerCase()}${item.slice(1)}ArrayOf`] = [sig([item], base, { variadic: true })];
}
for (const base of ['HashMap', 'LinkedHashMap', 'TreeMap', 'ArrayList', 'HashSet', 'LinkedHashSet', 'ArrayDeque', 'PriorityQueue', 'TreeSet']) {
  const isMap = mapBases.has(base), result = isMap ? `${base}<$K,$V>` : `${base}<$T>`;
  const extras = { generics: isMap ? ['$K', '$V'] : ['$T'] };
  functions[base] ??= [sig(['Int'], result, { ...extras, optional: [0] }), sig([isMap ? 'Map<$K,$V>' : 'Collection<$T>'], result, extras)];
}
for (const name of ['Exception', 'RuntimeException', 'IllegalArgumentException', 'IllegalStateException', 'UnsupportedOperationException', 'IndexOutOfBoundsException', 'NoSuchElementException', 'NullPointerException', 'ArithmeticException', 'ClassCastException', 'AssertionError', 'NumberFormatException', 'NotImplementedError', 'Error', 'Throwable']) {
  functions[name] = [sig(['String?'], name, { optional: [0] }), sig(['String?', 'Throwable?'], name, { optional: [0, 1] })];
}

const collectionMethods: Record<string, Signature[]> = {
  map: [sig(['($E)->$R'], 'List<$R>')], mapIndexed: [sig(['(Int,$E)->$R'], 'List<$R>')],
  mapNotNull: [sig(['($E)->$R?'], 'List<$R>')], flatMap: [sig(['($E)->Iterable<$R>'], 'List<$R>')],
  filter: [sig(['($E)->Boolean'], '$Collection')], filterNot: [sig(['($E)->Boolean'], '$Collection')],
  filterIndexed: [sig(['(Int,$E)->Boolean'], '$Collection')], filterNotNull: [sig([], 'List<$NonNullE>')],
  forEach: [sig(['($E)->Unit'], 'Unit')], forEachIndexed: [sig(['(Int,$E)->Unit'], 'Unit')],
  onEach: [sig(['($E)->Unit'], '$Self')], onEachIndexed: [sig(['(Int,$E)->Unit'], '$Self')],
  any: [sig(['($E)->Boolean'], 'Boolean', { optional: [0] })], all: [sig(['($E)->Boolean'], 'Boolean')],
  none: [sig(['($E)->Boolean'], 'Boolean', { optional: [0] })], count: [sig(['($E)->Boolean'], 'Int', { optional: [0] })],
  first: [sig(['($E)->Boolean'], '$E', { optional: [0] })], last: [sig(['($E)->Boolean'], '$E', { optional: [0] })],
  firstOrNull: [sig(['($E)->Boolean'], '$E?', { optional: [0] })], lastOrNull: [sig(['($E)->Boolean'], '$E?', { optional: [0] })],
  single: [sig(['($E)->Boolean'], '$E', { optional: [0] })], singleOrNull: [sig(['($E)->Boolean'], '$E?', { optional: [0] })],
  find: [sig(['($E)->Boolean'], '$E?')], findLast: [sig(['($E)->Boolean'], '$E?')],
  indexOf: [sig(['$E'], 'Int')], lastIndexOf: [sig(['$E'], 'Int')], indexOfFirst: [sig(['($E)->Boolean'], 'Int')], indexOfLast: [sig(['($E)->Boolean'], 'Int')],
  contains: [sig(['$E'], 'Boolean')], containsAll: [sig(['Collection<$E>'], 'Boolean')],
  isEmpty: [sig([], 'Boolean')], isNotEmpty: [sig([], 'Boolean')],
  get: [sig(['Int'], '$E')], getOrNull: [sig(['Int'], '$E?')], getOrElse: [sig(['Int', '(Int)->$E'], '$E')],
  elementAt: [sig(['Int'], '$E')], elementAtOrNull: [sig(['Int'], '$E?')],
  take: [sig(['Int'], '$Collection')], drop: [sig(['Int'], '$Collection')], takeLast: [sig(['Int'], '$Collection')], dropLast: [sig(['Int'], '$Collection')],
  takeWhile: [sig(['($E)->Boolean'], '$Collection')], dropWhile: [sig(['($E)->Boolean'], '$Collection')],
  reversed: [sig([], '$Collection')], asReversed: [sig([], '$Collection')], sorted: [sig([], 'List<$E>')], sortedDescending: [sig([], 'List<$E>')],
  sortedBy: [sig(['($E)->$R'], 'List<$E>')], sortedByDescending: [sig(['($E)->$R'], 'List<$E>')],
  sortedWith: [sig(['Comparator<$E>'], 'List<$E>')], shuffled: [sig([], 'List<$E>')],
  distinct: [sig([], 'List<$E>')], distinctBy: [sig(['($E)->$R'], 'List<$E>')],
  toList: [sig([], 'List<$E>')], toMutableList: [sig([], 'MutableList<$E>')], toSet: [sig([], 'Set<$E>')], toMutableSet: [sig([], 'MutableSet<$E>')],
  toHashSet: [sig([], 'HashSet<$E>')], toTypedArray: [sig([], 'Array<$E>')], asList: [sig([], 'List<$E>')], asSequence: [sig([], 'Sequence<$E>')],
  withIndex: [sig([], 'Iterable<IndexedValue<$E>>')], zip: [sig(['Iterable<$R>'], 'List<Pair<$E,$R>>')], zipWithNext: [sig([], 'List<Pair<$E,$E>>')],
  groupBy: [sig(['($E)->$K', '($E)->$V'], 'Map<$K,List<$V>>'), sig(['($E)->$K'], 'Map<$K,List<$E>>')],
  associate: [sig(['($E)->Pair<$K,$V>'], 'Map<$K,$V>')], associateBy: [sig(['($E)->$K'], 'Map<$K,$E>')], associateWith: [sig(['($E)->$V'], 'Map<$E,$V>')],
  fold: [sig(['$R', '($R,$E)->$R'], '$R')], reduce: [sig(['($E,$E)->$E'], '$E')],
  sum: [sig([], '$E')], sumOf: [sig(['($E)->$R'], '$R')], average: [sig([], 'Double')],
  min: [sig([], '$E')], max: [sig([], '$E')], minOrNull: [sig([], '$E?')], maxOrNull: [sig([], '$E?')],
  minByOrNull: [sig(['($E)->$R'], '$E?')], maxByOrNull: [sig(['($E)->$R'], '$E?')],
  minOf: [sig(['($E)->$R'], '$R')], maxOf: [sig(['($E)->$R'], '$R')],
  joinToString: [sig(['String', 'String', 'String', 'Int', 'String', '($E)->CharSequence'], 'String', { names: ['separator', 'prefix', 'postfix', 'limit', 'truncated', 'transform'], optional: [0, 1, 2, 3, 4, 5] })],
  chunked: [sig(['Int'], 'List<$Collection>')], windowed: [sig(['Int', 'Int', 'Boolean'], 'List<$Collection>', { names: ['size', 'step', 'partialWindows'], optional: [1, 2] })],
  plus: [sig(['$E'], 'List<$E>')], minus: [sig(['$E'], 'List<$E>')],
  add: [sig(['$E'], 'Boolean'), sig(['Int', '$E'], 'Unit')], addAll: [sig(['Collection<$E>'], 'Boolean')],
  set: [sig(['Int', '$E'], '$E')], remove: [sig(['$E'], 'Boolean'), sig([], '$E')], removeAt: [sig(['Int'], '$E')],
  removeAll: [sig(['Collection<$E>'], 'Boolean'), sig(['($E)->Boolean'], 'Boolean')], retainAll: [sig(['Collection<$E>'], 'Boolean')],
  clear: [sig([], 'Unit')], sort: [sig([], 'Unit')], sortDescending: [sig([], 'Unit')], sortBy: [sig(['($E)->$R'], 'Unit')], sortByDescending: [sig(['($E)->$R'], 'Unit')], sortWith: [sig(['Comparator<$E>'], 'Unit')], reverse: [sig([], 'Unit')],
  fill: [sig(['$E', 'Int', 'Int'], 'Unit', { optional: [1, 2] })], copyOf: [sig(['Int'], '$Self', { optional: [0] })], copyOfRange: [sig(['Int', 'Int'], '$Self')],
  binarySearch: [sig(['$E', 'Int', 'Int'], 'Int', { optional: [1, 2] }), sig(['$E', 'Comparator<$E>', 'Int', 'Int'], 'Int', { optional: [2, 3] }), sig(['($E)->Int'], 'Int')], contentEquals: [sig(['$Self'], 'Boolean')], contentToString: [sig([], 'String')],
  addFirst: [sig(['$E'], 'Unit')], addLast: [sig(['$E'], 'Unit')], removeFirst: [sig([], '$E')], removeLast: [sig([], '$E')],
  removeFirstOrNull: [sig([], '$E?')], removeLastOrNull: [sig([], '$E?')],
  poll: [sig([], '$E?')], peek: [sig([], '$E?')], offer: [sig(['$E'], 'Boolean')], element: [sig([], '$E')],
  floor: [sig(['$E'], '$E?')], ceiling: [sig(['$E'], '$E?')], lower: [sig(['$E'], '$E?')], higher: [sig(['$E'], '$E?')],
  pollFirst: [sig([], '$E?')], pollLast: [sig([], '$E?')],
  subSet: [sig(['$E', '$E'], 'TreeSet<$E>'), sig(['$E', 'Boolean', '$E', 'Boolean'], 'TreeSet<$E>')],
  headSet: [sig(['$E', 'Boolean'], 'TreeSet<$E>', { optional: [1] })],
  tailSet: [sig(['$E', 'Boolean'], 'TreeSet<$E>', { optional: [1] })],
};
for (const base of primitiveArrays) collectionMethods[`to${base}`] = [sig([], base)];
const stringMethods: Record<string, Signature[]> = {
  substring: [sig(['Int', 'Int'], 'String', { optional: [1], names: ['startIndex', 'endIndex'] })], subSequence: [sig(['Int', 'Int'], 'CharSequence')],
  substringBefore: [sig(['String', 'String'], 'String', { optional: [1] }), sig(['Char', 'String'], 'String', { optional: [1] })],
  substringAfter: [sig(['String', 'String'], 'String', { optional: [1] }), sig(['Char', 'String'], 'String', { optional: [1] })],
  split: [sig(['String'], 'List<String>', { variadic: true }), sig(['Char'], 'List<String>', { variadic: true }), sig(['Regex'], 'List<String>')],
  trim: [sig([], 'String'), sig(['Char'], 'String', { variadic: true }), sig(['(Char)->Boolean'], 'String')],
  trimStart: [sig([], 'String')], trimEnd: [sig([], 'String')], trimIndent: [sig([], 'String')], trimMargin: [sig(['String'], 'String', { optional: [0] })],
  lowercase: [sig([], 'String')], uppercase: [sig([], 'String')], toLowerCase: [sig([], 'String')], toUpperCase: [sig([], 'String')],
  replace: [sig(['String', 'String', 'Boolean'], 'String', { optional: [2] }), sig(['Char', 'Char', 'Boolean'], 'String', { optional: [2] }), sig(['Regex', 'String'], 'String')],
  replaceFirst: [sig(['String', 'String'], 'String')],
  startsWith: [sig(['String', 'Boolean'], 'Boolean', { optional: [1] }), sig(['Char'], 'Boolean')], endsWith: [sig(['String', 'Boolean'], 'Boolean', { optional: [1] }), sig(['Char'], 'Boolean')],
  contains: [sig(['String', 'Boolean'], 'Boolean', { optional: [1] }), sig(['Char', 'Boolean'], 'Boolean', { optional: [1] }), sig(['Regex'], 'Boolean')],
  indexOf: [sig(['String', 'Int', 'Boolean'], 'Int', { optional: [1, 2] }), sig(['Char', 'Int', 'Boolean'], 'Int', { optional: [1, 2] })],
  lastIndexOf: [sig(['String', 'Int'], 'Int', { optional: [1] }), sig(['Char', 'Int'], 'Int', { optional: [1] })],
  isBlank: [sig([], 'Boolean')], isNotBlank: [sig([], 'Boolean')], lines: [sig([], 'List<String>')],
  repeat: [sig(['Int'], 'String')], padStart: [sig(['Int', 'Char'], 'String', { optional: [1] })], padEnd: [sig(['Int', 'Char'], 'String', { optional: [1] })],
  removePrefix: [sig(['String'], 'String')], removeSuffix: [sig(['String'], 'String')], removeSurrounding: [sig(['String', 'String'], 'String', { optional: [1] })],
  toRegex: [sig([], 'Regex')], matches: [sig(['Regex'], 'Boolean')], toCharArray: [sig([], 'CharArray')],
};

class Analyzer {
  private readonly diagnostics: CompilerDiagnostic[];
  private readonly symbols: SymbolInfo[] = [];
  private readonly types = new Map<Node, string>();
  private readonly declarations = new Map<Node, Binding>();
  private readonly emitted = new Set<string>();
  private readonly supertypes = new Map<string, string>();
  private readonly implicitMembers = new Set<Node>();
  private readonly callParamNames = new Map<Node, string[]>();
  private readonly whenBranchSubjectTypes = new Map<object, string>();
  private readonly qualNames = new Map<Binding, string>();
  private readonly root: Scope;
  private readonly program: Program;
  constructor(program: Program) {
    this.program = program;
    this.diagnostics = [...program.diagnostics];
    this.root = this.scope(undefined, { start: 0, end: program.source.length });
  }
  run(): AnalysisResult {
    this.statements(this.program.body, this.root, {});
    return { diagnostics: this.diagnostics, symbols: this.symbols, expressionTypes: this.types, program: this.program, implicitMembers: this.implicitMembers, callParamNames: this.callParamNames, whenBranchSubjectTypes: this.whenBranchSubjectTypes };
  }
  private scope(parent: Scope | undefined, span: Span): Scope { return { ...span, parent, bindings: new Map(), refinements: new Map() }; }
  private report(span: Span, message: string, feature?: string) {
    const key = `${span.start}:${span.end}:${message}`;
    if (!this.emitted.has(key)) {
      this.emitted.add(key);
      this.diagnostics.push(diagnostic(this.program.source, span, message, feature ? { kind: 'unsupported', feature } : undefined));
    }
  }
  private mismatch(span: Span, actual: string, expected?: string) {
    if (expected && !compatible(actual, expected, this.supertypes)) this.report(span, `Type mismatch: inferred type is ${actual} but ${expected} was expected`);
  }
  private nameSpan(span: Span, name: string): Span {
    const text = this.program.source.slice(span.start, span.end);
    const match = new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).exec(text);
    const start = match ? span.start + match.index : span.start;
    return { start, end: Math.min(span.end, start + name.length) };
  }
  private add(scope: Scope, name: string, type: string, isVal: boolean, kind: SymbolInfo['kind'], span: Span, declaration?: Node): Binding {
    const info: SymbolInfo = { name, type, isVal, kind, ...this.nameSpan(span, name), scopeStart: scope.start, scopeEnd: scope.end };
    const binding: Binding = { info, scope, declaration };
    scope.bindings.set(name, binding);
    this.symbols.push(info);
    return binding;
  }
  private lookup(scope: Scope, name: string): Binding | undefined { return scope.bindings.get(name) ?? (scope.parent ? this.lookup(scope.parent, name) : undefined); }
  private refined(scope: Scope, name: string): string | undefined {
    if (scope.refinements.has(name)) return scope.refinements.get(name);
    if (scope.bindings.has(name)) return undefined;
    return scope.parent ? this.refined(scope.parent, name) : undefined;
  }
  private receiver(scope: Scope): string | undefined { return scope.receiver ?? (scope.parent ? this.receiver(scope.parent) : undefined); }
  private signature(params: Parameter[], result: string): Signature {
    return sig(params.map(p => clean(p.type)), result, { names: params.map(p => p.name), optional: params.flatMap((p, i) => p.defaultValue ? [i] : []) });
  }
  private prepare(nodes: Node[], scope: Scope, ownerName?: string) {
    for (const node of nodes) {
      if (this.declarations.has(node)) continue;
      if (node.kind === 'function') {
        const result = node.returnType ? clean(node.returnType) : node.expressionBody ? UNKNOWN : 'Unit';
        const signature = this.signature(node.params, result);
        const binding = this.add(scope, node.name, fnType(signature.params, result), true, 'function', node, node);
        binding.signature = signature;
        this.declarations.set(node, binding);
      } else if (node.kind === 'class') {
        const qualName = ownerName ? `${ownerName}.${node.name}` : node.name;
        if (node.base) {
          const baseName = node.base.kind === 'call'
            ? (node.base.callee.kind === 'identifier' ? node.base.callee.name : '')
            : (node.base.kind === 'identifier' ? node.base.name : '');
          if (baseName) {
            const baseBinding = this.lookup(scope, clean(baseName));
            this.supertypes.set(qualName, baseBinding?.info.kind === 'class' ? baseBinding.info.type : clean(baseName));
          }
        }
        const binding = this.add(scope, node.name, qualName, true, 'class', node, node);
        this.qualNames.set(binding, qualName);
        if (!node.object) binding.signature = this.signature(node.params, qualName);
        this.declarations.set(node, binding);
        const members = this.scope(scope, node);
        members.receiver = qualName;
        binding.members = members;
        for (const param of node.params) this.add(members, param.name, clean(param.type), param.property !== 'var', param.property ? 'variable' : 'parameter', param);
        if (node.data) {
          const copySig: Signature = {
            params: node.params.map(p => clean(p.type)),
            result: qualName,
            optional: node.params.map((_, idx) => idx),
            names: node.params.map(p => p.name),
          };
          const copyBinding = this.add(members, 'copy', fnType(copySig.params, copySig.result), true, 'function', node);
          copyBinding.signature = copySig;
          node.params.forEach((p, idx) => {
            const compSig: Signature = { params: [], result: clean(p.type) };
            const compName = `component${idx + 1}`;
            const compBinding = this.add(members, compName, fnType([], clean(p.type)), true, 'function', node);
            compBinding.signature = compSig;
          });
        }
        if (node.enumEntries.length > 0) {
          for (const entry of node.enumEntries) {
            this.add(members, entry.name, qualName, true, 'variable', node);
          }
        }
        this.prepare(node.members, members, qualName);
        for (const member of node.members) if (member.kind === 'variable') {
          for (const name of member.names) this.add(members, name, member.declaredType ? clean(member.declaredType) : UNKNOWN, !member.mutable, 'variable', member, member);
        }
      }
    }
  }
  private statements(nodes: Node[], scope: Scope, ctx: Context, expected?: string, ownerName?: string): string {
    this.prepare(nodes, scope, ownerName);
    let result = 'Unit';
    nodes.forEach((node, i) => {
      if (node.kind !== 'function' && node.kind !== 'class') result = this.infer(node, scope, ctx, i === nodes.length - 1 ? expected : undefined);
      else result = 'Unit';
    });
    for (const node of nodes) {
      if (node.kind === 'function') this.checkFunction(this.declarations.get(node)!);
      if (node.kind === 'class') this.checkClass(this.declarations.get(node)!);
    }
    return result;
  }
  private parameters(params: Parameter[], scope: Scope, ctx: Context) {
    for (const param of params) {
      if (param.defaultValue) this.mismatch(param.defaultValue, this.infer(param.defaultValue, scope, ctx, clean(param.type)), clean(param.type));
      if (!scope.bindings.has(param.name)) this.add(scope, param.name, clean(param.type), true, 'parameter', param);
    }
  }
  private checkFunction(binding: Binding) {
    if (binding.state) return;
    binding.state = 'checking';
    const node = binding.declaration as FunctionNode;
    const scope = this.scope(binding.scope, node.body);
    if (node.receiver) scope.receiver = clean(node.receiver);
    const expected = node.returnType ? clean(node.returnType) : node.expressionBody ? undefined : 'Unit';
    this.parameters(node.params, scope, {});
    const actual = this.infer(node.body, scope, { returnType: expected, inExpression: node.expressionBody }, expected);
    if (node.expressionBody) {
      this.mismatch(node.body, actual, expected);
      if (!node.returnType) binding.signature!.result = actual;
    } else if (expected !== 'Unit' && !this.terminates(node.body)) {
      this.report(this.nameSpan(node, node.name), "A 'return' expression is required in a function with a block body");
    }
    binding.info.type = fnType(binding.signature!.params, binding.signature!.result);
    this.types.set(node, binding.info.type);
    binding.state = 'done';
  }
  private checkClass(binding: Binding) {
    if (binding.state) return;
    binding.state = 'checking';
    const node = binding.declaration as ClassNode, scope = binding.members!;
    this.parameters(node.params, scope, {});
    for (const entry of node.enumEntries) {
      entry.args.forEach((arg, idx) => {
        const argType = this.infer(arg.value, scope, { inExpression: true }, node.params[idx] ? clean(node.params[idx].type) : undefined);
        const param = arg.name ? node.params.find(p => p.name === arg.name) : node.params[idx];
        if (param) this.mismatch(arg.value, argType, clean(param.type));
      });
    }
    if (node.base) {
      const baseId = node.base.kind === 'call'
        ? (node.base.callee.kind === 'identifier' ? node.base.callee.name : '')
        : (node.base.kind === 'identifier' ? node.base.name : '');
      if (baseId && !this.classBinding(baseId, scope) && this.isKnownType(baseId, scope)) {
        this.report(node.base, `Inheriting from '${baseId}' is not yet supported in Epik local execution`, 'subclass-builtin');
      }
      this.infer(node.base, scope, { inExpression: true });
    }
    this.statements(node.members, scope, {}, undefined, this.qualNames.get(binding) ?? node.name);
    this.types.set(node, this.qualNames.get(binding) ?? node.name);
    binding.state = 'done';
  }
  private classBinding(type: string, scope: Scope): Binding | undefined {
    const baseName = typeParts(type).base;
    let binding: Binding | undefined;
    if (baseName.includes('.')) {
      const parts = baseName.split('.');
      let cur = this.lookup(scope, parts[0]);
      for (let i = 1; i < parts.length && cur; i++) {
        if (cur.info.kind === 'class') this.checkClass(cur);
        cur = cur.members?.bindings.get(parts[i]);
      }
      binding = cur;
    } else {
      binding = this.lookup(scope, baseName);
    }
    if (binding?.info.kind !== 'class') return undefined;
    this.checkClass(binding);
    return binding;
  }
  private memberBinding(type: string, name: string, scope: Scope): Binding | undefined {
    const cls = this.classBinding(type, scope);
    const own = cls?.members?.bindings.get(name);
    if (own && (own.info.kind !== 'parameter')) return own;
    const base = (cls?.declaration as ClassNode | undefined)?.base;
    const baseType = base && this.types.get(base);
    if (baseType && baseType !== type && baseType !== UNKNOWN) return this.classBinding(baseType, scope)?.members?.bindings.get(name);
    return undefined;
  }
  private bindingType(binding: Binding): string {
    if (binding.declaration?.kind === 'function' && !binding.declaration.returnType && binding.declaration.expressionBody) this.checkFunction(binding);
    return binding.info.type;
  }
  private memberSpan(node: Extract<Node, { kind: 'member' }>): Span { return { start: Math.max(node.object.end, node.end - node.name.length), end: node.end }; }
  private dereference(node: Node, type: string) {
    if (type !== UNKNOWN && type.endsWith('?')) this.report(node, `Only safe (?.) or non-null asserted (!!.) calls are allowed on a nullable receiver of type ${type}`);
  }
  private method(type: string, name: string): { signatures: Signature[]; env: Map<string, string> } | undefined {
    const { base, args } = typeParts(type), item = elementType(type);
    const env = new Map<string, string>([['$Self', nonNull(type)], ['$E', item], ['$NonNullE', nonNull(item)], ['$Collection', base === 'String' ? 'String' : mapBases.has(base) ? nonNull(type) : generic('List', item)]]);
    if (mapBases.has(base)) { env.set('$K', args[0] ?? UNKNOWN); env.set('$V', args[1] ?? UNKNOWN); }
    let signatures: Signature[] | undefined;
    if (name === 'toString') signatures = [sig([], 'String'), sig(['Int'], 'String')];
    else if (name === 'hashCode') signatures = [sig([], 'Int')];
    else if (name === 'equals') signatures = [sig(['Any?'], 'Boolean')];
    else if (name === 'let') signatures = [sig([`(${type})->$R`], '$R')];
    else if (name === 'also') signatures = [sig([`(${type})->Unit`], type)];
    else if (name === 'run' || name === 'with') signatures = [sig(['()->$R'], '$R')];
    else if (name === 'apply') signatures = [sig(['()->Unit'], type)];
    else if (name === 'takeIf' || name === 'takeUnless') signatures = [sig([`(${type})->Boolean`], nullable(type))];
    else if (name === 'isNullOrEmpty' || name === 'isNullOrBlank') signatures = [sig([], 'Boolean')];
    else if (name === 'orEmpty') signatures = [sig([], nonNull(type))];
    else if (/^to(Int|Long|Double|Float|Short|Byte|Char|Boolean)(OrNull)?$/.test(name) && (numbers.has(base) || ['Char', 'String', 'CharSequence'].includes(base))) {
      const match = /^to(Int|Long|Double|Float|Short|Byte|Char|Boolean)(OrNull)?$/.exec(name)!;
      signatures = [sig(base === 'String' && ['Int', 'Long', 'Byte', 'Short'].includes(match[1]) ? ['Int'] : [], match[1] + (match[2] ? '?' : ''), { optional: [0] })];
    } else if (numbers.has(base)) {
      if (['coerceAtLeast', 'coerceAtMost', 'compareTo', 'rem', 'and', 'or', 'xor', 'shl', 'shr', 'ushr'].includes(name)) signatures = [sig([name.endsWith('hr') || name === 'shl' ? 'Int' : nonNull(type)], name === 'compareTo' ? 'Int' : nonNull(type))];
      if (name === 'mod') {
        const plain = nonNull(type);
        signatures = plain === 'Double' || plain === 'Float'
          ? [sig([plain], plain), sig(['Double'], 'Double')]
          : [sig([plain], plain), sig(['Int'], 'Int'), sig(['Long'], 'Long')];
      }
      if (name === 'coerceIn') signatures = [sig([nonNull(type), nonNull(type)], nonNull(type)), sig([`${nonNull(type)}Range`], nonNull(type))];
      if (['inc', 'dec', 'inv', 'absoluteValue'].includes(name)) signatures = [sig([], nonNull(type))];
      if (name === 'pow') signatures = [sig(['Double'], 'Double'), sig(['Int'], 'Double')];
      if (name === 'roundToInt') signatures = [sig([], 'Int')];
      if (name === 'roundToLong') signatures = [sig([], 'Long')];
    } else if (base === 'Char') {
      if (['isDigit', 'isLetter', 'isLetterOrDigit', 'isWhitespace', 'isUpperCase', 'isLowerCase'].includes(name)) signatures = [sig([], 'Boolean')];
      if (['lowercaseChar', 'uppercaseChar', 'toLowerCase', 'toUpperCase'].includes(name)) signatures = [sig([], 'Char')];
      if (['lowercase', 'uppercase'].includes(name)) signatures = [sig([], 'String')];
      if (name === 'digitToInt' || name === 'digitToIntOrNull') signatures = [sig(['Int'], name.endsWith('OrNull') ? 'Int?' : 'Int', { optional: [0] })];
    } else if (base === 'StringBuilder') {
      if (['append', 'appendLine'].includes(name)) signatures = [sig(['Any?'], 'StringBuilder', { optional: name === 'appendLine' ? [0] : [] })];
      if (name === 'reverse' || name === 'clear') signatures = [sig([], 'StringBuilder')];
      if (name === 'insert') signatures = [sig(['Int', 'Any?'], 'StringBuilder')];
      if (name === 'deleteCharAt' || name === 'deleteAt') signatures = [sig(['Int'], 'StringBuilder')];
      if (name === 'deleteRange') signatures = [sig(['Int', 'Int'], 'StringBuilder')];
      if (name === 'setCharAt') signatures = [sig(['Int', 'Char'], 'Unit')];
      if (name === 'substring') signatures = [sig(['Int', 'Int'], 'String', { optional: [1] })];
      if (name === 'setLength') signatures = [sig(['Int'], 'Unit')];
    } else if (base === 'Regex') {
      if (['matches', 'containsMatchIn'].includes(name)) signatures = [sig(['CharSequence'], 'Boolean')];
      if (name === 'matchEntire') signatures = [sig(['CharSequence'], 'MatchResult?')];
      if (name === 'replace') signatures = [sig(['CharSequence', 'String'], 'String')];
      if (name === 'split') signatures = [sig(['CharSequence'], 'List<String>')];
      if (name === 'find') signatures = [sig(['CharSequence', 'Int'], 'MatchResult?', { optional: [1] })];
      if (name === 'findAll') signatures = [sig(['CharSequence', 'Int'], 'Sequence<MatchResult>', { optional: [1] })];
    }
    if (!signatures && (base === 'String' || base === 'CharSequence')) signatures = ownGet(stringMethods, name);
    if (!signatures && mapBases.has(base)) {
      const mapMethods: Record<string, Signature[]> = {
        get: [sig(['$K'], '$V?')], getValue: [sig(['$K'], '$V')], getOrDefault: [sig(['$K', '$V'], '$V')],
        getOrElse: [sig(['$K', '()->$V'], '$V')], getOrPut: [sig(['$K', '()->$V'], '$V')],
        computeIfAbsent: [sig(['$K', '($K)->$V'], '$V')],
        floorKey: [sig(['$K'], '$K?')], ceilingKey: [sig(['$K'], '$K?')],
        lowerKey: [sig(['$K'], '$K?')], higherKey: [sig(['$K'], '$K?')],
        firstKey: [sig([], '$K')], lastKey: [sig([], '$K')],
        firstEntry: [sig([], 'Entry<$K,$V>?')], lastEntry: [sig([], 'Entry<$K,$V>?')],
        floorEntry: [sig(['$K'], 'Entry<$K,$V>?')], ceilingEntry: [sig(['$K'], 'Entry<$K,$V>?')],
        lowerEntry: [sig(['$K'], 'Entry<$K,$V>?')], higherEntry: [sig(['$K'], 'Entry<$K,$V>?')],
        pollFirstEntry: [sig([], 'Entry<$K,$V>?')], pollLastEntry: [sig([], 'Entry<$K,$V>?')],
        subMap: [sig(['$K', '$K'], 'TreeMap<$K,$V>'), sig(['$K', 'Boolean', '$K', 'Boolean'], 'TreeMap<$K,$V>')],
        headMap: [sig(['$K', 'Boolean'], 'TreeMap<$K,$V>', { optional: [1] })],
        tailMap: [sig(['$K', 'Boolean'], 'TreeMap<$K,$V>', { optional: [1] })],
        put: [sig(['$K', '$V'], '$V?')], set: [sig(['$K', '$V'], 'Unit')], putAll: [sig(['Map<$K,$V>'], 'Unit')],
        containsKey: [sig(['$K'], 'Boolean')], containsValue: [sig(['$V'], 'Boolean')], contains: [sig(['$K'], 'Boolean')],
        remove: [sig(['$K'], '$V?'), sig(['$K', '$V'], 'Boolean')],
        mapValues: [sig(['(Entry<$K,$V>)->$R'], 'Map<$K,$R>')], mapKeys: [sig(['(Entry<$K,$V>)->$R'], 'Map<$R,$V>')],
        toMap: [sig([], 'Map<$K,$V>')], toMutableMap: [sig([], 'MutableMap<$K,$V>')], toList: [sig([], 'List<Pair<$K,$V>>')],
      };
      signatures = ownGet(mapMethods, name);
    }
    if (!signatures && base === 'Flow') {
      if (name === 'collect') signatures = [sig(['($E)->Unit'], 'Unit')];
      if (name === 'map') signatures = [sig(['($E)->$R'], 'Flow<$R>')];
      if (name === 'filter') signatures = [sig(['($E)->Boolean'], 'Flow<$E>')];
      if (name === 'toList') signatures = [sig([], 'List<$E>')];
    }
    if (!signatures && base === 'FlowCollector' && name === 'emit') {
      signatures = [sig(['$E'], 'Unit')];
    }
    if (!signatures && (item !== UNKNOWN || listBases.has(base) || mapBases.has(base) || base === 'Array')) signatures = ownGet(collectionMethods, name);
    if (!signatures && (base === 'Pair' || base === 'Triple' || base === 'Entry' || base === 'IndexedValue') && /^component[123]$/.test(name)) {
      const index = Number(name.slice(-1)) - 1;
      signatures = [sig([], base === 'IndexedValue' ? index === 0 ? 'Int' : args[0] ?? UNKNOWN : args[index] ?? UNKNOWN)];
    }
    if (!signatures && base === 'MatchResult.Destructured' && /^component(?:[1-9]|10)$/.test(name)) {
      signatures = [sig([], 'String')];
    }
    if (!signatures && base === 'SequenceScope') {
      if (name === 'yield') signatures = [sig(['$E'], 'Unit')];
      if (name === 'yieldAll') signatures = [sig(['Iterable<$E>'], 'Unit'), sig(['Sequence<$E>'], 'Unit')];
    }
    if (!signatures && base === 'Job') {
      if (name === 'join' || name === 'cancel') signatures = [sig([], 'Unit')];
    }
    if (!signatures && base === 'Deferred') {
      if (name === 'await') signatures = [sig([], args[0] ?? UNKNOWN)];
      if (name === 'join' || name === 'cancel') signatures = [sig([], 'Unit')];
    }
    if (!signatures && base === 'Mutex') {
      if (name === 'lock' || name === 'unlock') signatures = [sig([], 'Unit')];
      if (name === 'withLock') signatures = [sig(['()->$R'], '$R')];
    }
    if (!signatures && (base === 'Math' || base === 'Math.Companion')) {
      if (name === 'abs') signatures = [sig(['$T'], '$T')];
      if (['min', 'max'].includes(name)) signatures = [sig(['$T', '$T'], '$T')];
      if (name === 'round') signatures = [sig(['Double'], 'Long'), sig(['Float'], 'Int')];
      if (['floor', 'ceil', 'sqrt', 'log', 'log10', 'exp', 'sin', 'cos', 'tan', 'asin', 'acos', 'atan'].includes(name)) signatures = [sig(['Double'], 'Double')];
      if (['pow', 'atan2', 'hypot'].includes(name)) signatures = [sig(['Double', 'Double'], 'Double')];
    }
    return signatures ? { signatures, env } : undefined;
  }
  private property(type: string, name: string, scope: Scope): string | undefined {
    const own = this.memberBinding(type, name, scope);
    if (own) return this.bindingType(own);
    const { base, args } = typeParts(type), item = elementType(type);
    if (name === 'size' && (item !== UNKNOWN || listBases.has(base) || mapBases.has(base) || base === 'Array')) return 'Int';
    if (name === 'length' && ['String', 'CharSequence', 'StringBuilder'].includes(base)) return 'Int';
    if (name === 'lastIndex' && (item !== UNKNOWN || base === 'Array')) return 'Int';
    if (name === 'indices' && (item !== UNKNOWN || base === 'Array')) return 'IntRange';
    if (mapBases.has(base)) {
      if (name === 'keys') return generic('Set', args[0] ?? UNKNOWN);
      if (name === 'values') return generic('Collection', args[1] ?? UNKNOWN);
      if (name === 'entries') return generic('Set', generic('Entry', args[0] ?? UNKNOWN, args[1] ?? UNKNOWN));
    }
    if (base === 'Entry' && (name === 'key' || name === 'value')) return args[name === 'key' ? 0 : 1] ?? UNKNOWN;
    if (['Pair', 'Triple'].includes(base) && ['first', 'second', 'third'].includes(name)) return args[['first', 'second', 'third'].indexOf(name)] ?? UNKNOWN;
    if (base === 'IndexedValue') { if (name === 'index') return 'Int'; if (name === 'value') return args[0] ?? UNKNOWN; }
    if (base === 'Char' && name === 'code') return 'Int';
    if (numbers.has(base) && name === 'absoluteValue') return base;
    if (base.endsWith('Range') && ['first', 'last', 'start', 'endInclusive', 'step'].includes(name)) return item;
    if (base.endsWith('.Companion') && ['MAX_VALUE', 'MIN_VALUE', 'SIZE_BITS', 'SIZE_BYTES', 'NaN', 'POSITIVE_INFINITY', 'NEGATIVE_INFINITY'].includes(name)) return name.startsWith('SIZE') ? 'Int' : base.slice(0, -10);
    if ((base === 'Math' || base === 'Math.Companion') && (name === 'PI' || name === 'E')) return 'Double';
    if (base === 'MatchResult') {
      if (name === 'value') return 'String';
      if (name === 'groupValues') return 'List<String>';
      if (name === 'range') return 'IntRange';
      if (name === 'destructured') return 'MatchResult.Destructured';
    }
    if (name === 'message' && (base.endsWith('Exception') || base === 'Throwable')) return 'String?';
    const cls = this.classBinding(type, scope)?.declaration as ClassNode | undefined;
    if (cls?.enumEntries.some(e => e.name === name)) return cls.name;
    return undefined;
  }
  private inferMember(node: Extract<Node, { kind: 'member' }>, scope: Scope, ctx: Context): string {
    const type = this.infer(node.object, scope, ctx);
    if (type === UNKNOWN) return UNKNOWN;
    const nullableExtension = ['toString', 'equals', 'hashCode', 'let', 'also', 'run', 'apply', 'isNullOrEmpty', 'isNullOrBlank', 'orEmpty'].includes(node.name);
    if (!node.safe && !nullableExtension) this.dereference(node.object, type);
    let result = this.property(nonNull(type), node.name, scope);
    if (!result) {
      const method = this.method(node.safe ? nonNull(type) : type, node.name);
      if (method) { const signature = method.signatures[0]; result = fnType(signature.params.map(p => substitute(p, method.env)), substitute(signature.result, method.env)); }
    }
    if (!result) { this.report(this.memberSpan(node), `Unresolved reference: ${node.name}`); return UNKNOWN; }
    return node.safe && type.endsWith('?') && !functionParts(result) ? nullable(result) : result;
  }
  private call(node: Extract<Node, { kind: 'call' }>, scope: Scope, ctx: Context, expected?: string): string {
    let signatures: Signature[] | undefined, env = new Map<string, string>(), safe = false, lambdaReceiver: string | undefined;
    let label: string | undefined;
    if (node.callee.kind === 'identifier') {
      label = node.callee.name;
      const binding = this.lookup(scope, label);
      if (binding?.signature) {
        this.bindingType(binding);
        signatures = [binding.signature];
        this.types.set(node.callee, fnType(binding.signature.params, binding.signature.result));
      } else if (!binding) {
        const receiver = this.receiver(scope);
        const memberBind = receiver ? this.memberBinding(receiver, label, scope) : undefined;
        const memberSig = memberBind?.signature ?? (memberBind ? functionParts(this.bindingType(memberBind)) : undefined);
        const method = memberSig ? undefined : (receiver ? this.method(receiver, label) : undefined);
        if (memberBind && memberSig) {
          this.implicitMembers.add(node.callee);
          signatures = [sig(memberSig.params, memberSig.result, memberBind.signature ? { names: memberBind.signature.names, optional: memberBind.signature.optional, variadic: memberBind.signature.variadic, generics: memberBind.signature.generics } : {})];
        } else if (method) {
          this.implicitMembers.add(node.callee);
          signatures = method.signatures;
          env = method.env;
        } else {
          if (label === 'readln' || label === 'readLine' || label === 'readlnOrNull') {
            this.report(node.callee, `'${label}()' (standard input) is not yet supported in Epik local execution`, 'stdin-io');
          }
          const builtinFns = ownGet(functions, label);
          if (builtinFns) signatures = builtinFns;
        }
      }
    } else if (node.callee.kind === 'member') {
      const member = node.callee;
      label = member.name;
      const type = this.infer(member.object, scope, { ...ctx, inExpression: true });
      safe = member.safe && type.endsWith('?');
      if (type !== UNKNOWN) {
        const binding = this.memberBinding(type, member.name, scope);
        if (binding?.signature) { this.bindingType(binding); signatures = [binding.signature]; }
        else if (binding) {
          const fn = functionParts(this.bindingType(binding));
          if (fn) signatures = [sig(fn.params, fn.result)];
        }
        else { const method = this.method(member.safe ? nonNull(type) : type, member.name); signatures = method?.signatures; env = method?.env ?? env; }
        if (['run', 'apply'].includes(member.name)) lambdaReceiver = member.safe ? nonNull(type) : type;
      }
      this.types.set(member, this.inferMember(member, scope, ctx));
    }
    if (!signatures) {
      const callee = this.infer(node.callee, scope, { ...ctx, inExpression: true }), parsed = functionParts(callee);
      if (parsed) {
        signatures = [sig(parsed.params, parsed.result)];
      } else {
        node.args.forEach(arg => this.infer(arg.value, scope, { ...ctx, inExpression: true }));
        if (callee !== UNKNOWN) this.report(node.callee, `Expression of type ${callee} cannot be invoked as a function`);
        return UNKNOWN;
      }
    }
    const rawTypes = node.args.map(arg => arg.value.kind === 'lambda' ? undefined : this.infer(arg.value, scope, { ...ctx, inExpression: true }));
    const indexFor = (signature: Signature, index: number): number => {
      const arg = node.args[index];
      if (arg.name) return signature.names?.indexOf(arg.name) ?? -1;
      if (arg.value.kind === 'lambda' && index === node.args.length - 1 && signature.params.length > node.args.length && functionParts(signature.params[signature.params.length - 1])) return signature.params.length - 1;
      return signature.variadic ? Math.min(index, signature.params.length - 1) : index;
    };
    const score = (signature: Signature) => {
      const used = new Set(node.args.map((_, i) => indexFor(signature, i)));
      let score = signature.params.filter((_, i) => !used.has(i) && !signature.optional?.includes(i) && !signature.variadic).length * 10;
      node.args.forEach((arg, i) => {
        const p = signature.params[indexFor(signature, i)];
        if (!p) score += 10;
        else if (arg.value.kind === 'lambda' ? !functionParts(p) : !compatible(rawTypes[i]!, substitute(p, env), this.supertypes)) score += 1;
      });
      return score;
    };
    const signature = [...signatures].sort((a, b) => score(a) - score(b))[0];
    const fixed = new Set(env.keys());
    signature.generics?.forEach((key, i) => { if (node.typeArgs[i]) { env.set(key, clean(node.typeArgs[i])); fixed.add(key); } });
    if (expected) { bind(signature.result, expected, env); for (const key of env.keys()) fixed.add(key); }
    const inferBinding = (pattern: string, type: string) => {
      const updates = new Map(env);
      bind(pattern, type, updates);
      for (const [key, value] of updates) if (!fixed.has(key)) env.set(key, value);
    };
    node.args.forEach((_, i) => {
      const pattern = signature.params[indexFor(signature, i)];
      if (pattern && rawTypes[i] !== undefined) inferBinding(pattern, rawTypes[i]!);
    });
    const used = new Set<number>();
    node.args.forEach((arg, i) => {
      const index = indexFor(signature, i), pattern = signature.params[index];
      if (!pattern) {
        this.report(arg.value, arg.name ? `Cannot find a parameter with this name: ${arg.name}` : 'Too many arguments');
        if (rawTypes[i] === undefined) this.infer(arg.value, scope, ctx);
        return;
      }
      if (used.has(index) && !signature.variadic) this.report(arg.value, `An argument is already passed for parameter ${signature.names?.[index] ?? index + 1}`);
      used.add(index);
      const target = substitute(pattern, env);
      let resolvedReceiver = lambdaReceiver;
      if (!resolvedReceiver && label) {
        if (label === 'sequence') resolvedReceiver = generic('SequenceScope', env.get('$T') ?? UNKNOWN);
        else if (label === 'flow') resolvedReceiver = generic('FlowCollector', env.get('$T') ?? UNKNOWN);
        else if (label === 'runBlocking' || label === 'coroutineScope') resolvedReceiver = 'CoroutineScope';
        else if (label === 'with') resolvedReceiver = rawTypes[0];
      }
      const actual = rawTypes[i] ?? (arg.value.kind === 'lambda'
        ? this.lambda(arg.value, scope, ctx, target, resolvedReceiver, label)
        : this.infer(arg.value, scope, ctx, target));
      if (arg.value.kind === 'lambda') inferBinding(pattern, actual);
      this.mismatch(arg.value, actual, substitute(pattern, env));
    });
    signature.params.forEach((_, i) => {
      if (!used.has(i) && !signature.optional?.includes(i) && !signature.variadic) this.report(node.callee, `No value passed for parameter ${signature.names?.[i] ?? i + 1}`);
    });
    const result = substitute(signature.result, env).replace(/Unknown\?/g, UNKNOWN);
    if (signature.names) this.callParamNames.set(node, signature.names);
    this.types.set(node.callee, fnType(signature.params.map(p => substitute(p, env)), result));
    return safe ? nullable(result) : result;
  }
  private lambda(node: Extract<Node, { kind: 'lambda' }>, parent: Scope, ctx: Context, expected?: string, receiver?: string, label?: string): string {
    const target = expected && functionParts(expected), scope = this.scope(parent, node.body);
    scope.receiver = receiver;
    const params = node.params.map((param, i) => param.type === UNKNOWN ? target ? target.params[i] ?? UNKNOWN : UNKNOWN : clean(param.type));
    if (node.params.length) node.params.forEach((param, i) => this.add(scope, param.name, params[i], true, 'parameter', param));
    else if (target && target.params.length === 1) { params.push(target.params[0]); this.add(scope, 'it', target.params[0], true, 'parameter', { start: node.start, end: node.start + 1 }); }
    const resultExpected = target ? target.result : undefined;
    const bodyType = this.infer(node.body, scope, { ...ctx, inExpression: false, inLambda: true, lambdaReturnType: resultExpected, lambdaLabel: label }, resultExpected);
    // Kotlin coerces the last expression to Unit for a Unit-returning lambda.
    if (resultExpected !== 'Unit') this.mismatch(this.lastExpression(node.body), bodyType, resultExpected);
    const result = fnType(params, resultExpected === 'Unit' ? 'Unit' : bodyType);
    this.types.set(node, result);
    return result;
  }
  private lastExpression(node: Node): Node { return node.kind === 'block' && node.statements.length ? this.lastExpression(node.statements[node.statements.length - 1]) : node; }
  private destructured(type: string, index: number, count: number, scope: Scope, isDestructured = count > 1, span?: Span): string {
    if (!isDestructured) return type;
    if (type === UNKNOWN) return UNKNOWN;
    const comp = this.memberBinding(type, `component${index + 1}`, scope);
    if (comp) return functionParts(this.bindingType(comp))?.result ?? UNKNOWN;
    const { base, args } = typeParts(type);
    if (base === 'IndexedValue') return index === 0 ? 'Int' : args[0] ?? UNKNOWN;
    if (base === 'Entry' || base === 'Pair' || base === 'Triple') {
      if (index < args.length && (base !== 'Entry' || index < 2)) return args[index] ?? UNKNOWN;
    }
    if (base === 'MatchResult.Destructured') return 'String';
    if (['List', 'MutableList', 'ArrayList', 'Array', 'IntArray', 'LongArray', 'DoubleArray', 'FloatArray', 'CharArray', 'BooleanArray', 'ByteArray', 'ShortArray'].includes(base)) {
      if (index < 5) return elementType(type);
    }
    if (span) {
      this.report(span, `Destructuring declaration initializer of type ${type} must have a 'component${index + 1}()' function`);
    }
    return UNKNOWN;
  }
  private isKnownType(type: string, scope: Scope): boolean {
    const plain = nonNull(type);
    const { base } = typeParts(plain);
    if (['Any', 'Nothing', 'Unit', 'String', 'CharSequence', 'Char', 'Boolean', 'Int', 'Byte', 'Short', 'Double', 'Float', 'Number', 'Long', 'Array', 'IntArray', 'LongArray', 'CharArray', 'BooleanArray', 'ByteArray', 'ShortArray', 'FloatArray', 'DoubleArray', 'Sequence', 'Iterable', 'Collection', 'MutableCollection', 'List', 'MutableList', 'Set', 'MutableSet', 'Map', 'MutableMap', 'ArrayList', 'HashMap', 'HashSet', 'LinkedHashMap', 'LinkedHashSet', 'ArrayDeque', 'Pair', 'Triple', 'Regex', 'RegexOption', 'StringBuilder', 'IntRange', 'LongRange', 'CharRange', 'PriorityQueue', 'TreeMap', 'TreeSet', 'Comparable', 'Entry', 'Map.Entry', 'IndexedValue', 'MatchResult', 'Job', 'Deferred', 'Flow', 'Mutex', 'Throwable', 'Error', 'Exception', 'RuntimeException', 'IllegalArgumentException', 'IllegalStateException', 'UnsupportedOperationException', 'IndexOutOfBoundsException', 'NoSuchElementException', 'NullPointerException', 'ArithmeticException', 'ClassCastException', 'AssertionError', 'NumberFormatException', 'NotImplementedError'].includes(base)) return true;
    return this.classBinding(base, scope) !== undefined;
  }
  private writable(node: Node, scope: Scope) {
    let binding: Binding | undefined;
    if (node.kind === 'identifier') binding = this.lookup(scope, node.name);
    if (node.kind === 'member') binding = this.memberBinding(this.types.get(node.object) ?? UNKNOWN, node.name, scope);
    if (binding?.info.isVal) this.report(node.kind === 'member' ? this.memberSpan(node) : node, 'Val cannot be reassigned');
    if (node.kind !== 'identifier' && node.kind !== 'member' && node.kind !== 'index') this.report(node, 'Variable expected');
  }
  private arithmetic(op: string, left: string, right: string): string {
    if (left === UNKNOWN || right === UNKNOWN) return UNKNOWN;
    if (op === '+' && (left === 'String' || right === 'String')) return 'String';
    if (left === 'Char' && right === 'Char' && op === '-') return 'Int';
    if (left === 'Char' && right === 'Int' && ['+', '-'].includes(op)) return 'Char';
    if (numbers.has(left) && numbers.has(right)) return ['Double', 'Float', 'Long', 'Int'].find(t => t === left || t === right) ?? 'Int';
    if (['+', '-'].includes(op) && elementType(left) !== UNKNOWN) return generic('List', elementType(left));
    return UNKNOWN;
  }
  private branchScope(scope: Scope, body: Node, condition?: Node, truth = true): Scope {
    const branch = this.scope(scope, body);
    if (condition) this.refine(branch, condition, truth);
    return branch;
  }
  private refine(scope: Scope, condition: Node, truth: boolean) {
    if (condition.kind === 'unary' && condition.op === '!') { this.refine(scope, condition.operand, !truth); return; }
    if (condition.kind !== 'binary') return;
    if ((condition.op === '&&' && truth) || (condition.op === '||' && !truth)) { this.refine(scope, condition.left, truth); this.refine(scope, condition.right, truth); }
    if (['!=', '==', '!==', '==='].includes(condition.op)) {
      const identifier = condition.left.kind === 'identifier' ? condition.left : condition.right.kind === 'identifier' ? condition.right : undefined;
      const value = identifier === condition.left ? condition.right : condition.left;
      if (identifier && value.kind === 'literal' && value.literalType === 'Nothing?' && (condition.op.startsWith('!') === truth)) {
        const binding = this.lookup(scope, identifier.name);
        if (binding) scope.refinements.set(identifier.name, nonNull(binding.info.type));
      }
    }
    if (((condition.op === 'is' && truth) || (condition.op === '!is' && !truth)) && condition.left.kind === 'identifier' && condition.right.kind === 'identifier') scope.refinements.set(condition.left.name, clean(condition.right.name));
  }
  private infer(node: Node, scope: Scope, ctx: Context, expected?: string): string {
    const cached = this.types.get(node);
    if (cached !== undefined) return cached;
    let result: string = UNKNOWN;
    switch (node.kind) {
      case 'literal': result = node.literalType; break;
      case 'identifier': {
        const binding = this.lookup(scope, node.name);
        if (binding) result = this.refined(scope, node.name) ?? this.bindingType(binding);
        else if (node.name === 'this') result = this.receiver(scope) ?? UNKNOWN;
        else {
          const builtinFns = ownGet(functions, node.name);
          if (builtinFns) { const signature = builtinFns[0]; result = fnType(signature.params, signature.result); }
          else if (numbers.has(node.name) || ['Char', 'Boolean', 'String'].includes(node.name)) result = `${node.name}.Companion`;
          else if (node.name === 'Math') result = 'Math.Companion';
          else {
            const receiver = this.receiver(scope);
            const property = receiver && this.property(receiver, node.name, scope);
            const method = receiver && this.method(receiver, node.name);
            if (property) { this.implicitMembers.add(node); result = property; }
            else if (method) { this.implicitMembers.add(node); result = fnType(method.signatures[0].params.map(p => substitute(p, method.env)), substitute(method.signatures[0].result, method.env)); }
            else this.report(node, `Unresolved reference: ${node.name}`);
          }
        }
        break;
      }
      case 'template': node.parts.forEach(part => { if (typeof part !== 'string') this.infer(part, scope, { ...ctx, inExpression: true }); }); result = 'String'; break;
      case 'block': result = this.statements(node.statements, this.scope(scope, node), ctx, expected); break;
      case 'variable': {
        const declared = node.declaredType ? clean(node.declaredType) : undefined;
        const actual = node.init ? this.infer(node.init, scope, { ...ctx, inExpression: true }, declared) : UNKNOWN;
        if (node.init) this.mismatch(node.init, actual, declared);
        const isDestr = !!node.destructured || node.names.length > 1;
        node.names.forEach((name, i) => {
          const type = declared ?? this.destructured(actual, i, node.names.length, scope, isDestr, node.init ?? node);
          const existing = scope.bindings.get(name);
          if (existing?.declaration === node) existing.info.type = type;
          else this.add(scope, name, type, !node.mutable, 'variable', node, node);
        });
        result = 'Unit'; break;
      }
      case 'function': this.prepare([node], scope); this.checkFunction(this.declarations.get(node)!); result = this.declarations.get(node)!.info.type; break;
      case 'class': this.prepare([node], scope); this.checkClass(this.declarations.get(node)!); result = node.name; break;
      case 'member': result = this.inferMember(node, scope, ctx); break;
      case 'call': result = this.call(node, scope, ctx, expected); break;
      case 'index': {
        const object = this.infer(node.object, scope, ctx), { base, args } = typeParts(object);
        this.dereference(node.object, object);
        const indexType = this.infer(node.index, scope, ctx);
        this.mismatch(node.index, indexType, mapBases.has(base) ? args[0] ?? UNKNOWN : object === UNKNOWN ? UNKNOWN : 'Int');
        result = mapBases.has(base) ? nullable(args[1] ?? UNKNOWN) : elementType(object);
        break;
      }
      case 'unary': {
        if (node.op === 'is' || node.op === '!is') {
          const type = node.operand.kind === 'identifier' ? clean(node.operand.name) : UNKNOWN;
          const parts = typeParts(type);
          if (parts.args.some(a => a !== '*')) {
            this.report(node.operand, `Cannot check for instance of erased type: ${type}`);
          } else if (type !== UNKNOWN && !this.isKnownType(type, scope)) {
            if (unsupportedStdlibTypes.has(parts.base)) {
              this.report(node.operand, `Type '${type}' is not yet supported in Epik local execution`, 'unsupported-stdlib-type');
            } else {
              this.report(node.operand, `Unresolved type: ${type}`);
            }
          }
          this.types.set(node.operand, type); result = 'Boolean'; break;
        }
        const operand = this.infer(node.operand, scope, { ...ctx, inExpression: true });
        if (node.op === '++' || node.op === '--') { this.writable(node.operand, scope); this.dereference(node.operand, operand); }
        if (node.op === '!') { this.mismatch(node.operand, operand, 'Boolean'); result = 'Boolean'; }
        else if (node.op === '!!') result = nonNull(operand);
        else if (node.op === 'in' || node.op === '!in') result = 'Boolean';
        else result = operand;
        break;
      }
      case 'binary': {
        const exprCtx = { ...ctx, inExpression: true };
        const left = this.infer(node.left, scope, exprCtx);
        if (['is', '!is', 'as'].includes(node.op)) {
          const type = node.right.kind === 'identifier' ? clean(node.right.name) : UNKNOWN;
          const parts = typeParts(type);
          if (node.op !== 'as' && parts.args.some(a => a !== '*')) {
            this.report(node.right, `Cannot check for instance of erased type: ${type}`);
          } else if (node.op === 'as' && parts.base === 'Array' && parts.args.some(a => a !== '*')) {
            this.report(node.right, `Reified generic array cast 'as ${type}' is not yet supported in Epik local execution`, 'reified-array-cast');
          } else if (type !== UNKNOWN && !this.isKnownType(type, scope)) {
            if (unsupportedStdlibTypes.has(parts.base)) {
              this.report(node.right, `Type '${type}' is not yet supported in Epik local execution`, 'unsupported-stdlib-type');
            } else {
              this.report(node.right, `Unresolved type: ${type}`);
            }
          }
          this.types.set(node.right, type); result = node.op === 'as' ? type : 'Boolean'; break;
        }
        const assignment = ['=', '+=', '-=', '*=', '/=', '%='].includes(node.op);
        let target = left;
        if (assignment && node.left.kind === 'index') {
          const { base, args } = typeParts(this.types.get(node.left.object) ?? UNKNOWN);
          if (mapBases.has(base)) target = args[1] ?? UNKNOWN;
        }
        const rightScope = node.op === '&&' || node.op === '||' ? this.branchScope(scope, node.right, node.left, node.op === '&&') : scope;
        const right = this.infer(node.right, rightScope, assignment ? { ...ctx, inExpression: true } : exprCtx, assignment ? target : expected);
        if (assignment) {
          this.writable(node.left, scope);
          this.mismatch(node.right, node.op === '=' ? right : this.arithmetic(node.op[0], left, right), target);
          result = 'Unit';
        } else if (['&&', '||'].includes(node.op)) {
          this.mismatch(node.left, left, 'Boolean'); this.mismatch(node.right, right, 'Boolean'); result = 'Boolean';
        } else if (['==', '!=', '===', '!==', '<', '>', '<=', '>=', 'in', '!in'].includes(node.op)) result = 'Boolean';
        else if (node.op === '?:') result = common(nonNull(left), right);
        else if (node.op === 'to') result = generic('Pair', left, right);
        else if (['..', '..<', 'until', 'downTo'].includes(node.op)) {
          const validRangeEnd = (t: string) => t === UNKNOWN || ['Int', 'Long', 'Char', 'Byte', 'Short'].includes(nonNull(t));
          if (!validRangeEnd(left) || !validRangeEnd(right)) {
            if (nonNull(left) === nonNull(right) || (numbers.has(nonNull(left)) && numbers.has(nonNull(right)))) {
              this.report(node, `Range operator '${node.op}' on '${left}..${right}' is not yet supported in Epik local execution`, 'comparable-range');
            } else {
              this.report(node, `Range operator '${node.op}' cannot be applied to '${left}' and '${right}'`);
            }
            result = UNKNOWN;
          } else {
            result = left === UNKNOWN || right === UNKNOWN ? UNKNOWN : `${left === 'Char' ? 'Char' : left === 'Long' || right === 'Long' ? 'Long' : 'Int'}Range`;
          }
        }
        else if (node.op === 'step') result = left;
        else if (['and', 'or', 'xor', 'shl', 'shr', 'ushr'].includes(node.op)) result = left;
        else { this.dereference(node.left, left); this.dereference(node.right, right); result = this.arithmetic(node.op, nonNull(left), nonNull(right)); }
        break;
      }
      case 'lambda': result = this.lambda(node, scope, ctx, expected); break;
      case 'if': {
        this.mismatch(node.condition, this.infer(node.condition, scope, { ...ctx, inExpression: true }), 'Boolean');
        const then = this.infer(node.then, this.branchScope(scope, node.then, node.condition), ctx, expected);
        const otherwise = node.otherwise ? this.infer(node.otherwise, this.branchScope(scope, node.otherwise, node.condition, false), ctx, expected) : 'Unit';
        result = common(then, otherwise); break;
      }
      case 'when': {
        const baseSubjectType = node.subject ? this.infer(node.subject, scope, { ...ctx, inExpression: true }) : undefined;
        let subjectScope = scope;
        result = 'Nothing';
        for (const branch of node.branches) {
          if (node.subject) {
            this.whenBranchSubjectTypes.set(
              branch,
              node.subject.kind === 'identifier'
                ? this.refined(subjectScope, node.subject.name) ?? baseSubjectType ?? UNKNOWN
                : baseSubjectType ?? UNKNOWN,
            );
          }
          const inner = this.scope(subjectScope, branch.body);
          for (const condition of branch.conditions) {
            const type = this.infer(condition, subjectScope, { ...ctx, inExpression: true });
            if (!node.subject) this.mismatch(condition, type, 'Boolean');
          }
          if (branch.conditions.length === 1) {
            const condition = branch.conditions[0];
            if (!node.subject) this.refine(inner, condition, true);
            else if (node.subject.kind === 'identifier' && condition.kind === 'unary' && condition.op === 'is' && condition.operand.kind === 'identifier') {
              inner.refinements.set(node.subject.name, clean(condition.operand.name));
            } else if (node.subject.kind === 'identifier' && condition.kind === 'unary' && condition.op === '!is' && condition.operand.kind === 'identifier') {
              const excluded = this.scope(subjectScope, branch.body);
              excluded.refinements.set(node.subject.name, clean(condition.operand.name));
              subjectScope = excluded;
            }
          }
          result = common(result, this.infer(branch.body, inner, ctx, expected));
        }
        if (!this.exhaustive(node)) result = common(result, 'Unit');
        break;
      }
      case 'for': {
        const iterable = this.infer(node.iterable, scope, { ...ctx, inExpression: true }), inner = this.scope(scope, node.body), item = elementType(iterable);
        this.dereference(node.iterable, iterable);
        const isDestr = !!node.destructured || node.names.length > 1;
        node.names.forEach((name, i) => this.add(inner, name, this.destructured(item, i, node.names.length, scope, isDestr, node.iterable), true, 'variable', { start: node.start, end: node.iterable.start }));
        this.infer(node.body, inner, { ...ctx, inExpression: false, inLambda: false }); result = 'Unit'; break;
      }
      case 'while': this.mismatch(node.condition, this.infer(node.condition, scope, { ...ctx, inExpression: true }), 'Boolean'); this.infer(node.body, this.branchScope(scope, node.body, node.condition), { ...ctx, inExpression: false, inLambda: false }); result = 'Unit'; break;
      case 'return': {
        if (!node.label && ctx.inLambda) {
          if (ctx.lambdaLabel) {
            this.report(node, "Non-local 'return' inside a lambda is not yet supported in Epik local execution", 'non-local-return');
          } else {
            this.report(node, "'return' is not allowed here");
          }
        } else if (ctx.inExpression) {
          this.report(node, "'return' inside an expression is not yet supported in Epik local execution", 'return-in-expression');
        }
        const target = node.label ? ctx.lambdaReturnType : ctx.returnType;
        const actual = node.value ? this.infer(node.value, scope, { ...ctx, inExpression: true }, target) : 'Unit';
        this.mismatch(node.value ?? node, actual, target);
        result = 'Nothing'; break;
      }
      case 'throw': this.infer(node.value, scope, { ...ctx, inExpression: true }); result = 'Nothing'; break;
      case 'break': case 'continue':
        if (ctx.inLambda) {
          if (ctx.lambdaLabel) {
            this.report(node, `'${node.kind}' inside a lambda across loop boundaries is not yet supported in Epik local execution`, 'non-local-break-continue');
          } else {
            this.report(node, `'${node.kind}' is only allowed inside a loop`);
          }
        } else if (ctx.inExpression) {
          this.report(node, `'${node.kind}' inside an expression is not yet supported in Epik local execution`, 'jump-in-expression');
        }
        result = 'Nothing'; break;
      case 'try': {
        result = this.infer(node.body, scope, ctx, expected);
        for (const clause of node.catches) {
          const inner = this.scope(scope, clause.body);
          const catchType = clean(clause.param.type);
          if (!this.isKnownType(catchType, scope)) {
            const catchBase = typeParts(nonNull(catchType)).base;
            if (unsupportedStdlibTypes.has(catchBase)) {
              this.report(clause.param, `Exception type '${clause.param.type}' is not yet supported in Epik local execution`, 'unsupported-stdlib-type');
            } else {
              this.report(clause.param, `Unresolved exception type: ${clause.param.type}`);
            }
          }
          this.add(inner, clause.param.name, catchType, true, 'parameter', clause.param);
          result = common(result, this.infer(clause.body, inner, ctx, expected));
        }
        if (node.finallyBody) this.infer(node.finallyBody, scope, ctx);
        break;
      }
    }
    this.types.set(node, result);
    return result;
  }
  private exhaustive(node: Extract<Node, { kind: 'when' }>): boolean {
    if (node.branches.some(branch => branch.conditions.length === 0)) return true;
    const conditions = node.branches.flatMap(branch => branch.conditions);
    if (!node.subject) return conditions.some(condition => condition.kind === 'literal' && condition.value === 'true');
    const type = this.types.get(node.subject);
    if (type === 'Boolean') return ['true', 'false'].every(value => conditions.some(condition => condition.kind === 'literal' && condition.value === value));
    return false;
  }
  private terminates(node: Node): boolean {
    switch (node.kind) {
      case 'return': case 'throw': return true;
      case 'call': return this.types.get(node) === 'Nothing';
      case 'block': return node.statements.some(statement => this.terminates(statement));
      case 'if': return !!node.otherwise && this.terminates(node.then) && this.terminates(node.otherwise);
      case 'when': return this.exhaustive(node) && node.branches.every(branch => this.terminates(branch.body));
      case 'try': return !!node.finallyBody && this.terminates(node.finallyBody) || this.terminates(node.body) && node.catches.every(clause => this.terminates(clause.body));
      case 'while': return node.condition.kind === 'literal' && node.condition.value === 'true' && !this.hasBreak(node.body);
      default: return false;
    }
  }
  private hasBreak(node: Node): boolean {
    if (node.kind === 'break') return true;
    if (node.kind === 'block') return node.statements.some(child => this.hasBreak(child));
    if (node.kind === 'if') return this.hasBreak(node.then) || !!node.otherwise && this.hasBreak(node.otherwise);
    if (node.kind === 'when') return node.branches.some(branch => this.hasBreak(branch.body));
    if (node.kind === 'try') return this.hasBreak(node.body) || node.catches.some(clause => this.hasBreak(clause.body)) || !!node.finallyBody && this.hasBreak(node.finallyBody);
    return false;
  }
}

export function analyzeProgram(program: Program): AnalysisResult { return new Analyzer(program).run(); }
export function analyzeKotlin(code: string): AnalysisResult { return analyzeProgram(parseKotlin(code)); }
