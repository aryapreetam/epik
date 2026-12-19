import { diagnostic, type Argument, type CompilerDiagnostic, type ForIteratorOps, type InheritedBridge, type Node, type Parameter, type Program, type ResolvedExtensionCall, type Span, type VarargCallInfo } from './ast.js';
import { parseKotlin } from './parser.js';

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
  extImplicitMembers?: Set<Node>;
  implicitMemberDepths?: Map<Node, number>;
  companionImplicitMembers?: Set<Node>;
  callParamNames: Map<Node, string[]>;
  callCtorIndices?: Map<Node, number>;
  inheritedDefaults?: Map<Node, (Node | undefined)[]>;
  inheritedBridges?: Map<Node, InheritedBridge[]>;
  privateTargets?: Map<Node, Node>;
  whenBranchSubjectTypes?: Map<object, string>;
  resolvedExtensions?: Map<Node, ResolvedExtensionCall>;
  varargCalls?: Map<Node, VarargCallInfo>;
  assignOpNodes?: Map<Node, string>;
  invokeCalls?: Set<Node>;
  inlineLambdaArgs?: Set<Node>;
  erasedCastTargets?: Map<Node, string>;
  indexSetExtensions?: Map<Node, ResolvedExtensionCall>;
  indexSetOverloads?: Map<Node, string>;
  forIteratorOps?: Map<Node, ForIteratorOps>;
  overloadKeys?: Map<Node, string>;
  resolvedOverloads?: Map<Node, string>;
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
  overloads?: Binding[];
  constructors?: Signature[];
  companion?: Binding;
  members?: Scope;
  state?: 'checking' | 'done';
}
interface Scope extends Span {
  parent?: Scope;
  bindings: Map<string, Binding>;
  refinements: Map<string, string>;
  extensions?: Map<string, Binding[]>;
  typeParams?: Set<string>;
  typeParamBounds?: Map<string, string>;
  receiver?: string;
  isClassScope?: string;
  isInnerClassScope?: string;
}
interface Signature {
  params: string[];
  result: string;
  names?: string[];
  optional?: number[];
  variadic?: boolean;
  varargIndex?: number;
  varargElement?: string;
  varargArray?: string;
  generics?: string[];
  ctorIndex?: number;
  isInline?: boolean;
  inlineLambdaFlags?: boolean[];
  isOperator?: boolean;
  receiver?: string;
}
interface Context {
  returnType?: string;
  lambdaReturnType?: string;
  lambdaLabel?: string;
  lambdaLabels?: Map<string, string | undefined>;
  lambdaReturns?: string[];
  inInlineLambda?: boolean;
  inAsyncBoundary?: boolean;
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
const inlineLambdaBuilders = new Set([
  'run', 'with', 'let', 'also', 'apply', 'takeIf', 'takeUnless', 'repeat',
  'forEach', 'forEachIndexed', 'map', 'mapIndexed', 'mapNotNull', 'flatMap',
  'filter', 'filterNot', 'filterIndexed', 'any', 'all', 'none', 'count',
  'first', 'firstOrNull', 'last', 'lastOrNull', 'find', 'findLast',
  'onEach', 'onEachIndexed', 'sortedBy', 'sortedByDescending', 'groupBy',
  'associate', 'associateBy', 'associateWith', 'fold', 'reduce', 'sumOf',
]);
const asyncLambdaBuilders = new Set(['runBlocking', 'coroutineScope', 'launch', 'async', 'flow', 'sequence']);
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
const primVarargArrayMap: Record<string, string> = {
  Int: 'IntArray', Long: 'LongArray', Double: 'DoubleArray', Float: 'FloatArray',
  Char: 'CharArray', Boolean: 'BooleanArray', Byte: 'ByteArray', Short: 'ShortArray',
};
function varargArrayType(elemType: string): string {
  const plain = nonNull(elemType);
  return !elemType.endsWith('?') && primVarargArrayMap[plain] ? primVarargArrayMap[plain] : generic('Array', elemType);
}
function parameterizeType(type: string, typeParams?: string[]): string {
  if (!typeParams?.length) return type;
  const set = new Set(typeParams);
  return type.replace(/\b[A-Za-z_]\w*\b/g, id => (set.has(id) ? `$${id}` : id));
}
const binaryOpNames: Record<string, string[]> = {
  '+': ['plus'], '-': ['minus'], '*': ['times'], '/': ['div'], '%': ['rem', 'mod'],
  '..': ['rangeTo'], '..<': ['rangeUntil'],
};
const assignOpNames: Record<string, { assign: string; binary: string }> = {
  '+=': { assign: 'plusAssign', binary: 'plus' },
  '-=': { assign: 'minusAssign', binary: 'minus' },
  '*=': { assign: 'timesAssign', binary: 'times' },
  '/=': { assign: 'divAssign', binary: 'div' },
  '%=': { assign: 'remAssign', binary: 'rem' },
};
const unaryOpNames: Record<string, string> = {
  '+': 'unaryPlus', '-': 'unaryMinus', '!': 'not', '++': 'inc', '--': 'dec',
};
const builtinOpOverrideNames = new Set(['compareTo', 'equals', 'hashCode', 'iterator', 'hasNext', 'next', 'get', 'set', 'contains', 'invoke', 'plus', 'minus', 'times', 'div', 'rem', 'inc', 'dec', 'unaryPlus', 'unaryMinus', 'not', 'rangeTo', 'rangeUntil', 'plusAssign', 'minusAssign', 'timesAssign', 'divAssign', 'remAssign']);
function elementType(type: string): string {
  const { base, args } = typeParts(type);
  if (base === 'String' || base === 'CharSequence') return 'Char';
  if (primitiveArrays.has(base)) return base.slice(0, -5);
  if (base.endsWith('Range') || base.endsWith('Progression')) return base.startsWith('Char') ? 'Char' : base.startsWith('Long') ? 'Long' : 'Int';
  if (mapBases.has(base)) return generic('Entry', args[0] ?? UNKNOWN, args[1] ?? UNKNOWN);
  if (listBases.has(base) || base === 'Array') return args[0] ?? UNKNOWN;
  if (base === 'Iterator' || base === 'MutableIterator') return args[0] ?? UNKNOWN;
  return UNKNOWN;
}
function findSuperSpec(subBase: string, targetBase: string, supertypes?: Map<string, string[]>): string | undefined {
  if (!supertypes) return undefined;
  const visited = new Set<string>();
  const queue = [subBase];
  while (queue.length) {
    const cur = queue.shift()!;
    for (const s of supertypes.get(cur) ?? []) {
      const sp = typeParts(s);
      if (sp.base === targetBase) return s;
      if (!visited.has(sp.base)) { visited.add(sp.base); queue.push(sp.base); }
    }
  }
  return undefined;
}
function compatible(actual: string, expected: string, supertypes?: Map<string, string[]>): boolean {
  if (actual === UNKNOWN || expected === UNKNOWN || expected === '*' || expected.startsWith('$') || actual === 'Nothing') return true;
  if (actual === expected) return true;
  const af = functionParts(actual), ef = functionParts(expected);
  if (af || ef) return !!af && !!ef && af.params.length === ef.params.length && af.params.every((p, i) => compatible(ef.params[i], p, supertypes)) && compatible(af.result, ef.result, supertypes);
  if (actual.endsWith('?') && !expected.endsWith('?')) return false;
  if (actual === 'Nothing?') return expected.endsWith('?');
  const a = typeParts(actual), e = typeParts(expected);
  if (e.base === 'Any' || (e.base === 'Number' && numbers.has(a.base))) return true;
  const matchedSuper = findSuperSpec(a.base, e.base, supertypes);
  const builtinComparable = e.base === 'Comparable' && (numbers.has(a.base) || ['String', 'Char', 'Boolean', 'Long'].includes(a.base));
  const family = !!matchedSuper
    || builtinComparable
    || a.base === e.base
    || (['Iterable', 'Collection'].includes(e.base) && (listBases.has(a.base) || a.base === 'Array' || a.base === 'Iterable' || a.base === 'MutableIterable'))
    || (e.base === 'Iterator' && (a.base === 'Iterator' || a.base === 'MutableIterator'))
    || (['List', 'MutableList'].includes(e.base) && ['List', 'MutableList', 'ArrayList'].includes(a.base))
    || (['Set', 'MutableSet', 'HashSet'].includes(e.base) && ['Set', 'MutableSet', 'HashSet', 'LinkedHashSet'].includes(a.base))
    || (['Map', 'MutableMap', 'HashMap'].includes(e.base) && mapBases.has(a.base))
    || (e.base === 'CharSequence' && a.base === 'String');
  if (!family) return false;
  if (e.args.length === 0) return true;
  const actualArgs = matchedSuper ? typeParts(matchedSuper).args : builtinComparable ? [a.base] : a.args;
  return actualArgs.length === e.args.length && actualArgs.every((t, i) => compatible(t, e.args[i], supertypes));
}
const builtinTypeSupers: Record<string, (args: string[]) => string[]> = {
  MutableList: a => [`List<${a[0] ?? UNKNOWN}>`, `MutableCollection<${a[0] ?? UNKNOWN}>`, `Collection<${a[0] ?? UNKNOWN}>`, `Iterable<${a[0] ?? UNKNOWN}>`],
  ArrayList: a => [`MutableList<${a[0] ?? UNKNOWN}>`, `List<${a[0] ?? UNKNOWN}>`, `MutableCollection<${a[0] ?? UNKNOWN}>`, `Collection<${a[0] ?? UNKNOWN}>`, `Iterable<${a[0] ?? UNKNOWN}>`],
  List: a => [`Collection<${a[0] ?? UNKNOWN}>`, `Iterable<${a[0] ?? UNKNOWN}>`],
  MutableSet: a => [`Set<${a[0] ?? UNKNOWN}>`, `MutableCollection<${a[0] ?? UNKNOWN}>`, `Collection<${a[0] ?? UNKNOWN}>`, `Iterable<${a[0] ?? UNKNOWN}>`],
  HashSet: a => [`MutableSet<${a[0] ?? UNKNOWN}>`, `Set<${a[0] ?? UNKNOWN}>`, `Collection<${a[0] ?? UNKNOWN}>`, `Iterable<${a[0] ?? UNKNOWN}>`],
  LinkedHashSet: a => [`MutableSet<${a[0] ?? UNKNOWN}>`, `Set<${a[0] ?? UNKNOWN}>`, `Collection<${a[0] ?? UNKNOWN}>`, `Iterable<${a[0] ?? UNKNOWN}>`],
  Set: a => [`Collection<${a[0] ?? UNKNOWN}>`, `Iterable<${a[0] ?? UNKNOWN}>`],
  Iterable: () => [],
  MutableIterable: a => [`Iterable<${a[0] ?? UNKNOWN}>`],
  Iterator: () => [],
  MutableIterator: a => [`Iterator<${a[0] ?? UNKNOWN}>`],
  Collection: a => [`Iterable<${a[0] ?? UNKNOWN}>`],
  MutableCollection: a => [`Collection<${a[0] ?? UNKNOWN}>`, `Iterable<${a[0] ?? UNKNOWN}>`],
  ArrayDeque: a => [`MutableCollection<${a[0] ?? UNKNOWN}>`, `Collection<${a[0] ?? UNKNOWN}>`, `Iterable<${a[0] ?? UNKNOWN}>`],
  PriorityQueue: a => [`Collection<${a[0] ?? UNKNOWN}>`, `Iterable<${a[0] ?? UNKNOWN}>`],
  TreeSet: a => [`MutableSet<${a[0] ?? UNKNOWN}>`, `Set<${a[0] ?? UNKNOWN}>`, `Collection<${a[0] ?? UNKNOWN}>`, `Iterable<${a[0] ?? UNKNOWN}>`],
  MutableMap: a => [`Map<${a[0] ?? UNKNOWN},${a[1] ?? UNKNOWN}>`],
  HashMap: a => [`MutableMap<${a[0] ?? UNKNOWN},${a[1] ?? UNKNOWN}>`, `Map<${a[0] ?? UNKNOWN},${a[1] ?? UNKNOWN}>`],
  LinkedHashMap: a => [`MutableMap<${a[0] ?? UNKNOWN},${a[1] ?? UNKNOWN}>`, `Map<${a[0] ?? UNKNOWN},${a[1] ?? UNKNOWN}>`],
  SortedMap: a => [`Map<${a[0] ?? UNKNOWN},${a[1] ?? UNKNOWN}>`],
  TreeMap: a => [`MutableMap<${a[0] ?? UNKNOWN},${a[1] ?? UNKNOWN}>`, `SortedMap<${a[0] ?? UNKNOWN},${a[1] ?? UNKNOWN}>`, `Map<${a[0] ?? UNKNOWN},${a[1] ?? UNKNOWN}>`],
  IntRange: () => ['IntProgression', 'Iterable<Int>'],
  LongRange: () => ['LongProgression', 'Iterable<Long>'],
  CharRange: () => ['CharProgression', 'Iterable<Char>'],
  IntProgression: () => ['Iterable<Int>'],
  LongProgression: () => ['Iterable<Long>'],
  CharProgression: () => ['Iterable<Char>'],
  String: () => ['CharSequence', 'Comparable<String>'],
  Byte: () => ['Number', 'Comparable<Byte>'],
  Short: () => ['Number', 'Comparable<Short>'],
  Int: () => ['Number', 'Comparable<Int>'],
  Long: () => ['Number', 'Comparable<Long>'],
  Float: () => ['Number', 'Comparable<Float>'],
  Double: () => ['Number', 'Comparable<Double>'],
};
function collectAncestors(type: string, supertypes?: Map<string, string[]>): Map<string, { type: string; depth: number }> {
  const out = new Map<string, { type: string; depth: number }>();
  const queue: { type: string; depth: number }[] = [{ type: nonNull(type), depth: 0 }];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    const { base, args } = typeParts(cur.type);
    const prev = out.get(base);
    if (prev && prev.depth <= cur.depth) continue;
    out.set(base, cur);
    const parents = [...(supertypes?.get(base) ?? []), ...(builtinTypeSupers[base]?.(args) ?? [])];
    for (const p of parents) queue.push({ type: clean(p), depth: cur.depth + 1 });
  }
  return out;
}
function common(a: string, b: string, supertypes?: Map<string, string[]>, isInterface?: (base: string) => boolean, seen = new Set<string>()): string {
  if (a === b || b === 'Nothing') return a;
  if (a === 'Nothing') return b;
  if (a === UNKNOWN || b === UNKNOWN) return UNKNOWN;
  if (a === 'Nothing?') return nullable(b);
  if (b === 'Nothing?') return nullable(a);
  const isNullable = a.endsWith('?') || b.endsWith('?');
  const na = nonNull(a), nb = nonNull(b);
  if (na === nb) return isNullable ? nullable(na) : na;
  const pairKey = na < nb ? `${na}|${nb}` : `${nb}|${na}`;
  if (seen.has(pairKey)) return isNullable ? 'Any?' : '*';
  const nextSeen = new Set(seen);
  nextSeen.add(pairKey);
  const ap = typeParts(na), bp = typeParts(nb);
  let result: string | undefined;
  if (ap.base === bp.base && ap.args.length === bp.args.length) {
    result = ap.args.length ? generic(ap.base, ...ap.args.map((t, i) => common(t, bp.args[i], supertypes, isInterface, nextSeen))) : ap.base;
  } else if (supertypes && nb !== 'Any' && compatible(na, nb, supertypes)) {
    result = nb;
  } else if (supertypes && na !== 'Any' && compatible(nb, na, supertypes)) {
    result = na;
  } else if (numbers.has(ap.base) && numbers.has(bp.base)) {
    result = 'Number';
  } else {
    const ancA = collectAncestors(na, supertypes);
    const ancB = collectAncestors(nb, supertypes);
    const shared = [...ancA.keys()].filter(k => k !== 'Any' && ancB.has(k));
    if (shared.length > 0) {
      const ancCache = new Map<string, Map<string, { type: string; depth: number }>>();
      const lowest = shared.filter(k => !shared.some(other => {
        if (other === k) return false;
        let m = ancCache.get(other);
        if (!m) { m = collectAncestors(other, supertypes); ancCache.set(other, m); }
        return m.has(k);
      }));
      const cands = lowest.length ? lowest : shared;
      cands.sort((x, y) => {
        const ix = isInterface?.(x) ? 1 : 0;
        const iy = isInterface?.(y) ? 1 : 0;
        if (ix !== iy) return ix - iy;
        return (ancA.get(x)!.depth + ancB.get(x)!.depth) - (ancA.get(y)!.depth + ancB.get(y)!.depth);
      });
      const best = cands[0];
      const specA = typeParts(ancA.get(best)!.type);
      const specB = typeParts(ancB.get(best)!.type);
      result = specA.args.length > 0 && specA.args.length === specB.args.length
        ? generic(best, ...specA.args.map((t, i) => common(t, specB.args[i], supertypes, isInterface, nextSeen)))
        : best;
    } else {
      result = 'Any';
    }
  }
  return isNullable ? nullable(result) : result;
}
function substitute(type: string, env: Map<string, string>): string {
  return type.replace(/\$[A-Z]\w*/g, key => env.get(key) ?? UNKNOWN);
}
function bind(pattern: string, actual: string, env: Map<string, string>, supertypes?: Map<string, string[]>): void {
  if (actual === UNKNOWN || actual === 'Nothing') return;
  if (/^\$\w+\??$/.test(pattern)) {
    const key = nonNull(pattern), value = pattern.endsWith('?') ? nonNull(actual) : actual;
    env.set(key, env.has(key) ? common(env.get(key)!, value, supertypes) : value);
    return;
  }
  const pf = functionParts(pattern), af = functionParts(actual);
  if (pf && af) { pf.params.forEach((p, i) => bind(p, af.params[i] ?? UNKNOWN, env, supertypes)); bind(pf.result, af.result, env, supertypes); return; }
  const p = typeParts(pattern), a = typeParts(actual);
  const targetSpec = p.base === a.base ? actual : findSuperSpec(a.base, p.base, supertypes);
  const targetArgs = targetSpec ? typeParts(targetSpec).args : a.args;
  p.args.forEach((arg, i) => bind(arg, targetArgs[i] ?? UNKNOWN, env, supertypes));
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
  compareTo: [sig(['String'], 'Int')],
};

class Analyzer {
  private readonly diagnostics: CompilerDiagnostic[];
  private readonly symbols: SymbolInfo[] = [];
  private readonly types = new Map<Node, string>();
  private readonly declarations = new Map<Node, Binding>();
  private readonly emitted = new Set<string>();
  private readonly supertypes = new Map<string, string[]>();
  private readonly implicitMembers = new Set<Node>();
  private readonly extImplicitMembers = new Set<Node>();
  private readonly implicitMemberDepths = new Map<Node, number>();
  private readonly companionImplicitMembers = new Set<Node>();
  private readonly callParamNames = new Map<Node, string[]>();
  private readonly callCtorIndices = new Map<Node, number>();
  private readonly inheritedDefaults = new Map<Node, (Node | undefined)[]>();
  private readonly inheritedBridges = new Map<Node, InheritedBridge[]>();
  private readonly inheritedBridgeBindings = new Map<Node, Map<string, Binding>>();
  private readonly privateTargets = new Map<Node, Node>();
  private readonly classMemberDecls = new Set<Node>();
  private readonly whenBranchSubjectTypes = new Map<object, string>();
  private readonly resolvedExtensions = new Map<Node, ResolvedExtensionCall>();
  private readonly varargCalls = new Map<Node, VarargCallInfo>();
  private readonly assignOpNodes = new Map<Node, string>();
  private readonly invokeCalls = new Set<Node>();
  private readonly inlineLambdaArgs = new Set<Node>();
  private readonly erasedCastTargets = new Map<Node, string>();
  private readonly indexSetExtensions = new Map<Node, ResolvedExtensionCall>();
  private readonly indexSetOverloads = new Map<Node, string>();
  private readonly forIteratorOps = new Map<Node, ForIteratorOps>();
  private readonly overloadKeys = new Map<Node, string>();
  private readonly resolvedOverloads = new Map<Node, string>();
  private readonly classDeclsByQual = new Map<string, { node: ClassNode; scope: Scope }>();
  private readonly directSubclasses = new Map<string, Set<string>>();
  private readonly whenIsTargetTypes = new Map<Node, string>();
  private readonly whenEnumTargets = new Map<Node, { enumType: string; entryName: string }>();
  private hasAnyExtensions = false;
  private readonly qualNames = new Map<Binding, string>();
  private readonly isIfaceName = (base: string) => !!this.classDeclsByQual.get(base)?.node.isInterface;
  private commonType(a: string, b: string) { return common(a, b, this.supertypes, this.isIfaceName); }
  private readonly root: Scope;
  private readonly program: Program;
  constructor(program: Program) {
    this.program = program;
    this.diagnostics = [...program.diagnostics];
    this.root = this.scope(undefined, { start: 0, end: program.source.length });
  }
  run(): AnalysisResult {
    this.statements(this.program.body, this.root, {});
    return {
      diagnostics: this.diagnostics,
      symbols: this.symbols,
      expressionTypes: this.types,
      program: this.program,
      implicitMembers: this.implicitMembers,
      extImplicitMembers: this.extImplicitMembers,
      implicitMemberDepths: this.implicitMemberDepths,
      companionImplicitMembers: this.companionImplicitMembers,
      callParamNames: this.callParamNames,
      callCtorIndices: this.callCtorIndices,
      inheritedDefaults: this.inheritedDefaults,
      inheritedBridges: this.inheritedBridges,
      privateTargets: this.privateTargets,
      whenBranchSubjectTypes: this.whenBranchSubjectTypes,
      resolvedExtensions: this.resolvedExtensions,
      varargCalls: this.varargCalls,
      assignOpNodes: this.assignOpNodes,
      invokeCalls: this.invokeCalls,
      inlineLambdaArgs: this.inlineLambdaArgs,
      erasedCastTargets: this.erasedCastTargets,
      indexSetExtensions: this.indexSetExtensions,
      indexSetOverloads: this.indexSetOverloads,
      forIteratorOps: this.forIteratorOps,
      overloadKeys: this.overloadKeys,
      resolvedOverloads: this.resolvedOverloads,
    };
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
  private signature(params: Parameter[], result: string, typeParams?: string[], extra: Partial<Signature> = {}): Signature {
    const varargIndex = params.findIndex(p => p.vararg);
    const paramTypes = params.map(p => {
      const t = parameterizeType(clean(p.type), typeParams);
      return p.vararg ? varargArrayType(t) : t;
    });
    const varargElement = varargIndex >= 0 ? parameterizeType(clean(params[varargIndex].type), typeParams) : undefined;
    const varargArray = varargElement ? varargArrayType(varargElement) : undefined;
    return sig(paramTypes, parameterizeType(result, typeParams), {
      names: params.map(p => p.name),
      optional: params.flatMap((p, i) => p.defaultValue ? [i] : []),
      ...(typeParams?.length ? { generics: typeParams.map(t => `$${t}`) } : {}),
      ...(varargIndex >= 0 ? { varargIndex, varargElement, varargArray } : {}),
      ...extra,
    });
  }
  private prepare(nodes: Node[], scope: Scope, ownerName?: string) {
    for (const node of nodes) {
      if (this.declarations.has(node)) continue;
      if (node.kind === 'function') {
        const result = node.returnType ? clean(node.returnType) : node.expressionBody ? UNKNOWN : 'Unit';
        const signature = this.signature(node.params, result, node.typeParams, {
          isInline: node.isInline,
          inlineLambdaFlags: node.params.map(p => !!node.isInline && !p.noinline && !p.crossinline),
          isOperator: node.isOperator,
          receiver: node.receiver ? parameterizeType(clean(node.receiver), node.typeParams) : undefined,
        });
        if (node.receiver) {
          this.hasAnyExtensions = true;
          const info: SymbolInfo = {
            name: node.name,
            type: fnType(signature.params, signature.result),
            isVal: true,
            kind: 'function',
            ...this.nameSpan(node, node.name),
            scopeStart: scope.start,
            scopeEnd: scope.end,
          };
          const binding: Binding = { info, scope, signature, declaration: node };
          this.symbols.push(info);
          if (!scope.extensions) scope.extensions = new Map();
          const list = scope.extensions.get(node.name) ?? [];
          list.push(binding);
          scope.extensions.set(node.name, list);
          this.declarations.set(node, binding);
        } else {
          const existing = scope.bindings.get(node.name);
          if (existing?.declaration?.kind === 'function' && !(existing.declaration as FunctionNode).receiver) {
            const info: SymbolInfo = {
              name: node.name,
              type: fnType(signature.params, signature.result),
              isVal: true,
              kind: 'function',
              ...this.nameSpan(node, node.name),
              scopeStart: scope.start,
              scopeEnd: scope.end,
            };
            const binding: Binding = { info, scope, signature, declaration: node };
            this.symbols.push(info);
            existing.overloads ??= [existing];
            existing.overloads.push(binding);
            const sigSuffix = node.params.map(p => clean(p.type).replace(/\?/g, '_q').replace(/[^A-Za-z0-9_]/g, '_')).join('$');
            this.overloadKeys.set(node, `${node.name}$ov$${sigSuffix}`);
            this.declarations.set(node, binding);
          } else {
            const binding = this.add(scope, node.name, fnType(signature.params, signature.result), true, 'function', node, node);
            binding.signature = signature;
            this.declarations.set(node, binding);
          }
        }
      } else if (node.kind === 'class') {
        const qualName = ownerName ? `${ownerName}.${node.name}` : node.name;
        if (node.bases.length) {
          this.supertypes.set(qualName, node.bases.map(b => clean(b.type)));
        }
        const binding = this.add(scope, node.name, qualName, true, 'class', node, node);
        this.qualNames.set(binding, qualName);
        if (!node.object && !node.isInterface) {
          const ctors = node.members.filter((m): m is Extract<Node, { kind: 'constructor' }> => m.kind === 'constructor');
          const sigs: Signature[] = [];
          if (node.params.length > 0 || ctors.length === 0) sigs.push(this.signature(node.params, qualName));
          ctors.forEach((c, idx) => {
            sigs.push(this.signature(c.params, qualName, undefined, { ctorIndex: idx }));
          });
          binding.constructors = sigs;
          binding.signature = sigs[0];
        }
        this.declarations.set(node, binding);
        const members = this.scope(scope, node);
        members.receiver = qualName;
        members.isClassScope = qualName;
        if (node.isInner) members.isInnerClassScope = qualName;
        binding.members = members;
        for (const param of node.params) {
          const pType = param.vararg ? varargArrayType(clean(param.type)) : clean(param.type);
          this.add(members, param.name, pType, param.property !== 'var', param.property ? 'variable' : 'parameter', param);
        }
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
        for (const member of node.members) {
          if (member.kind === 'class' && member.isCompanion) binding.companion = this.declarations.get(member);
          if (member.kind === 'function') this.classMemberDecls.add(member);
          if (member.kind === 'variable') {
            this.classMemberDecls.add(member);
            for (const name of member.names) this.add(members, name, member.declaredType ? clean(member.declaredType) : UNKNOWN, !member.mutable, 'variable', member, member);
          }
        }
      }
    }
    this.linkClassHierarchies(nodes, scope);
  }
  private lookupClassInScopeOnly(typeName: string, scope: Scope): Binding | undefined {
    const baseName = typeParts(typeName).base.replace(/\.\$(?:Static|Super)$/, '');
    if (baseName.includes('.')) {
      const parts = baseName.split('.');
      let cur = this.lookup(scope, parts[0]);
      for (let i = 1; i < parts.length && cur; i++) cur = cur.members?.bindings.get(parts[i]);
      return cur?.info.kind === 'class' ? cur : undefined;
    }
    const b = this.lookup(scope, baseName);
    return b?.info.kind === 'class' ? b : undefined;
  }
  private linkClassHierarchies(nodes: Node[], scope: Scope) {
    for (const node of nodes) {
      if (node.kind !== 'class') continue;
      const binding = this.declarations.get(node);
      if (!binding) continue;
      const qualName = this.qualNames.get(binding) ?? node.name;
      const memberScope = binding.members ?? scope;
      this.classDeclsByQual.set(qualName, { node, scope: memberScope });
      if (node.bases.length) {
        const canonSupers: string[] = [];
        for (const b of node.bases) {
          const cleaned = clean(b.type);
          const { base, args } = typeParts(cleaned);
          const target = this.lookupClassInScopeOnly(base, memberScope);
          const canonBase = target ? (this.qualNames.get(target) ?? base) : base;
          canonSupers.push(args.length ? generic(canonBase, ...args) : canonBase);
          let subs = this.directSubclasses.get(canonBase);
          if (!subs) { subs = new Set(); this.directSubclasses.set(canonBase, subs); }
          subs.add(qualName);
        }
        this.supertypes.set(qualName, canonSupers);
      }
      this.linkClassHierarchies(node.members, memberScope);
    }
  }
  private applyPostGuard(node: Node, scope: Scope) {
    if (node.kind === 'if') {
      const thenExits = this.exitsBlock(node.then);
      const elseExits = node.otherwise ? this.exitsBlock(node.otherwise) : false;
      if (thenExits && !elseExits) this.refine(scope, node.condition, false);
      else if (!thenExits && elseExits) this.refine(scope, node.condition, true);
      return;
    }
    if (node.kind === 'binary' && node.op === '?:' && node.left.kind === 'identifier' && this.exitsBlock(node.right)) {
      const binding = this.lookup(scope, node.left.name);
      if (binding) {
        const curType = this.refined(scope, node.left.name) ?? this.bindingType(binding);
        scope.refinements.set(node.left.name, nonNull(curType));
      }
      return;
    }
    if (node.kind === 'variable' && node.init?.kind === 'binary' && node.init.op === '?:' && node.init.left.kind === 'identifier' && this.exitsBlock(node.init.right)) {
      const binding = this.lookup(scope, node.init.left.name);
      if (binding) {
        const curType = this.refined(scope, node.init.left.name) ?? this.bindingType(binding);
        scope.refinements.set(node.init.left.name, nonNull(curType));
      }
      return;
    }
    if (node.kind === 'when') {
      const hasElse = node.branches.some(b => b.conditions.length === 0);
      if (!hasElse && !node.subject) {
        for (const b of node.branches) {
          if (b.conditions.length === 1 && this.exitsBlock(b.body)) this.refine(scope, b.conditions[0], false);
        }
      } else if (node.subject?.kind === 'identifier') {
        const name = node.subject.name;
        const binding = this.lookup(scope, name);
        if (binding) {
          for (const b of node.branches) {
            if (b.conditions.length === 1 && this.exitsBlock(b.body)) {
              const cond = b.conditions[0];
              if (cond.kind === 'literal' && cond.literalType === 'Nothing?') {
                const curType = this.refined(scope, name) ?? this.bindingType(binding);
                scope.refinements.set(name, nonNull(curType));
              } else if (cond.kind === 'unary' && cond.op === '!is' && cond.operand.kind === 'identifier') {
                scope.refinements.set(name, clean(cond.operand.name));
              }
            }
          }
        }
      }
    }
  }
  private collectReassigned(node: Node, out = new Set<string>()): Set<string> {
    if (node.kind === 'binary' && ['=', '+=', '-=', '*=', '/=', '%='].includes(node.op) && node.left.kind === 'identifier') {
      out.add(node.left.name);
    } else if (node.kind === 'unary' && (node.op === '++' || node.op === '--') && node.operand.kind === 'identifier') {
      out.add(node.operand.name);
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(item => { if (item && typeof item === 'object' && 'kind' in item) this.collectReassigned(item as Node, out); });
      else if (v && typeof v === 'object' && 'kind' in v) this.collectReassigned(v as Node, out);
    }
    return out;
  }
  private statements(nodes: Node[], scope: Scope, ctx: Context, expected?: string, ownerName?: string): string {
    this.prepare(nodes, scope, ownerName);
    let result = 'Unit';
    nodes.forEach((node, i) => {
      if (node.kind !== 'function' && node.kind !== 'class') {
        result = this.infer(node, scope, ctx, i === nodes.length - 1 ? expected : undefined);
        if (['if', 'when', 'for', 'while', 'try', 'block'].includes(node.kind)) {
          for (const v of this.collectReassigned(node)) {
            const binding = this.lookup(scope, v);
            if (binding) scope.refinements.set(v, binding.info.type);
          }
        }
        this.applyPostGuard(node, scope);
      } else result = 'Unit';
    });
    for (const node of nodes) {
      if (node.kind === 'function') this.checkFunction(this.declarations.get(node)!);
      if (node.kind === 'class') this.checkClass(this.declarations.get(node)!);
    }
    return result;
  }
  private parameters(params: Parameter[], scope: Scope, ctx: Context) {
    const tp = scope.typeParams ? [...scope.typeParams] : undefined;
    for (const param of params) {
      if (param.defaultValue) this.mismatch(param.defaultValue, this.infer(param.defaultValue, scope, ctx, clean(param.type)), clean(param.type));
      const baseType = clean(param.type);
      const paramType = param.vararg ? varargArrayType(baseType) : baseType;
      if (!scope.bindings.has(param.name)) this.add(scope, param.name, paramType, true, 'parameter', param);
    }
    void tp;
  }
  private checkFunction(binding: Binding) {
    if (binding.state) return;
    binding.state = 'checking';
    const node = binding.declaration as FunctionNode;
    const scope = this.scope(binding.scope, node.body);
    if (node.typeParams?.length) {
      scope.typeParams = new Set(node.typeParams);
      if (node.typeParamBounds) {
        scope.typeParamBounds = new Map(Object.entries(node.typeParamBounds).map(([k, v]) => [k, clean(v)]));
      }
    }
    if (node.receiver) scope.receiver = clean(node.receiver);
    const expected = node.returnType ? clean(node.returnType) : node.expressionBody ? undefined : 'Unit';
    this.parameters(node.params, scope, {});
    const actual = this.infer(node.body, scope, { returnType: expected, inExpression: node.expressionBody }, expected);
    if (node.expressionBody) {
      this.mismatch(node.body, actual, expected);
      if (!node.returnType) binding.signature!.result = parameterizeType(actual, node.typeParams);
    } else if (!node.isAbstract && expected !== 'Unit' && !this.terminates(node.body)) {
      this.report(this.nameSpan(node, node.name), "A 'return' expression is required in a function with a block body");
    }
    binding.info.type = fnType(binding.signature!.params, binding.signature!.result);
    this.types.set(node, binding.info.type);
    binding.state = 'done';
  }
  private checkClass(binding: Binding) {
    if (binding.state) return;
    binding.state = 'checking';
    if (binding.declaration?.kind !== 'class') { binding.state = 'done'; return; }
    const node = binding.declaration as ClassNode, scope = binding.members!;
    this.parameters(node.params, scope, {});
    for (const entry of node.enumEntries) {
      const argTypes = entry.args.map(arg => arg.value.kind === 'lambda' ? undefined : this.infer(arg.value, scope, { inExpression: true }));
      if (binding.constructors?.length) {
        const matched = this.matchSignatures(entry.args, argTypes, binding.constructors);
        const keyNode = entry as unknown as Node;
        if (matched.ctorIndex !== undefined) this.callCtorIndices.set(keyNode, matched.ctorIndex);
        if (matched.names) this.callParamNames.set(keyNode, matched.names);
        entry.args.forEach((arg, idx) => {
          const pIdx = arg.name ? (matched.names?.indexOf(arg.name) ?? -1) : idx;
          const expectedType = matched.params[pIdx];
          if (expectedType) this.mismatch(arg.value, argTypes[idx] ?? UNKNOWN, expectedType);
        });
      }
    }
    for (const s of node.bases) {
      const baseId = typeParts(s.type).base;
      const baseCls = this.classBinding(baseId, scope);
      if (!baseCls && !['Comparable', 'Comparator', 'Iterable', 'MutableIterable', 'Iterator', 'MutableIterator'].includes(baseId) && this.isKnownType(baseId, scope)) {
        this.report(s, `Inheriting from '${baseId}' is not yet supported in Epik local execution`, 'subclass-builtin');
      } else if (!baseCls && !this.isKnownType(baseId, scope)) {
        this.report(s, `Unresolved reference: ${baseId}`);
      }
      if (s.hasArgs) this.infer(s.node, scope, { inExpression: true });
    }
    for (const m of node.members) {
      if (m.kind === 'class' && m.isCompanion) this.checkClass(this.declarations.get(m)!);
    }
    this.statements(node.members, scope, {}, undefined, this.qualNames.get(binding) ?? node.name);
    const qualName = this.qualNames.get(binding) ?? node.name;
    const ancestors = this.ancestorBindings(qualName, scope);
    for (const m of node.members) {
      if (m.kind !== 'function') continue;
      const mBind = this.declarations.get(m);
      if (!mBind?.signature) continue;
      const defs: (Node | undefined)[] = m.params.map(p => p.defaultValue);
      const mergedOpt = new Set(mBind.signature.optional ?? []);
      const mRecv = m.receiver ? parameterizeType(clean(m.receiver), m.typeParams) : undefined;
      for (const anc of ancestors) {
        if (mRecv) {
          const ancExts = anc.members?.extensions?.get(m.name) ?? [];
          for (const ancExt of ancExts) {
            if (!ancExt.signature || this.isPrivateDecl(ancExt)) continue;
            if (ancExt.declaration?.kind === 'function' && ancExt.signature.params.length === m.params.length && ancExt.signature.receiver === mRecv) {
              ancExt.declaration.params.forEach((ap, i) => {
                if (defs[i] === undefined && ap.defaultValue) {
                  defs[i] = ap.defaultValue;
                  mergedOpt.add(i);
                }
              });
            }
          }
          continue;
        }
        const ancMember = anc.members?.bindings.get(m.name);
        if (!ancMember?.signature || this.isPrivateDecl(ancMember)) continue;
        if (ancMember.declaration?.kind === 'function' && ancMember.signature.params.length === m.params.length) {
          const ancFn = ancMember.declaration;
          ancFn.params.forEach((ap, i) => {
            if (defs[i] === undefined && ap.defaultValue) {
              defs[i] = ap.defaultValue;
              mergedOpt.add(i);
            }
          });
        }
      }
      if (mergedOpt.size > 0) mBind.signature.optional = [...mergedOpt];
      if (defs.some(d => d !== undefined)) this.inheritedDefaults.set(m, defs);
      if (!mRecv && m.isOverride) {
        for (const anc of ancestors) {
          const ancBind = anc.members?.bindings.get(m.name);
          if (!ancBind || this.isPrivateDecl(ancBind)) continue;
          const ovMatch = (ancBind.overloads ?? [ancBind]).find(ov =>
            ov.declaration?.kind === 'function' &&
            !ov.declaration.receiver &&
            ov.declaration.params.length === m.params.length &&
            ov.declaration.params.every((ap, i) => clean(ap.type) === clean(m.params[i].type)),
          );
          if (ovMatch?.declaration) {
            const ancKey = this.overloadKeys.get(ovMatch.declaration);
            if (ancKey) this.overloadKeys.set(m, ancKey);
            else this.overloadKeys.delete(m);
            break;
          }
        }
      }
    }
    if (!node.isInterface && ancestors.length > 0) {
      const ownNames = new Set(node.members.filter(m => m.kind === 'function').map(m => m.name));
      const byName = new Map<string, { owner: string; fn: FunctionNode; bind: Binding }[]>();
      for (const anc of ancestors) {
        const ancName = this.qualNames.get(anc) ?? (anc.declaration?.kind === 'class' ? anc.declaration.name : '');
        if (!anc.members) continue;
        for (const [mName, ancMember] of anc.members.bindings) {
          if (ownNames.has(mName) || this.isPrivateDecl(ancMember) || ancMember.declaration?.kind !== 'function') continue;
          const list = byName.get(mName) ?? [];
          list.push({ owner: ancName, fn: ancMember.declaration, bind: ancMember });
          byName.set(mName, list);
        }
      }
      const bridges: InheritedBridge[] = [];
      const bridgeMap = new Map<string, Binding>();
      for (const [mName, hits] of byName) {
        const concrete = hits.find(h => !h.fn.isAbstract && h.bind.signature) ?? hits[0];
        if (!concrete?.bind.signature) continue;
        const implFn = concrete.fn;
        const arity = implFn.params.length;
        const defs: (Node | undefined)[] = implFn.params.map(p => p.defaultValue);
        const mergedOpt = new Set(concrete.bind.signature.optional ?? []);
        let addedDefault = false;
        for (const h of hits) {
          if (h.fn.params.length !== arity) continue;
          h.fn.params.forEach((ap, i) => {
            if (defs[i] === undefined && ap.defaultValue) {
              defs[i] = ap.defaultValue;
              mergedOpt.add(i);
              addedDefault = true;
            }
          });
        }
        if (addedDefault) {
          const bridgeSig: Signature = {
            ...concrete.bind.signature,
            optional: [...mergedOpt],
          };
          bridges.push({
            name: mName,
            owner: concrete.owner,
            params: implFn.params.map(p => p.name),
            defaults: defs,
          });
          bridgeMap.set(mName, {
            info: { ...concrete.bind.info },
            scope: concrete.bind.scope,
            signature: bridgeSig,
            declaration: concrete.bind.declaration,
          });
        }
      }
      if (bridges.length > 0) this.inheritedBridges.set(node, bridges);
      if (bridgeMap.size > 0) this.inheritedBridgeBindings.set(node, bridgeMap);
    }
    this.types.set(node, qualName);
    binding.state = 'done';
  }
  private classBinding(type: string, scope: Scope): Binding | undefined {
    const baseName = typeParts(type).base.replace(/\.\$(?:Static|Super)$/, '');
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
  private ancestorBindings(type: string, scope: Scope, directOnly?: string[]): Binding[] {
    const startName = typeParts(type).base.replace(/\.\$(?:Static|Super)$/, '');
    const seeds = directOnly ?? this.supertypes.get(startName) ?? [];
    const out: Binding[] = [];
    const seen = new Set<string>([startName]);
    const visit = (s: string) => {
      const cur = typeParts(s).base;
      if (seen.has(cur)) return;
      seen.add(cur);
      const b = this.classBinding(cur, scope);
      if (b) out.push(b);
      for (const next of this.supertypes.get(cur) ?? []) visit(next);
    };
    for (const seed of seeds) visit(seed);
    return out;
  }
  private trackPrivate(refNode: Node, binding: Binding | undefined) {
    if (binding?.declaration && this.isPrivateDecl(binding) && this.classMemberDecls.has(binding.declaration)) {
      this.privateTargets.set(refNode, binding.declaration);
    }
  }
  private lookupPreferred(scope: Scope, name: string): { binding?: Binding; outerDepth?: number } {
    let cur: Scope | undefined = scope;
    let passedFirstClass = false;
    let onlyInnerChain = true;
    let innerHops = 0;
    while (cur) {
      const hit = cur.bindings.get(name);
      if (hit) {
        if (!passedFirstClass || !cur.isClassScope) return { binding: hit };
        return { binding: hit, outerDepth: onlyInnerChain ? innerHops : undefined };
      }
      if (cur.isClassScope) {
        if (!passedFirstClass) {
          passedFirstClass = true;
          const inherited = this.memberBinding(cur.isClassScope, name, scope);
          if (inherited) return { binding: inherited, outerDepth: 0 };
          const comp = this.classBinding(cur.isClassScope, scope)?.companion?.members?.bindings.get(name);
          if (comp) return { binding: comp, outerDepth: -1 };
        }
        if (cur.isInnerClassScope && onlyInnerChain) innerHops++;
        else onlyInnerChain = false;
      }
      cur = cur.parent;
    }
    return {};
  }
  private isPrivateDecl(b: Binding | undefined): boolean {
    const decl = b?.declaration as { isPrivate?: boolean } | undefined;
    return !!decl?.isPrivate;
  }
  private memberBinding(type: string, name: string, scope: Scope, superTarget?: string): Binding | undefined {
    if (type.endsWith('.$Static')) {
      const cls = this.classBinding(type.slice(0, -8), scope);
      if (!cls) return undefined;
      const compHit = cls.companion?.members?.bindings.get(name);
      if (compHit) return compHit;
      const mem = cls.members?.bindings.get(name);
      if (mem && (mem.info.kind === 'class' || (cls.declaration as ClassNode | undefined)?.enumEntries.some(e => e.name === name))) return mem;
      return undefined;
    }
    if (type.endsWith('.$Super')) {
      const clsName = type.slice(0, -7);
      for (const anc of this.ancestorBindings(clsName, scope, superTarget ? [superTarget] : undefined)) {
        const hit = anc.members?.bindings.get(name);
        if (hit && hit.info.kind !== 'parameter' && !this.isPrivateDecl(hit)) return hit;
      }
      return undefined;
    }
    const cls = this.classBinding(type, scope);
    const own = cls?.members?.bindings.get(name);
    if (own && own.info.kind !== 'parameter') {
      const curRecv = this.receiver(scope);
      const tBase = typeParts(type).base;
      const sameFamily = !!curRecv && (curRecv === tBase || curRecv.startsWith(`${tBase}.`) || tBase.startsWith(`${curRecv}.`));
      if (!this.isPrivateDecl(own) || sameFamily) return own;
    }
    const ownBridge = cls?.declaration ? this.inheritedBridgeBindings.get(cls.declaration)?.get(name) : undefined;
    if (ownBridge) return ownBridge;
    for (const anc of this.ancestorBindings(type, scope)) {
      const hit = anc.members?.bindings.get(name);
      if (hit && hit.info.kind !== 'parameter' && !this.isPrivateDecl(hit)) return hit;
      const ancBridge = anc.declaration ? this.inheritedBridgeBindings.get(anc.declaration)?.get(name) : undefined;
      if (ancBridge) return ancBridge;
    }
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
    const { base, args } = typeParts(type);
    const iterSuper = elementType(type) === UNKNOWN
      ? (findSuperSpec(base, 'Iterable', this.supertypes) ?? findSuperSpec(base, 'MutableIterable', this.supertypes))
      : undefined;
    const item = iterSuper ? (typeParts(iterSuper).args[0] ?? UNKNOWN) : elementType(type);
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
      if (name === 'compareTo') signatures = [sig(['Char'], 'Int')];
    } else if (base === 'Boolean' && name === 'compareTo') {
      signatures = [sig(['Boolean'], 'Int')];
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
    if (!signatures && name === 'iterator') {
      if (['MutableIterable', 'MutableCollection', 'MutableList', 'MutableSet', 'ArrayList', 'HashSet', 'LinkedHashSet', 'ArrayDeque', 'TreeSet', 'MutableMap', 'HashMap', 'LinkedHashMap', 'TreeMap'].includes(base)) {
        signatures = [sig([], generic('MutableIterator', item !== UNKNOWN ? item : args[0] ?? UNKNOWN))];
      } else if (base === 'String' || base === 'CharSequence' || item !== UNKNOWN || !!iterSuper || listBases.has(base) || mapBases.has(base) || base === 'Array' || base === 'Sequence') {
        const elemT = base === 'String' || base === 'CharSequence' ? 'Char' : (item !== UNKNOWN ? item : args[0] ?? UNKNOWN);
        signatures = [sig([], generic('Iterator', elemT))];
      }
    }
    if (!signatures && (base === 'Iterator' || base === 'MutableIterator')) {
      if (name === 'hasNext') signatures = [sig([], 'Boolean')];
      if (name === 'next') signatures = [sig([], args[0] ?? UNKNOWN)];
    }
    if (!signatures && (item !== UNKNOWN || !!iterSuper || listBases.has(base) || mapBases.has(base) || base === 'Array')) signatures = ownGet(collectionMethods, name);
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
    if (!signatures && base === 'Comparable' && name === 'compareTo') signatures = [sig([args[0] ?? 'Any'], 'Int')];
    if (!signatures && base === 'Comparator' && name === 'compare') signatures = [sig([args[0] ?? 'Any', args[0] ?? 'Any'], 'Int')];
    return signatures ? { signatures, env } : undefined;
  }
  private property(type: string, name: string, scope: Scope, superTarget?: string): string | undefined {
    const own = this.memberBinding(type, name, scope, superTarget);
    if (own) {
      if (own.info.kind === 'class' && own.declaration?.kind === 'class' && !own.declaration.object) return `${own.info.type}.$Static`;
      return this.bindingType(own);
    }
    const { base, args } = typeParts(type);
    const iterSuper = elementType(type) === UNKNOWN
      ? (findSuperSpec(base, 'Iterable', this.supertypes) ?? findSuperSpec(base, 'MutableIterable', this.supertypes))
      : undefined;
    const item = iterSuper ? (typeParts(iterSuper).args[0] ?? UNKNOWN) : elementType(type);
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
    const rawCls = this.classBinding(type, scope)?.declaration;
    const cls = rawCls?.kind === 'class' ? rawCls : undefined;
    if (cls?.enumEntries.some(e => e.name === name)) return cls.name;
    return undefined;
  }
  private innerReceivers(scope: Scope, startRecv: string | undefined): { recv: string; depth: number }[] {
    const out: { recv: string; depth: number }[] = [];
    let cur = startRecv;
    let depth = 0;
    while (cur) {
      out.push({ recv: cur, depth });
      const cls = this.classBinding(cur, scope);
      const decl = cls?.declaration as ClassNode | undefined;
      const dot = cur.lastIndexOf('.');
      if (decl?.isInner && dot > 0) {
        cur = cur.slice(0, dot);
        depth++;
      } else break;
    }
    return out;
  }
  private isOperatorBinding(binding: Binding, opName: string, recvType: string, scope: Scope): boolean {
    const fn = binding.declaration;
    if (!fn || fn.kind !== 'function') return false;
    if (fn.isOperator) return true;
    if (!fn.isOverride) return false;
    if (builtinOpOverrideNames.has(opName)) return true;
    for (const anc of this.ancestorBindings(nonNull(recvType), scope)) {
      const ancMem = anc.members?.bindings.get(opName);
      if (ancMem?.declaration?.kind === 'function' && ancMem.declaration.isOperator) return true;
    }
    return false;
  }
  private extensionBindings(recvType: string, name: string, scope: Scope, operatorOnly = false): { binding: Binding; signature: Signature; env: Map<string, string>; isMemberExt: boolean; ownerDepth?: number; score: number }[] {
    if (!this.hasAnyExtensions || recvType === UNKNOWN) return [];
    const results: { binding: Binding; signature: Signature; env: Map<string, string>; isMemberExt: boolean; ownerDepth?: number; score: number }[] = [];
    const consider = (b: Binding, isMemberExt: boolean, scopeOrder: number, ownerDepth?: number) => {
      const fn = b.declaration;
      if (!fn || fn.kind !== 'function' || !b.signature?.receiver) return;
      if (operatorOnly && !fn.isOperator && !builtinOpOverrideNames.has(name)) return;
      this.bindingType(b);
      const recvPat = b.signature.receiver;
      if (!compatible(recvType, recvPat, this.supertypes)) return;
      const env = new Map<string, string>();
      bind(recvPat, recvType, env, this.supertypes);
      if (!compatible(recvType, substitute(recvPat, env), this.supertypes)) return;
      const patParts = typeParts(recvPat);
      const exactBonus = recvPat === recvType ? 0 : nonNull(recvPat) === nonNull(recvType) ? 1 : (patParts.base.startsWith('$') || patParts.base === 'Any') ? 10 : 3;
      const nullPenalty = (!recvType.endsWith('?') && recvPat.endsWith('?')) ? 0.5 : 0;
      results.push({ binding: b, signature: b.signature, env, isMemberExt, ownerDepth, score: exactBonus + nullPenalty + scopeOrder * 0.01 });
    };
    let cur: Scope | undefined = scope;
    let order = 0;
    let classHops = 0;
    let onlyInnerChain = true;
    while (cur) {
      const exts = cur.extensions?.get(name);
      const depth = cur.isClassScope && onlyInnerChain ? classHops : undefined;
      if (exts) for (const b of exts) consider(b, !!cur.isClassScope, order, depth);
      if (cur.isClassScope) {
        for (const anc of this.ancestorBindings(cur.isClassScope, scope)) {
          const ancExts = anc.members?.extensions?.get(name);
          if (ancExts) for (const b of ancExts) consider(b, true, order, depth);
        }
        if (cur.isInnerClassScope && onlyInnerChain) classHops++;
        else onlyInnerChain = false;
      }
      cur = cur.parent;
      order++;
    }
    for (const { recv, depth } of this.innerReceivers(scope, this.receiver(scope))) {
      const recvCls = this.classBinding(recv, scope);
      const clsExts = recvCls?.members?.extensions?.get(name);
      if (clsExts) for (const b of clsExts) consider(b, true, order, depth);
      for (const anc of this.ancestorBindings(recv, scope)) {
        const ancExts = anc.members?.extensions?.get(name);
        if (ancExts) for (const b of ancExts) consider(b, true, order, depth);
      }
    }
    const unique = new Map<Binding, (typeof results)[number]>();
    for (const r of results) if (!unique.has(r.binding)) unique.set(r.binding, r);
    const deduped = [...unique.values()];
    deduped.sort((a, b) => a.score - b.score);
    return deduped;
  }
  private argSpecPenalty(actual: string, expectedPat: string): number {
    if (actual === UNKNOWN || expectedPat === UNKNOWN || expectedPat === '*') return 0;
    if (actual === expectedPat) return 0;
    if (nonNull(actual) === nonNull(expectedPat)) return 0.005;
    const base = typeParts(nonNull(expectedPat)).base;
    if (base.startsWith('$')) return 0.02;
    if (base === 'Any') return 0.03;
    return 0.01;
  }
  private resolveOperator(recvType: string, opNames: string[], argTypes: string[], scope: Scope): { sig: Signature; env: Map<string, string>; ext?: ResolvedExtensionCall; binding?: Binding; overloadKey?: string } | undefined {
    if (recvType === UNKNOWN) return undefined;
    for (const opName of opNames) {
      const mem = this.memberBinding(nonNull(recvType), opName, scope);
      if (mem) {
        const cands: { sig: Signature; env: Map<string, string>; binding: Binding; score: number }[] = [];
        for (const ov of mem.overloads ?? [mem]) {
          if (!this.isOperatorBinding(ov, opName, recvType, scope) || !ov.signature) continue;
          this.bindingType(ov);
          const s = ov.signature;
          const env = new Map<string, string>();
          if (s.params.length === argTypes.length && argTypes.every((at, i) => {
            bind(s.params[i], at, env, this.supertypes);
            return compatible(at, substitute(s.params[i], env), this.supertypes);
          })) {
            const score = argTypes.reduce((acc, at, i) => acc + this.argSpecPenalty(at, substitute(s.params[i], env)), 0);
            cands.push({ sig: s, env, binding: ov, score });
          }
        }
        if (cands.length > 0) {
          cands.sort((a, b) => a.score - b.score);
          const best = cands[0];
          const ovKey = best.binding.declaration ? this.overloadKeys.get(best.binding.declaration) : undefined;
          return { sig: best.sig, env: best.env, binding: best.binding, ...(ovKey ? { overloadKey: ovKey } : {}) };
        }
      }
      for (const ext of this.extensionBindings(recvType, opName, scope, true)) {
        const s = ext.signature;
        const env = new Map(ext.env);
        if (s.params.length === argTypes.length && argTypes.every((at, i) => {
          bind(s.params[i], at, env, this.supertypes);
          return compatible(at, substitute(s.params[i], env), this.supertypes);
        })) {
          return {
            sig: s,
            env,
            ext: {
              fn: ext.binding.declaration as FunctionNode,
              isMemberExt: ext.isMemberExt,
              ...(ext.ownerDepth !== undefined ? { implicitRecvDepth: ext.ownerDepth } : {}),
            },
          };
        }
      }
    }
    return undefined;
  }
  private inferMember(node: Extract<Node, { kind: 'member' }>, scope: Scope, ctx: Context): string {
    const type = this.infer(node.object, scope, ctx);
    if (type === UNKNOWN) return UNKNOWN;
    const exts = this.extensionBindings(type, node.name, scope);
    const nullableExt = ['toString', 'equals', 'hashCode', 'let', 'also', 'run', 'apply', 'isNullOrEmpty', 'isNullOrBlank', 'orEmpty'].includes(node.name) || exts.some(e => e.signature.receiver?.endsWith('?'));
    if (!node.safe && !nullableExt) this.dereference(node.object, type);
    const resolvedOwn = this.memberBinding(nonNull(type), node.name, scope, node.superTarget);
    if (resolvedOwn) this.trackPrivate(node, resolvedOwn);
    let result = this.property(nonNull(type), node.name, scope, node.superTarget);
    if (!result) {
      const targetType = type.endsWith('.$Super') && node.superTarget
        ? node.superTarget
        : node.safe ? nonNull(type) : type;
      const method = this.method(targetType, node.name);
      if (method) { const signature = method.signatures[0]; result = fnType(signature.params.map(p => substitute(p, method.env)), substitute(signature.result, method.env)); }
      else if (exts.length > 0) {
        const ext = exts[0];
        result = fnType(ext.signature.params.map(p => substitute(p, ext.env)), substitute(ext.signature.result, ext.env));
      }
    }
    if (!result) { this.report(this.memberSpan(node), `Unresolved reference: ${node.name}`); return UNKNOWN; }
    return node.safe && type.endsWith('?') && !functionParts(result) ? nullable(result) : result;
  }
  private argParamIndex(signature: Signature, args: Argument[], index: number): number {
    const arg = args[index];
    if (arg.name) return signature.names?.indexOf(arg.name) ?? -1;
    if (arg.value.kind === 'lambda' && index === args.length - 1 && signature.params.length > args.length && functionParts(signature.params[signature.params.length - 1])) return signature.params.length - 1;
    if (signature.varargIndex !== undefined) return index >= signature.varargIndex ? signature.varargIndex : index;
    return signature.variadic ? Math.min(index, signature.params.length - 1) : index;
  }
  private matchSignatures(args: Argument[], rawTypes: (string | undefined)[], signatures: Signature[], env = new Map<string, string>()): Signature {
    const score = (signature: Signature) => {
      const used = new Set(args.map((_, i) => this.argParamIndex(signature, args, i)));
      let s = signature.params.filter((_, i) => !used.has(i) && !signature.optional?.includes(i) && !signature.variadic && signature.varargIndex !== i).length * 10;
      s += signature.params.filter((_, i) => !used.has(i) && signature.optional?.includes(i)).length * 0.1;
      args.forEach((arg, i) => {
        const idx = this.argParamIndex(signature, args, i);
        const p = signature.params[idx];
        if (!p) { s += 10; return; }
        if (idx === signature.varargIndex && !arg.name) s += 0.05;
        const pat = idx === signature.varargIndex
          ? (arg.spread || arg.name ? signature.varargArray! : signature.varargElement!)
          : (signature.variadic && arg.spread ? varargArrayType(p) : p);
        const subPat = substitute(pat, env);
        if (arg.value.kind === 'lambda') {
          if (!functionParts(pat)) s += 1;
        } else if (!compatible(rawTypes[i] ?? UNKNOWN, subPat, this.supertypes)) {
          s += 1;
        } else {
          s += this.argSpecPenalty(rawTypes[i] ?? UNKNOWN, subPat);
        }
      });
      return s;
    };
    return [...signatures].sort((a, b) => score(a) - score(b))[0];
  }
  private checkCtorDelegation(node: Extract<Node, { kind: 'constructor' }>, signatures: Signature[], scope: Scope, ctx: Context): number | undefined {
    const rawTypes = node.delegateArgs.map(a => a.value.kind === 'lambda' ? undefined : this.infer(a.value, scope, { ...ctx, inExpression: true }));
    const signature = this.matchSignatures(node.delegateArgs, rawTypes, signatures);
    const used = new Set<number>();
    node.delegateArgs.forEach((arg, i) => {
      const idx = arg.name ? (signature.names?.indexOf(arg.name) ?? -1) : i;
      const pattern = signature.params[idx];
      if (!pattern) { this.report(arg.value, arg.name ? `Cannot find a parameter with this name: ${arg.name}` : 'Too many arguments'); return; }
      used.add(idx);
      const actual = rawTypes[i] ?? this.infer(arg.value, scope, ctx, pattern);
      this.mismatch(arg.value, actual, pattern);
    });
    signature.params.forEach((_, i) => {
      if (!used.has(i) && !signature.optional?.includes(i)) this.report(node, `No value passed for parameter ${signature.names?.[i] ?? i + 1}`);
    });
    return signature.ctorIndex;
  }
  private invokeSignatures(recvType: string, scope: Scope): { sig: Signature; env: Map<string, string>; ext?: ResolvedExtensionCall }[] {
    if (recvType === UNKNOWN) return [];
    const out: { sig: Signature; env: Map<string, string>; ext?: ResolvedExtensionCall }[] = [];
    const mem = this.memberBinding(nonNull(recvType), 'invoke', scope);
    if (mem && this.isOperatorBinding(mem, 'invoke', recvType, scope) && mem.signature) {
      this.bindingType(mem);
      out.push({ sig: mem.signature, env: new Map() });
    }
    for (const ext of this.extensionBindings(recvType, 'invoke', scope, true)) {
      out.push({ sig: ext.signature, env: ext.env, ext: { fn: ext.binding.declaration as FunctionNode, isMemberExt: ext.isMemberExt, isInvoke: true } });
    }
    return out;
  }
  private call(node: Extract<Node, { kind: 'call' }>, scope: Scope, ctx: Context, expected?: string): string {
    let signatures: Signature[] | undefined, env = new Map<string, string>(), safe = false, lambdaReceiver: string | undefined;
    let label: string | undefined;
    let resolvedInvokeMember = false;
    const extSigMap = new Map<Signature, { env: Map<string, string>; ext: ResolvedExtensionCall }>();
    const ovSigMap = new Map<Signature, string>();
    const rawTypes = node.args.map(arg => arg.value.kind === 'lambda' ? undefined : this.infer(arg.value, scope, { ...ctx, inExpression: true }));
    if (node.callee.kind === 'identifier') {
      label = node.callee.name;
      const pref = this.lookupPreferred(scope, label);
      const binding = pref.binding;
      const checkInnerRecvAtZero = () => {
        const recv = this.receiver(scope);
        if (!recv) return false;
        const mBind = this.memberBinding(recv, label!, scope);
        if (mBind?.overloads?.length || mBind?.signature) {
          this.implicitMembers.add(node.callee);
          this.extImplicitMembers.add(node.callee);
          const ovs = mBind.overloads ?? [mBind];
          signatures = ovs.map(o => {
            this.bindingType(o);
            const ovK = o.declaration ? this.overloadKeys.get(o.declaration) : undefined;
            if (ovK && o.signature) ovSigMap.set(o.signature, ovK);
            return o.signature!;
          });
          return true;
        }
        const mtd = this.method(recv, label!);
        if (mtd) {
          this.implicitMembers.add(node.callee);
          this.extImplicitMembers.add(node.callee);
          signatures = mtd.signatures; env = mtd.env;
          return true;
        }
        const exts = this.extensionBindings(recv, label!, scope);
        if (exts.length > 0) {
          signatures = exts.map(ext => {
            extSigMap.set(ext.signature, {
              env: ext.env,
              ext: { fn: ext.binding.declaration as FunctionNode, isMemberExt: ext.isMemberExt, implicitRecvDepth: ext.isMemberExt ? ext.ownerDepth : 0 },
            });
            return ext.signature;
          });
          return true;
        }
        return false;
      };
      if (binding && pref.outerDepth !== undefined && pref.outerDepth >= 1 && checkInnerRecvAtZero()) {
        // Immediate extension/class receiver takes precedence over enclosing outer class.
      } else if (binding) {
        this.trackPrivate(node.callee, binding);
        if (binding.constructors?.length) {
          if (pref.outerDepth !== undefined) {
            this.implicitMembers.add(node.callee);
            if (pref.outerDepth > 0) this.implicitMemberDepths.set(node.callee, pref.outerDepth);
          }
          signatures = binding.constructors;
          this.types.set(node.callee, fnType(signatures[0].params, signatures[0].result));
        } else if (pref.outerDepth === -1) {
          this.companionImplicitMembers.add(node.callee);
          const ovs = binding.overloads ?? [binding];
          signatures = ovs.flatMap(o => {
            this.bindingType(o);
            const ms = o.signature ?? functionParts(this.bindingType(o));
            if (!ms) return [];
            const s = o.signature ?? sig(ms.params, ms.result);
            const ovK = o.declaration ? this.overloadKeys.get(o.declaration) : undefined;
            if (ovK) ovSigMap.set(s, ovK);
            return [s];
          });
        } else if (pref.outerDepth !== undefined) {
          this.implicitMembers.add(node.callee);
          if (pref.outerDepth > 0) this.implicitMemberDepths.set(node.callee, pref.outerDepth);
          const ovs = binding.overloads ?? [binding];
          signatures = ovs.flatMap(o => {
            this.bindingType(o);
            const ms = o.signature ?? functionParts(this.bindingType(o));
            if (!ms) return [];
            const s = o.signature ?? sig(ms.params, ms.result);
            const ovK = o.declaration ? this.overloadKeys.get(o.declaration) : undefined;
            if (ovK) ovSigMap.set(s, ovK);
            return [s];
          });
        } else if (binding.signature) {
          const ovs = binding.overloads ?? [binding];
          signatures = ovs.map(o => {
            this.bindingType(o);
            const ovK = o.declaration ? this.overloadKeys.get(o.declaration) : undefined;
            if (ovK && o.signature) ovSigMap.set(o.signature, ovK);
            return o.signature!;
          });
          this.types.set(node.callee, fnType(binding.signature.params, binding.signature.result));
        } else {
          const inv = this.invokeSignatures(this.bindingType(binding), scope);
          if (inv.length > 0) {
            signatures = inv.map(item => {
              if (item.ext) extSigMap.set(item.sig, { env: item.env, ext: item.ext });
              return item.sig;
            });
            if (!inv[0].ext) resolvedInvokeMember = true;
          }
        }
      } else if (!binding) {
        const receivers = this.innerReceivers(scope, this.receiver(scope));
        for (const { recv, depth } of receivers) {
          const memberBind = this.memberBinding(recv, label, scope);
          const compBind = !memberBind ? this.classBinding(recv, scope)?.companion?.members?.bindings.get(label) : undefined;
          if (memberBind?.constructors?.length) {
            this.implicitMembers.add(node.callee);
            if (depth > 0) this.implicitMemberDepths.set(node.callee, depth);
            signatures = memberBind.constructors;
            break;
          }
          const hit = memberBind ?? compBind;
          const memberSig = hit?.signature ?? (hit ? functionParts(this.bindingType(hit)) : undefined);
          const method = memberSig ? undefined : this.method(recv, label);
          if (hit && memberSig) {
            if (compBind) this.companionImplicitMembers.add(node.callee);
            else {
              this.implicitMembers.add(node.callee);
              if (depth > 0) this.implicitMemberDepths.set(node.callee, depth);
            }
            const ovs = hit.overloads ?? [hit];
            signatures = ovs.flatMap(o => {
              const s0 = o.signature ?? functionParts(this.bindingType(o));
              if (!s0) return [];
              const s = sig(s0.params, s0.result, o.signature ? { names: o.signature.names, optional: o.signature.optional, variadic: o.signature.variadic, varargIndex: o.signature.varargIndex, varargElement: o.signature.varargElement, varargArray: o.signature.varargArray, generics: o.signature.generics, isInline: o.signature.isInline, inlineLambdaFlags: o.signature.inlineLambdaFlags } : {});
              const ovK = o.declaration ? this.overloadKeys.get(o.declaration) : undefined;
              if (ovK) ovSigMap.set(s, ovK);
              return [s];
            });
            break;
          } else if (method) {
            this.implicitMembers.add(node.callee);
            if (depth > 0) this.implicitMemberDepths.set(node.callee, depth);
            signatures = method.signatures;
            env = method.env;
            break;
          } else {
            const exts = this.extensionBindings(recv, label, scope);
            if (exts.length > 0) {
              signatures = exts.map(ext => {
                extSigMap.set(ext.signature, {
                  env: ext.env,
                  ext: { fn: ext.binding.declaration as FunctionNode, isMemberExt: ext.isMemberExt, implicitRecvDepth: ext.isMemberExt ? ext.ownerDepth : depth },
                });
                return ext.signature;
              });
              break;
            }
          }
        }
        if (!signatures) {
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
        const binding = this.memberBinding(type, member.name, scope, member.superTarget);
        if (binding) this.trackPrivate(member, binding);
        if (binding?.constructors?.length) {
          signatures = binding.constructors;
        } else if (binding?.signature) {
          const ovs = binding.overloads ?? [binding];
          const memSigs = ovs.map(o => {
            this.bindingType(o);
            const ovK = o.declaration ? this.overloadKeys.get(o.declaration) : undefined;
            if (ovK && o.signature) ovSigMap.set(o.signature, ovK);
            return o.signature!;
          });
          const exts = this.extensionBindings(member.safe ? nonNull(type) : type, member.name, scope);
          signatures = [...memSigs, ...exts.map(e => {
            extSigMap.set(e.signature, { env: e.env, ext: { fn: e.binding.declaration as FunctionNode, isMemberExt: e.isMemberExt, ...(e.ownerDepth !== undefined ? { implicitRecvDepth: e.ownerDepth } : {}) } });
            return e.signature;
          })];
        } else if (binding) {
          const propType = this.bindingType(binding);
          const fn = functionParts(propType);
          if (fn) signatures = [sig(fn.params, fn.result)];
          else {
            const inv = this.invokeSignatures(propType, scope);
            if (inv.length > 0) {
              signatures = inv.map(item => {
                if (item.ext) extSigMap.set(item.sig, { env: item.env, ext: item.ext });
                return item.sig;
              });
              if (!inv[0].ext) resolvedInvokeMember = true;
            }
          }
        } else {
          const baseMethodType = type.endsWith('.$Super') && member.superTarget
            ? member.superTarget
            : member.safe ? nonNull(type) : type;
          const method = this.method(baseMethodType, member.name);
          const exts = this.extensionBindings(member.safe ? nonNull(type) : type, member.name, scope);
          if (method && exts.length > 0) {
            signatures = [...method.signatures, ...exts.map(e => {
              extSigMap.set(e.signature, { env: e.env, ext: { fn: e.binding.declaration as FunctionNode, isMemberExt: e.isMemberExt, ...(e.ownerDepth !== undefined ? { implicitRecvDepth: e.ownerDepth } : {}) } });
              return e.signature;
            })];
            env = method.env;
          } else if (method) {
            signatures = method.signatures; env = method.env;
          } else if (exts.length > 0) {
            signatures = exts.map(e => {
              extSigMap.set(e.signature, { env: e.env, ext: { fn: e.binding.declaration as FunctionNode, isMemberExt: e.isMemberExt, ...(e.ownerDepth !== undefined ? { implicitRecvDepth: e.ownerDepth } : {}) } });
              return e.signature;
            });
          }
        }
        if (['run', 'apply'].includes(member.name)) lambdaReceiver = member.safe ? nonNull(type) : type;
      }
      if (extSigMap.size === 0 && !resolvedInvokeMember) {
        this.types.set(member, this.inferMember(member, scope, ctx));
      } else {
        const extAllowsNull = [...extSigMap.values()].some(v => v.ext.fn.receiver?.endsWith('?'));
        if (!member.safe && !extAllowsNull && !resolvedInvokeMember) this.dereference(member.object, type);
      }
    }
    if (!signatures) {
      const callee = this.infer(node.callee, scope, { ...ctx, inExpression: true }), parsed = functionParts(callee);
      if (parsed) {
        signatures = [sig(parsed.params, parsed.result)];
      } else {
        const inv = this.invokeSignatures(callee, scope);
        if (inv.length > 0) {
          signatures = inv.map(item => {
            if (item.ext) extSigMap.set(item.sig, { env: item.env, ext: item.ext });
            return item.sig;
          });
          if (!inv[0].ext) resolvedInvokeMember = true;
        } else {
          node.args.forEach(arg => { if (arg.value.kind === 'lambda') this.infer(arg.value, scope, { ...ctx, inExpression: true }); });
          if (callee !== UNKNOWN) this.report(node.callee, `Expression of type ${callee} cannot be invoked as a function`);
          return UNKNOWN;
        }
      }
    }
    const signature = this.matchSignatures(node.args, rawTypes, signatures, env);
    const chosenExt = extSigMap.get(signature);
    if (chosenExt) {
      env = new Map(chosenExt.env);
      this.resolvedExtensions.set(node, chosenExt.ext);
    } else {
      const chosenOv = ovSigMap.get(signature);
      if (chosenOv) this.resolvedOverloads.set(node, chosenOv);
      if (resolvedInvokeMember) this.invokeCalls.add(node);
    }
    if (signature.ctorIndex !== undefined) this.callCtorIndices.set(node, signature.ctorIndex);
    const fixed = new Set(env.keys());
    signature.generics?.forEach((key, i) => { if (node.typeArgs[i]) { env.set(key, clean(node.typeArgs[i])); fixed.add(key); } });
    if (expected) { bind(signature.result, expected, env, this.supertypes); for (const key of env.keys()) fixed.add(key); }
    const inferBinding = (pattern: string, type: string) => {
      const updates = new Map(env);
      bind(pattern, type, updates, this.supertypes);
      for (const [key, value] of updates) if (!fixed.has(key)) env.set(key, value);
    };
    node.args.forEach((arg, i) => {
      const idx = this.argParamIndex(signature, node.args, i);
      const pattern = signature.params[idx];
      if (!pattern || rawTypes[i] === undefined) return;
      if (idx === signature.varargIndex) {
        if (arg.spread || arg.name) inferBinding(signature.varargElement!, elementType(rawTypes[i]!));
        else inferBinding(signature.varargElement!, rawTypes[i]!);
      } else if (signature.variadic && arg.spread) {
        inferBinding(pattern, elementType(rawTypes[i]!));
      } else {
        inferBinding(pattern, rawTypes[i]!);
      }
    });
    const used = new Set<number>();
    let usedNamedVararg = false;
    node.args.forEach((arg, i) => {
      const index = this.argParamIndex(signature, node.args, i), pattern = signature.params[index];
      if (!pattern) {
        this.report(arg.value, arg.name ? `Cannot find a parameter with this name: ${arg.name}` : 'Too many arguments');
        if (rawTypes[i] === undefined) this.infer(arg.value, scope, ctx);
        return;
      }
      if (arg.spread && index !== signature.varargIndex && !signature.variadic) {
        this.report(arg.value, "The spread operator ('*') can only be applied to a 'vararg' parameter");
      }
      if (index === signature.varargIndex) {
        if (usedNamedVararg || (arg.name && !arg.spread && used.has(index))) {
          this.report(arg.value, `An argument is already passed for parameter ${signature.names?.[index] ?? index + 1}`);
        }
        if (arg.name && !arg.spread) usedNamedVararg = true;
      } else if (used.has(index) && !signature.variadic) {
        this.report(arg.value, `An argument is already passed for parameter ${signature.names?.[index] ?? index + 1}`);
      }
      used.add(index);
      const expectedPattern = index === signature.varargIndex
        ? (arg.spread || arg.name ? signature.varargArray! : signature.varargElement!)
        : (signature.variadic && arg.spread ? varargArrayType(pattern) : pattern);
      const target = substitute(expectedPattern, env);
      let resolvedReceiver = lambdaReceiver;
      if (!resolvedReceiver && label) {
        if (label === 'sequence') resolvedReceiver = generic('SequenceScope', env.get('$T') ?? UNKNOWN);
        else if (label === 'flow') resolvedReceiver = generic('FlowCollector', env.get('$T') ?? UNKNOWN);
        else if (label === 'runBlocking' || label === 'coroutineScope') resolvedReceiver = 'CoroutineScope';
        else if (label === 'with') resolvedReceiver = rawTypes[0];
      }
      const isInlineLambda = !!(signature.isInline && signature.inlineLambdaFlags?.[index] && arg.value.kind === 'lambda');
      if (isInlineLambda) this.inlineLambdaArgs.add(arg.value);
      const actual = rawTypes[i] ?? (arg.value.kind === 'lambda'
        ? this.lambda(arg.value, scope, ctx, target, resolvedReceiver, label)
        : this.infer(arg.value, scope, ctx, target));
      if (arg.value.kind === 'lambda') inferBinding(expectedPattern, actual);
      this.mismatch(arg.value, actual, substitute(expectedPattern, env));
    });
    signature.params.forEach((_, i) => {
      if (!used.has(i) && !signature.optional?.includes(i) && !signature.variadic && signature.varargIndex !== i) {
        this.report(node.callee, `No value passed for parameter ${signature.names?.[i] ?? i + 1}`);
      }
    });
    if (signature.varargIndex !== undefined && signature.varargElement) {
      const elemType = substitute(signature.varargElement, env);
      this.varargCalls.set(node, { paramIndex: signature.varargIndex, arrayType: varargArrayType(elemType), totalParams: signature.params.length });
    }
    const result = substitute(signature.result, env).replace(/Unknown\?/g, UNKNOWN);
    if (signature.names) this.callParamNames.set(node, signature.names);
    const fnT = fnType(signature.params.map(p => substitute(p, env)), result);
    this.types.set(node.callee, fnT);
    return safe ? nullable(result) : result;
  }
  private lambda(node: Extract<Node, { kind: 'lambda' }>, parent: Scope, ctx: Context, expected?: string, receiver?: string, label?: string): string {
    const target = expected && functionParts(expected), scope = this.scope(parent, node.body);
    scope.receiver = receiver;
    const params = node.params.map((param, i) => param.type === UNKNOWN ? target ? target.params[i] ?? UNKNOWN : UNKNOWN : clean(param.type));
    if (node.params.length) {
      node.params.forEach((param, i) => {
        if (param.destructured?.length) {
          this.add(scope, param.name, params[i], true, 'parameter', param);
          param.destructured.forEach((part, j) => {
            if (part.name === '_' || part.name === '$_skip') return;
            const partType = part.type ? clean(part.type) : this.destructured(params[i], j, param.destructured!.length, scope, true, param);
            this.add(scope, part.name, partType, true, 'parameter', param);
          });
        } else {
          this.add(scope, param.name, params[i], true, 'parameter', param);
        }
      });
    } else if (target && target.params.length === 1) {
      params.push(target.params[0]);
      this.add(scope, 'it', target.params[0], true, 'parameter', { start: node.start, end: node.start + 1 });
    }
    const resultExpected = target ? target.result : undefined;
    const nextLabels = new Map(ctx.lambdaLabels ?? []);
    if (label) nextLabels.set(label, resultExpected);
    const lambdaReturns: string[] = [];
    const inInline = this.inlineLambdaArgs.has(node) || (!!label && inlineLambdaBuilders.has(label));
    const inAsync = ctx.inAsyncBoundary || (!!label && asyncLambdaBuilders.has(label));
    const bodyType = this.infer(node.body, scope, {
      ...ctx,
      inExpression: false,
      inLambda: true,
      lambdaReturnType: resultExpected,
      lambdaLabel: label,
      lambdaLabels: nextLabels,
      lambdaReturns,
      inInlineLambda: inInline,
      inAsyncBoundary: inAsync,
    }, resultExpected);
    // Kotlin coerces the last expression to Unit for a Unit-returning lambda.
    if (resultExpected !== 'Unit') this.mismatch(this.lastExpression(node.body), bodyType, resultExpected);
    let combined = bodyType;
    if (lambdaReturns.length > 0) {
      combined = lambdaReturns.reduce((acc, t) => this.commonType(acc, t), this.exitsBlock(node.body) ? 'Nothing' : bodyType);
    }
    const result = fnType(params, resultExpected === 'Unit' ? 'Unit' : combined);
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
  private findTypeParamBound(typeName: string, scope: Scope): string | undefined {
    let cur: Scope | undefined = scope;
    while (cur) {
      if (cur.typeParams?.has(typeName)) return cur.typeParamBounds?.get(typeName) ?? 'Any?';
      cur = cur.parent;
    }
    return undefined;
  }
  private resolveIndexSet(indexNode: Extract<Node, { kind: 'index' }>, rhsType: string, scope: Scope, reportMissing: boolean) {
    const objType = this.types.get(indexNode.object) ?? UNKNOWN;
    const objBase = typeParts(objType).base;
    const idxNodes = [indexNode.index, ...(indexNode.extraIndices ?? [])];
    const idxTypes = idxNodes.map(n => this.types.get(n) ?? UNKNOWN);
    const builtinMutableIdx = !indexNode.extraIndices?.length && (
      ['MutableMap', 'HashMap', 'LinkedHashMap', 'TreeMap', 'MutableList', 'ArrayList', 'StringBuilder', 'Array'].includes(objBase) ||
      primitiveArrays.has(objBase)
    );
    if (builtinMutableIdx || objType === UNKNOWN) return true;
    const setOp = this.resolveOperator(objType, ['set'], [...idxTypes, rhsType], scope);
    if (setOp) {
      if (setOp.ext) this.indexSetExtensions.set(indexNode, setOp.ext);
      else if (setOp.overloadKey) this.indexSetOverloads.set(indexNode, setOp.overloadKey);
      return true;
    }
    if (reportMissing) this.report(indexNode, `No 'set' operator method providing array access on '${objType}'`);
    return false;
  }
  private isKnownType(type: string, scope: Scope): boolean {
    const plain = nonNull(type);
    const { base } = typeParts(plain);
    if (['Any', 'Nothing', 'Unit', 'String', 'CharSequence', 'Char', 'Boolean', 'Int', 'Byte', 'Short', 'Double', 'Float', 'Number', 'Long', 'Array', 'IntArray', 'LongArray', 'CharArray', 'BooleanArray', 'ByteArray', 'ShortArray', 'FloatArray', 'DoubleArray', 'Sequence', 'Iterable', 'Collection', 'MutableCollection', 'List', 'MutableList', 'Set', 'MutableSet', 'Map', 'MutableMap', 'ArrayList', 'HashMap', 'HashSet', 'LinkedHashMap', 'LinkedHashSet', 'ArrayDeque', 'Pair', 'Triple', 'Regex', 'RegexOption', 'StringBuilder', 'IntRange', 'LongRange', 'CharRange', 'PriorityQueue', 'TreeMap', 'TreeSet', 'Comparable', 'Comparator', 'Entry', 'Map.Entry', 'IndexedValue', 'MatchResult', 'Job', 'Deferred', 'Flow', 'Mutex', 'Throwable', 'Error', 'Exception', 'RuntimeException', 'IllegalArgumentException', 'IllegalStateException', 'UnsupportedOperationException', 'IndexOutOfBoundsException', 'NoSuchElementException', 'NullPointerException', 'ArithmeticException', 'ClassCastException', 'AssertionError', 'NumberFormatException', 'NotImplementedError'].includes(base)) return true;
    let cur: Scope | undefined = scope;
    while (cur) {
      if (cur.typeParams?.has(base)) return true;
      cur = cur.parent;
    }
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
    if (op === '+' && left === 'String') return 'String';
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
        const pref = this.lookupPreferred(scope, node.name);
        const binding = pref.binding;
        const recvAtZero = pref.outerDepth !== undefined && pref.outerDepth >= 1 ? this.receiver(scope) : undefined;
        const zeroProp = recvAtZero ? this.property(recvAtZero, node.name, scope) : undefined;
        const zeroMeth = recvAtZero && !zeroProp ? this.method(recvAtZero, node.name) : undefined;
        if (zeroProp || zeroMeth) {
          this.implicitMembers.add(node);
          this.extImplicitMembers.add(node);
          result = zeroProp ?? fnType(zeroMeth!.signatures[0].params.map(p => substitute(p, zeroMeth!.env)), substitute(zeroMeth!.signatures[0].result, zeroMeth!.env));
          break;
        }
        if (binding) this.trackPrivate(node, binding);
        if (binding && pref.outerDepth === -1) {
          this.companionImplicitMembers.add(node);
          result = this.bindingType(binding);
        } else if (binding && pref.outerDepth !== undefined) {
          this.implicitMembers.add(node);
          if (pref.outerDepth > 0) this.implicitMemberDepths.set(node, pref.outerDepth);
          result = this.refined(scope, node.name) ?? this.bindingType(binding);
        } else if (binding) {
          result = binding.info.kind === 'class' && binding.declaration?.kind === 'class' && !binding.declaration.object
            ? `${binding.info.type}.$Static`
            : this.refined(scope, node.name) ?? this.bindingType(binding);
        } else if (node.name === 'this') result = this.receiver(scope) ?? UNKNOWN;
        else if (node.name === 'super') { const recv = this.receiver(scope); result = recv ? `${recv}.$Super` : UNKNOWN; }
        else {
          const builtinFns = ownGet(functions, node.name);
          if (builtinFns) { const signature = builtinFns[0]; result = fnType(signature.params, signature.result); }
          else if (numbers.has(node.name) || ['Char', 'Boolean', 'String'].includes(node.name)) result = `${node.name}.Companion`;
          else if (node.name === 'Math') result = 'Math.Companion';
          else {
            let resolved = false;
            for (const { recv, depth } of this.innerReceivers(scope, this.receiver(scope))) {
              const property = this.property(recv, node.name, scope);
              const method = this.method(recv, node.name);
              const compBind = !property && !method ? this.classBinding(recv, scope)?.companion?.members?.bindings.get(node.name) : undefined;
              if (property) {
                this.implicitMembers.add(node);
                if (depth > 0) this.implicitMemberDepths.set(node, depth);
                result = property; resolved = true; break;
              }
              if (method) {
                this.implicitMembers.add(node);
                if (depth > 0) this.implicitMemberDepths.set(node, depth);
                result = fnType(method.signatures[0].params.map(p => substitute(p, method.env)), substitute(method.signatures[0].result, method.env));
                resolved = true; break;
              }
              if (compBind) {
                this.companionImplicitMembers.add(node);
                result = this.bindingType(compBind); resolved = true; break;
              }
            }
            if (!resolved) this.report(node, `Unresolved reference: ${node.name}`);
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
        let getterType: string | undefined;
        if (node.getter) {
          const gScope = this.scope(scope, node.getter.body);
          if (declared || node.init) this.add(gScope, 'field', declared ?? actual, true, 'variable', node);
          getterType = this.infer(node.getter.body, gScope, { returnType: declared, inExpression: node.getter.expressionBody }, declared);
          this.mismatch(node.getter.body, getterType, declared);
        }
        const resolvedPropType = declared ?? (node.init ? actual : getterType);
        if (node.setter) {
          const sScope = this.scope(scope, node.setter.body);
          this.add(sScope, node.setter.param ?? 'value', resolvedPropType ?? UNKNOWN, true, 'parameter', node);
          this.add(sScope, 'field', resolvedPropType ?? UNKNOWN, false, 'variable', node);
          this.infer(node.setter.body, sScope, { returnType: 'Unit', inExpression: node.setter.expressionBody });
        }
        const isDestr = !!node.destructured || node.names.length > 1;
        node.names.forEach((name, i) => {
          if (name === '$_skip') return;
          const type = declared ?? (node.getter && !node.init ? getterType ?? UNKNOWN : this.destructured(actual, i, node.names.length, scope, isDestr, node.init ?? node));
          const existing = scope.bindings.get(name);
          if (existing?.declaration === node) existing.info.type = type;
          else this.add(scope, name, type, !node.mutable, 'variable', node, node);
        });
        result = 'Unit'; break;
      }
      case 'function': this.prepare([node], scope); this.checkFunction(this.declarations.get(node)!); result = this.declarations.get(node)!.info.type; break;
      case 'class': this.prepare([node], scope); this.checkClass(this.declarations.get(node)!); result = node.name; break;
      case 'init': this.infer(node.body, this.scope(scope, node.body), { ...ctx, returnType: 'Unit', inExpression: false }); result = 'Unit'; break;
      case 'constructor': {
        const ctorScope = this.scope(scope, node);
        this.parameters(node.params, ctorScope, {});
        const ownerType = this.receiver(scope);
        const ownerCls = ownerType ? this.classBinding(ownerType, scope) : undefined;
        if (node.delegateKind === 'this' && ownerCls?.constructors?.length) {
          const idx = this.checkCtorDelegation(node, ownerCls.constructors, ctorScope, ctx);
          if (idx !== undefined) this.callCtorIndices.set(node, idx);
        } else if (node.delegateKind === 'super' && ownerType) {
          const baseCls = (this.supertypes.get(typeParts(ownerType).base) ?? [])
            .map(s => this.classBinding(s, scope))
            .find(b => b?.declaration?.kind === 'class' && !(b.declaration as ClassNode).isInterface);
          if (baseCls?.constructors?.length) {
            const idx = this.checkCtorDelegation(node, baseCls.constructors, ctorScope, ctx);
            if (idx !== undefined) this.callCtorIndices.set(node, idx);
          } else {
            node.delegateArgs.forEach(a => this.infer(a.value, ctorScope, { ...ctx, inExpression: true }));
          }
        } else {
          node.delegateArgs.forEach(a => this.infer(a.value, ctorScope, { ...ctx, inExpression: true }));
        }
        if (node.body) this.infer(node.body, ctorScope, { returnType: 'Unit', inExpression: false });
        result = 'Unit'; break;
      }
      case 'objectExpr': {
        const clsName = `$Anon_${node.start}`;
        if (node.bases.length) this.supertypes.set(clsName, node.bases.map(b => clean(b.type)));
        const binding = this.add(scope, clsName, clsName, true, 'class', node, node);
        const members = this.scope(scope, node);
        members.receiver = clsName;
        members.isClassScope = clsName;
        binding.members = members;
        for (const m of node.members) {
          if (m.kind === 'function' || m.kind === 'variable') this.classMemberDecls.add(m);
        }
        for (const s of node.bases) {
          const baseId = typeParts(s.type).base;
          const baseCls = this.classBinding(baseId, scope);
          if (!baseCls && !['Comparable', 'Comparator', 'Iterable', 'MutableIterable', 'Iterator', 'MutableIterator'].includes(baseId) && this.isKnownType(baseId, scope)) {
            this.report(s, `Inheriting from '${baseId}' is not yet supported in Epik local execution`, 'subclass-builtin');
          } else if (!baseCls && !this.isKnownType(baseId, scope)) {
            this.report(s, `Unresolved reference: ${baseId}`);
          }
          if (s.hasArgs) this.infer(s.node, scope, { ...ctx, inExpression: true });
        }
        this.statements(node.members, members, {}, undefined, clsName);
        result = clsName; break;
      }
      case 'member': result = this.inferMember(node, scope, ctx); break;
      case 'call': result = this.call(node, scope, ctx, expected); break;
      case 'index': {
        const object = this.infer(node.object, scope, ctx), { base, args } = typeParts(object);
        this.dereference(node.object, object);
        const indexNodes = [node.index, ...(node.extraIndices ?? [])];
        const indexTypes = indexNodes.map(n => this.infer(n, scope, ctx));
        const builtinIndexable = !node.extraIndices?.length && (
          mapBases.has(base) || listBases.has(base) || primitiveArrays.has(base) ||
          ['Array', 'String', 'CharSequence', 'StringBuilder', 'MatchGroupCollection'].includes(base)
        );
        if (builtinIndexable) {
          this.mismatch(node.index, indexTypes[0], mapBases.has(base) ? args[0] ?? UNKNOWN : 'Int');
          result = mapBases.has(base) ? nullable(args[1] ?? UNKNOWN) : elementType(object);
        } else {
          const getOp = this.resolveOperator(object, ['get'], indexTypes, scope);
          if (getOp) {
            if (getOp.ext) this.resolvedExtensions.set(node, getOp.ext);
            else if (getOp.overloadKey) this.resolvedOverloads.set(node, getOp.overloadKey);
            result = substitute(getOp.sig.result, getOp.env);
          } else if (object === UNKNOWN) {
            this.mismatch(node.index, indexTypes[0], 'Int');
            result = UNKNOWN;
          } else {
            this.report(node, `No 'get' operator method providing array access on '${object}'`);
            result = UNKNOWN;
          }
        }
        break;
      }
      case 'unary': {
        if (node.op === 'is' || node.op === '!is') {
          const type = node.operand.kind === 'identifier' ? clean(node.operand.name) : UNKNOWN;
          const parts = typeParts(type);
          if (parts.args.some(a => a !== '*') || this.findTypeParamBound(parts.base, scope) !== undefined) {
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
        const opMethodName = unaryOpNames[node.op];
        const builtinUnary = node.op === '!!' || node.op === 'in' || node.op === '!in' ||
          (node.op === '!' && operand === 'Boolean') ||
          ((node.op === '+' || node.op === '-') && (numbers.has(nonNull(operand)) || operand === UNKNOWN)) ||
          ((node.op === '++' || node.op === '--') && (numbers.has(nonNull(operand)) || nonNull(operand) === 'Char' || operand === UNKNOWN));
        if (node.op === '!') {
          const unaryOp = !builtinUnary ? this.resolveOperator(operand, ['not'], [], scope) : undefined;
          if (unaryOp) {
            if (unaryOp.ext) this.resolvedExtensions.set(node, unaryOp.ext);
            result = substitute(unaryOp.sig.result, unaryOp.env);
          } else { this.mismatch(node.operand, operand, 'Boolean'); result = 'Boolean'; }
        } else if (node.op === '!!') result = nonNull(operand);
        else if (node.op === 'in' || node.op === '!in') result = 'Boolean';
        else if (!builtinUnary && opMethodName) {
          const unaryOp = this.resolveOperator(operand, [opMethodName], [], scope);
          if (unaryOp) {
            if (unaryOp.ext) this.resolvedExtensions.set(node, unaryOp.ext);
            result = substitute(unaryOp.sig.result, unaryOp.env);
          } else {
            this.report(node, `Operator '${node.op}' cannot be applied to '${operand}'`);
            result = UNKNOWN;
          }
        } else result = operand;
        if ((node.op === '++' || node.op === '--') && node.operand.kind === 'index') {
          this.resolveIndexSet(node.operand, result !== UNKNOWN ? result : operand, scope, true);
        }
        break;
      }
      case 'binary': {
        const exprCtx = { ...ctx, inExpression: true };
        const left = this.infer(node.left, scope, exprCtx);
        if (['is', '!is', 'as'].includes(node.op)) {
          const type = node.right.kind === 'identifier' ? clean(node.right.name) : UNKNOWN;
          const parts = typeParts(type);
          const tpBound = this.findTypeParamBound(parts.base, scope);
          if (node.op !== 'as' && (parts.args.some(a => a !== '*') || tpBound !== undefined)) {
            this.report(node.right, `Cannot check for instance of erased type: ${type}`);
          } else if (node.op === 'as' && tpBound !== undefined) {
            const erasedTarget = type.endsWith('?') ? nullable(tpBound) : tpBound;
            this.erasedCastTargets.set(node, erasedTarget);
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
          const assignInfo = assignOpNames[node.op];
          let handledAssign = false;
          if (assignInfo && left !== UNKNOWN) {
            const leftParts = typeParts(nonNull(left));
            const isBuiltinMut = (node.op === '+=' || node.op === '-=') && (
              ['MutableList', 'ArrayList', 'MutableSet', 'HashSet', 'LinkedHashSet', 'MutableCollection', 'ArrayDeque', 'MutableMap', 'HashMap', 'LinkedHashMap'].includes(leftParts.base) ||
              (node.op === '+=' && leftParts.base === 'StringBuilder')
            );
            const opAssign = !isBuiltinMut ? this.resolveOperator(left, [assignInfo.assign], [right], scope) : undefined;
            const leftIsVal = node.left.kind === 'identifier' ? !!this.lookup(scope, node.left.name)?.info.isVal
              : node.left.kind === 'member' ? !!this.memberBinding(this.types.get(node.left.object) ?? UNKNOWN, node.left.name, scope)?.info.isVal
              : false;
            const regularArith = this.arithmetic(node.op[0], left, right);
            if (opAssign) {
              if (opAssign.ext) this.resolvedExtensions.set(node, opAssign.ext);
              else this.assignOpNodes.set(node, assignInfo.assign);
              handledAssign = true;
            } else if (isBuiltinMut && (leftIsVal || regularArith === UNKNOWN)) {
              this.assignOpNodes.set(node, assignInfo.assign);
              handledAssign = true;
            }
          }
          if (!handledAssign) {
            this.writable(node.left, scope);
            let rhsType = node.op === '=' ? right : this.arithmetic(node.op[0], left, right);
            if (assignInfo && rhsType === UNKNOWN && left !== UNKNOWN) {
              const binOp = this.resolveOperator(left, [assignInfo.binary], [right], scope);
              if (binOp) {
                if (binOp.ext) this.resolvedExtensions.set(node, binOp.ext);
                rhsType = substitute(binOp.sig.result, binOp.env);
              }
            }
            if (node.left.kind === 'index') {
              const objType = this.types.get(node.left.object) ?? UNKNOWN;
              const objBase = typeParts(objType).base;
              const builtinMutableIdx = !node.left.extraIndices?.length && (
                ['MutableMap', 'HashMap', 'LinkedHashMap', 'TreeMap', 'MutableList', 'ArrayList', 'StringBuilder', 'Array'].includes(objBase) ||
                primitiveArrays.has(objBase)
              );
              if (!builtinMutableIdx && objType !== UNKNOWN) {
                this.resolveIndexSet(node.left, rhsType !== UNKNOWN ? rhsType : right, scope, node.op === '=');
              } else {
                this.mismatch(node.right, rhsType, target);
              }
            } else {
              this.mismatch(node.right, rhsType, target);
            }
            if (node.op === '=' && node.left.kind === 'identifier') {
              const binding = this.lookup(scope, node.left.name);
              if (binding) {
                const baseType = binding.info.type;
                scope.refinements.set(
                  node.left.name,
                  !rhsType.endsWith('?') && rhsType !== UNKNOWN && rhsType !== 'Nothing' && compatible(rhsType, baseType, this.supertypes)
                    ? rhsType
                    : baseType,
                );
              }
            }
          }
          result = 'Unit';
        } else if (['&&', '||'].includes(node.op)) {
          this.mismatch(node.left, left, 'Boolean'); this.mismatch(node.right, right, 'Boolean'); result = 'Boolean';
        } else if (['in', '!in'].includes(node.op)) {
          if (right !== UNKNOWN) {
            const rb = typeParts(nonNull(right)).base;
            const elemT = elementType(nonNull(right));
            const builtinMatchesElem = (rb.endsWith('Range') || rb.endsWith('Progression') || listBases.has(rb) || mapBases.has(rb) || primitiveArrays.has(rb) || rb === 'Array' || rb === 'String' || rb === 'CharSequence') &&
              (elemT === UNKNOWN || left === UNKNOWN || compatible(left, elemT, this.supertypes) || (numbers.has(nonNull(left)) && numbers.has(elemT)));
            if (!builtinMatchesElem) {
              const inOp = this.resolveOperator(right, ['contains'], [left], scope);
              if (inOp?.ext) this.resolvedExtensions.set(node, inOp.ext);
            }
          }
          result = 'Boolean';
        } else if (['<', '>', '<=', '>='].includes(node.op)) {
          if (left !== UNKNOWN && (!numbers.has(left) || !numbers.has(right))) {
            const cmpOp = this.resolveOperator(left, ['compareTo'], [right], scope);
            if (cmpOp?.ext) this.resolvedExtensions.set(node, cmpOp.ext);
          }
          result = 'Boolean';
        } else if (['==', '!=', '===', '!=='].includes(node.op)) result = 'Boolean';
        else if (node.op === '?:') result = this.commonType(nonNull(left), right);
        else if (node.op === 'to') result = generic('Pair', left, right);
        else if (['..', '..<', 'until', 'downTo'].includes(node.op)) {
          const validRangeEnd = (t: string) => t === UNKNOWN || ['Int', 'Long', 'Char', 'Byte', 'Short'].includes(nonNull(t));
          const opRes = (node.op === '..' || node.op === '..<') && (!validRangeEnd(left) || !validRangeEnd(right))
            ? this.resolveOperator(left, binaryOpNames[node.op], [right], scope)
            : undefined;
          if (opRes) {
            if (opRes.ext) this.resolvedExtensions.set(node, opRes.ext);
            result = substitute(opRes.sig.result, opRes.env);
          } else if (!validRangeEnd(left) || !validRangeEnd(right)) {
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
        else {
          this.dereference(node.left, left); this.dereference(node.right, right);
          const arith = this.arithmetic(node.op, nonNull(left), nonNull(right));
          if (arith !== UNKNOWN) {
            result = arith;
          } else {
            const opRes = this.resolveOperator(left, binaryOpNames[node.op] ?? [], [right], scope);
            if (opRes) {
              if (opRes.ext) this.resolvedExtensions.set(node, opRes.ext);
              result = substitute(opRes.sig.result, opRes.env);
            } else {
              result = UNKNOWN;
            }
          }
        }
        break;
      }
      case 'lambda': result = this.lambda(node, scope, ctx, expected); break;
      case 'if': {
        this.mismatch(node.condition, this.infer(node.condition, scope, { ...ctx, inExpression: true }), 'Boolean');
        const then = this.infer(node.then, this.branchScope(scope, node.then, node.condition), ctx, expected);
        const otherwise = node.otherwise ? this.infer(node.otherwise, this.branchScope(scope, node.otherwise, node.condition, false), ctx, expected) : 'Unit';
        result = this.commonType(then, otherwise); break;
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
            else if (condition.kind === 'unary' && ['is', '!is'].includes(condition.op) && condition.operand.kind === 'identifier') {
              const condName = clean(condition.operand.name);
              const condCls = this.classBinding(condName, subjectScope);
              const canonCond = condCls ? (this.qualNames.get(condCls) ?? typeParts(condName).base) : typeParts(condName).base;
              this.whenIsTargetTypes.set(condition, canonCond);
            } else if (condition.kind === 'unary' && ['in', '!in'].includes(condition.op)) {
              const subjType = this.whenBranchSubjectTypes.get(branch) ?? baseSubjectType ?? UNKNOWN;
              const rangeType = this.types.get(condition.operand) ?? UNKNOWN;
              if (rangeType !== UNKNOWN) {
                const rb = typeParts(nonNull(rangeType)).base;
                const elemT = elementType(nonNull(rangeType));
                const builtinContains = (rb.endsWith('Range') || rb.endsWith('Progression') || listBases.has(rb) || mapBases.has(rb) || primitiveArrays.has(rb) || rb === 'Array' || rb === 'String' || rb === 'CharSequence') &&
                  (elemT === UNKNOWN || subjType === UNKNOWN || compatible(subjType, elemT, this.supertypes) || (numbers.has(nonNull(subjType)) && numbers.has(elemT)));
                if (!builtinContains) {
                  const inOp = this.resolveOperator(rangeType, ['contains'], [subjType], scope);
                  if (inOp?.ext) this.resolvedExtensions.set(condition, inOp.ext);
                }
              }
            } else if (condition.kind === 'member' || condition.kind === 'identifier') {
              const objType = condition.kind === 'member' ? nonNull(this.types.get(condition.object) ?? '').replace(/\.\$Static$/, '') : typeParts(nonNull(type)).base;
              const entryOwner = this.classDeclsByQual.get(objType);
              if (entryOwner?.node.enumEntries.some(e => e.name === condition.name)) {
                this.whenEnumTargets.set(condition, { enumType: objType, entryName: condition.name });
              }
            }
          }
          if (branch.conditions.length === 1) {
            const condition = branch.conditions[0];
            if (!node.subject) this.refine(inner, condition, true);
            else if (node.subject.kind === 'identifier' && condition.kind === 'unary' && condition.op === 'is' && condition.operand.kind === 'identifier') {
              const canonCond = this.whenIsTargetTypes.get(condition) ?? clean(condition.operand.name);
              inner.refinements.set(node.subject.name, canonCond);
            } else if (node.subject.kind === 'identifier' && condition.kind === 'unary' && condition.op === '!is' && condition.operand.kind === 'identifier') {
              const canonCond = this.whenIsTargetTypes.get(condition) ?? clean(condition.operand.name);
              const excluded = this.scope(subjectScope, branch.body);
              excluded.refinements.set(node.subject.name, canonCond);
              subjectScope = excluded;
            } else if (node.subject.kind === 'identifier' && (condition.kind === 'identifier' || condition.kind === 'member')) {
              const cType = nonNull(this.types.get(condition) ?? '');
              if (this.classDeclsByQual.get(cType)?.node.object) inner.refinements.set(node.subject.name, cType);
            }
          }
          result = this.commonType(result, this.infer(branch.body, inner, ctx, expected));
        }
        if (!this.exhaustive(node)) result = this.commonType(result, 'Unit');
        break;
      }
      case 'for': {
        const iterable = this.infer(node.iterable, scope, { ...ctx, inExpression: true }), inner = this.scope(scope, node.body);
        let item = elementType(iterable);
        if (item === UNKNOWN && iterable !== UNKNOWN) {
          const iterOp = this.resolveOperator(iterable, ['iterator'], [], scope);
          if (iterOp) {
            const iterType = substitute(iterOp.sig.result, iterOp.env);
            const hasNextOp = this.resolveOperator(iterType, ['hasNext'], [], scope);
            const nextOp = this.resolveOperator(iterType, ['next'], [], scope);
            if (iterOp.ext || hasNextOp?.ext || nextOp?.ext) {
              this.forIteratorOps.set(node, {
                ...(iterOp.ext ? { iterator: iterOp.ext } : {}),
                ...(hasNextOp?.ext ? { hasNext: hasNextOp.ext } : {}),
                ...(nextOp?.ext ? { next: nextOp.ext } : {}),
              });
            }
            const iterParts = typeParts(iterType);
            if (nextOp) item = substitute(nextOp.sig.result, nextOp.env);
            else if (iterParts.base === 'Iterator' || iterParts.base === 'MutableIterator') item = iterParts.args[0] ?? UNKNOWN;
            else {
              const nextBind = this.memberBinding(iterType, 'next', scope);
              if (nextBind) item = this.bindingType(nextBind);
            }
          }
        }
        this.dereference(node.iterable, iterable);
        const isDestr = !!node.destructured || node.names.length > 1;
        node.names.forEach((name, i) => {
          if (name !== '$_skip') this.add(inner, name, this.destructured(item, i, node.names.length, scope, isDestr, node.iterable), true, 'variable', { start: node.start, end: node.iterable.start });
        });
        this.infer(node.body, inner, { ...ctx, inExpression: false, inLambda: false }); result = 'Unit'; break;
      }
      case 'while': this.mismatch(node.condition, this.infer(node.condition, scope, { ...ctx, inExpression: true }), 'Boolean'); this.infer(node.body, this.branchScope(scope, node.body, node.condition), { ...ctx, inExpression: false, inLambda: false }); result = 'Unit'; break;
      case 'return': {
        let target: string | undefined;
        if (!node.label && ctx.inLambda) {
          if (ctx.inAsyncBoundary) {
            this.report(node, "Non-local 'return' across a coroutine or sequence boundary is not yet supported in Epik local execution", 'non-local-return');
          } else if (ctx.inInlineLambda) {
            target = ctx.returnType;
          } else {
            this.report(node, "'return' is not allowed here");
          }
        } else if (node.label) {
          target = ctx.lambdaLabels?.get(node.label) ?? ctx.lambdaReturnType;
        } else {
          target = ctx.returnType;
        }
        const actual = node.value ? this.infer(node.value, scope, { ...ctx, inExpression: true }, target) : 'Unit';
        this.mismatch(node.value ?? node, actual, target);
        if (node.label && ctx.lambdaReturns && node.label === ctx.lambdaLabel) ctx.lambdaReturns.push(actual);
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
          result = this.commonType(result, this.infer(clause.body, inner, ctx, expected));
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
    if (!type || type === UNKNOWN) return false;
    const isNull = type.endsWith('?');
    const base = typeParts(nonNull(type)).base;
    const hasNull = conditions.some(c => c.kind === 'literal' && c.literalType === 'Nothing?') ||
      conditions.some(c => c.kind === 'unary' && c.op === 'is' && c.operand.kind === 'identifier' && c.operand.name.endsWith('?'));
    if (isNull && !hasNull) return false;
    if (base === 'Boolean') {
      return ['true', 'false'].every(value => conditions.some(condition => condition.kind === 'literal' && condition.value === value));
    }
    const clsInfo = this.classDeclsByQual.get(base);
    if (clsInfo?.node.enumEntries.length) {
      return clsInfo.node.enumEntries.every(entry => conditions.some(c => {
        const hit = this.whenEnumTargets.get(c);
        if (hit) return hit.enumType === base && hit.entryName === entry.name;
        return (c.kind === 'member' && c.name === entry.name) || (c.kind === 'identifier' && c.name === entry.name);
      }));
    }
    if (clsInfo?.node.sealed) {
      const covered = new Set<string>();
      for (const c of conditions) {
        if (c.kind === 'unary' && c.op === 'is' && c.operand.kind === 'identifier') {
          covered.add(this.whenIsTargetTypes.get(c) ?? typeParts(clean(c.operand.name)).base);
        } else if (c.kind === 'identifier' || c.kind === 'member') {
          const cType = typeParts(nonNull(this.types.get(c) ?? '')).base;
          if (cType && this.classDeclsByQual.get(cType)?.node.object) covered.add(cType);
        }
      }
      const isCovered = (qual: string, visited = new Set<string>()): boolean => {
        if (covered.has(qual)) return true;
        if (visited.has(qual)) return false;
        visited.add(qual);
        const entry = this.classDeclsByQual.get(qual);
        if (!entry?.node.sealed) return false;
        const subs = [...(this.directSubclasses.get(qual) ?? [])];
        return subs.length > 0 && subs.every(sub => isCovered(sub, visited));
      };
      return isCovered(base);
    }
    return false;
  }
  private exitsBlock(node: Node): boolean {
    switch (node.kind) {
      case 'return': case 'throw': case 'break': case 'continue': return true;
      case 'call': return this.types.get(node) === 'Nothing';
      case 'block': return node.statements.some(statement => this.exitsBlock(statement));
      case 'if': return !!node.otherwise && this.exitsBlock(node.then) && this.exitsBlock(node.otherwise);
      case 'when': return this.exhaustive(node) && node.branches.every(branch => this.exitsBlock(branch.body));
      case 'try': return !!node.finallyBody && this.exitsBlock(node.finallyBody) || this.exitsBlock(node.body) && node.catches.every(clause => this.exitsBlock(clause.body));
      case 'while': return node.condition.kind === 'literal' && node.condition.value === 'true' && !this.hasBreak(node.body);
      default: return false;
    }
  }
  private terminates(node: Node): boolean {
    switch (node.kind) {
      case 'return': return !node.label;
      case 'throw': return true;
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
