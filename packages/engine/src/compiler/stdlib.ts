import K from 'kotlin';
import { PriorityQueue, TreeMap, TreeSet } from './java-util-prelude.js';

// Exact public exports of npm kotlin@1.9.25. No dynamic export-name lookup is
// performed on Kotlin program input. Inline wrappers are called normally: their
// JS function.length is often zero, even when they require arguments.
const C = K.kotlin.collections;
const S = K.kotlin.sequences;
const T = K.kotlin.text;
const G = K.kotlin.ranges;
const P = K.kotlin.comparisons;
const M = K.kotlin.math;
type Args = any[];
type Dispatch = Record<string, string>;
const own = (o: object, key: string) => Object.prototype.hasOwnProperty.call(o, key);
const forbidden = new Set(['constructor', '__proto__', 'prototype', 'caller', 'callee', 'arguments', '__defineGetter__', '__defineSetter__', '__lookupGetter__', '__lookupSetter__']);
const safeName = (name: string) => {
  if (typeof name !== 'string' || name.split('.').some(p => forbidden.has(p)))
    throw new Error(`Forbidden runtime member: ${String(name)}`);
};
const fail = (kind: string, name: string): never => { throw new Error(`Unsupported Kotlin ${kind}: ${name}`); };

const iterableHelpers: Dispatch = {
  map: 'map_dvm6j0$', mapIndexed: 'mapIndexed_yigmvk$', mapNotNull: 'mapNotNull_3fhhkf$',
  filter: 'filter_6jwkkr$', filterNot: 'filterNot_6jwkkr$', filterIndexed: 'filterIndexed_p81qtj$',
  filterNotNull: 'filterNotNull_m3lr2h$', fold: 'fold_l1hrho$', foldIndexed: 'foldIndexed_a080b4$',
  reduce: 'reduce_lrrcxv$', reduceOrNull: 'reduceOrNull_lrrcxv$',
  forEach: 'forEach_i7id1t$', forEachIndexed: 'forEachIndexed_g8ms6t$',
  take: 'take_ba2ldo$', takeLast: 'takeLast_yzln2o$', takeWhile: 'takeWhile_6jwkkr$',
  drop: 'drop_ba2ldo$', dropLast: 'dropLast_yzln2o$', dropWhile: 'dropWhile_6jwkkr$',
  reversed: 'reversed_7wnvza$', sorted: 'sorted_exjks8$', sortedDescending: 'sortedDescending_exjks8$',
  sortedBy: 'sortedBy_nd8ern$', sortedByDescending: 'sortedByDescending_nd8ern$', sortedWith: 'sortedWith_eknfly$',
  toList: 'toList_7wnvza$', toMutableList: 'toMutableList_7wnvza$', toSet: 'toSet_7wnvza$',
  toHashSet: 'toHashSet_7wnvza$', toMutableSet: 'toMutableSet_7wnvza$', asSequence: 'asSequence_7wnvza$',
  distinct: 'distinct_7wnvza$', distinctBy: 'distinctBy_dvm6j0$', withIndex: 'withIndex_7wnvza$',
  contains: 'contains_2ws7j4$', indexOf: 'indexOf_2ws7j4$', lastIndexOf: 'lastIndexOf_2ws7j4$',
  indexOfFirst: 'indexOfFirst_6jwkkr$', indexOfLast: 'indexOfLast_6jwkkr$', all: 'all_6jwkkr$',
  joinToString: 'joinToString_fmv235$', associate: 'associate_wbhhmp$', associateWith: 'associateWith_dvm6j0$',
  partition: 'partition_6jwkkr$', flatten: 'flatten_u0ad8z$',
  maxOrNull: 'maxOrNull_exjks8$', minOrNull: 'minOrNull_exjks8$',
  maxByOrNull: 'maxByOrNull_nd8ern$', minByOrNull: 'minByOrNull_nd8ern$',
  toIntArray: 'toIntArray_fx3nzu$', toLongArray: 'toLongArray_558emf$',
  toCharArray: 'toCharArray_rr68x$', toDoubleArray: 'toDoubleArray_tcduak$',
};
const sequenceHelpers: Dispatch = {
  map: 'map_z5avom$', mapIndexed: 'mapIndexed_b7yuyq$', mapNotNull: 'mapNotNull_qpz9h9$',
  filter: 'filter_euau3h$', filterNot: 'filterNot_euau3h$', filterIndexed: 'filterIndexed_m6ft53$',
  filterNotNull: 'filterNotNull_q2m9h7$', fold: 'fold_azbry2$', foldIndexed: 'foldIndexed_wxmp26$',
  reduce: 'reduce_linb1r$', forEach: 'forEach_o41pun$', forEachIndexed: 'forEachIndexed_iyis71$',
  take: 'take_wuwhe2$', takeWhile: 'takeWhile_euau3h$', drop: 'drop_wuwhe2$', dropWhile: 'dropWhile_euau3h$',
  sorted: 'sorted_gtzq52$', sortedDescending: 'sortedDescending_gtzq52$', sortedWith: 'sortedWith_vjgqpk$',
  sortedBy: 'sortedBy_aht3pn$', sortedByDescending: 'sortedByDescending_aht3pn$',
  toList: 'toList_veqyi0$', toMutableList: 'toMutableList_veqyi0$', toSet: 'toSet_veqyi0$',
  toHashSet: 'toHashSet_veqyi0$', toMutableSet: 'toMutableSet_veqyi0$', asIterable: 'asIterable_veqyi0$',
  distinct: 'distinct_veqyi0$', distinctBy: 'distinctBy_z5avom$', withIndex: 'withIndex_veqyi0$',
  contains: 'contains_9h40j2$', indexOf: 'indexOf_9h40j2$', lastIndexOf: 'lastIndexOf_9h40j2$',
  all: 'all_euau3h$', joinToString: 'joinToString_853xkz$', associate: 'associate_ohgugh$',
  associateWith: 'associateWith_z5avom$', maxOrNull: 'maxOrNull_gtzq52$', minOrNull: 'minOrNull_gtzq52$',
};
const factories: Dispatch = {
  listOf: 'listOf_i5x0yv$', mutableListOf: 'mutableListOf_i5x0yv$', arrayListOf: 'arrayListOf_i5x0yv$',
  listOfNotNull: 'listOfNotNull_jurz7g$', setOf: 'setOf_i5x0yv$', mutableSetOf: 'mutableSetOf_i5x0yv$',
  hashSetOf: 'hashSetOf_i5x0yv$', linkedSetOf: 'linkedSetOf_i5x0yv$',
  mapOf: 'mapOf_qfcya0$', mutableMapOf: 'mutableMapOf_qfcya0$', hashMapOf: 'hashMapOf_qfcya0$', linkedMapOf: 'linkedMapOf_qfcya0$',
};
const listMembers: Dispatch = {
  get: 'get_za3lpa$', set: 'set_wxm5ur$', removeAt: 'removeAt_za3lpa$',
  indexOf: 'indexOf_11rb$', lastIndexOf: 'lastIndexOf_11rb$', subList: 'subList_vux9f0$',
};
const collectionMembers: Dispatch = {
  contains: 'contains_11rb$', containsAll: 'containsAll_brywnq$', remove: 'remove_11rb$',
  removeAll: 'removeAll_brywnq$', retainAll: 'retainAll_brywnq$', clear: 'clear', isEmpty: 'isEmpty',
};
const mapMembers: Dispatch = {
  containsKey: 'containsKey_11rb$', containsValue: 'containsValue_11rc$', get: 'get_11rb$',
  put: 'put_xwzc9p$', set: 'put_xwzc9p$', putAll: 'putAll_a2k3zr$',
  getOrDefault: 'getOrDefault_xwzc9p$', clear: 'clear', isEmpty: 'isEmpty',
};
const stringHelpers: Dispatch = {
  reversed: 'reversed_gw00vp$', toCharArray: 'toCharArray_pdl1vz$', lines: 'lines_gw00vp$',
  lineSequence: 'lineSequence_gw00vp$', trimIndent: 'trimIndent_pdl1vz$', trimMargin: 'trimMargin_rjktp$',
  take: 'take_6ic1pp$', takeLast: 'takeLast_6ic1pp$', drop: 'drop_6ic1pp$', dropLast: 'dropLast_6ic1pp$',
  repeat: 'repeat_94bcnn$', toDouble: 'toDouble_pdl1vz$', toDoubleOrNull: 'toDoubleOrNull_pdl1vz$',
  toBoolean: 'toBoolean_5cw0du$', toBooleanStrict: 'toBooleanStrict_pdl1vz$', toBooleanStrictOrNull: 'toBooleanStrictOrNull_pdl1vz$',
  removePrefix: 'removePrefix_gsj5wt$', removeSuffix: 'removeSuffix_gsj5wt$',
};

/** Splits normalized console stdin text into lines matching JVM BufferedReader.readLine() semantics. */
function parseStdinLines(stdin?: string): string[] {
  if (!stdin) return [];
  const normalized = stdin.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  if (normalized.endsWith('\n')) lines.pop();
  return lines;
}

/** The only runtime surface exposed to compiler-generated code. K stays private. */
export function createRuntime(onStdout: (chunk: string) => void, stdin?: string) {
  const stdinLines = parseStdinLines(stdin);
  let stdinCursor = 0;
  type Registration = { name: string; ctor: any; ctors: Set<any>; astKey?: string; fields: Set<string>; methods: Map<string, Function>; getters: Map<string, PropertyDescriptor>; data: boolean; supers: Set<string> };
  const classes = new Map<string, Registration>();
  const prototypes = new WeakMap<object, Registration>();
  const registeredCtors = new WeakSet<Function>();
  const comparators = new WeakSet<object>();
  const destructured = new WeakSet<object>();
  const iterators = new WeakSet<object>();
  const javaEntries = new WeakSet<object>();
  const elementTypes = new WeakMap<object, string>();
  const statics = new WeakMap<object, Record<string, any>>();
  const staticNames = new Map<string, object>();
  const object = (v: any): boolean => v !== null && (typeof v === 'object' || typeof v === 'function');
  const type = (v: any, ctor: any) => v != null && !!ctor && K.isType(v, ctor);
  const isLong = (v: any) => v instanceof K.Long;
  const isMap = (v: any) => type(v, C.Map);
  const isSeq = (v: any) => type(v, S.Sequence);
  const isList = (v: any) => type(v, C.List);
  const isCollection = (v: any) => type(v, C.Collection);
  const isArray = (v: any) => K.isArrayish(v);
  const isJava = (v: any) => v instanceof PriorityQueue || v instanceof TreeMap || v instanceof TreeSet;
  const registered = (v: any): Registration | undefined => object(v) ? prototypes.get(Object.getPrototypeOf(v)) : undefined;
  const nonNull = (v: any) => K.ensureNotNull(v);
  const exceptionClasses: Record<string, any> = {
    Error: K.kotlin.Error,
    Exception: K.kotlin.Exception,
    RuntimeException: K.kotlin.RuntimeException,
    IllegalArgumentException: K.kotlin.IllegalArgumentException,
    IllegalStateException: K.kotlin.IllegalStateException,
    UnsupportedOperationException: K.kotlin.UnsupportedOperationException,
    IndexOutOfBoundsException: K.kotlin.IndexOutOfBoundsException,
    NoSuchElementException: K.kotlin.NoSuchElementException,
    NullPointerException: K.kotlin.NullPointerException,
    ArithmeticException: K.kotlin.ArithmeticException,
    ClassCastException: K.kotlin.ClassCastException,
    AssertionError: K.kotlin.AssertionError,
    NumberFormatException: K.kotlin.NumberFormatException,
    NotImplementedError: K.kotlin.NotImplementedError,
  };
  const makeThrowable = (kind: string, message?: any, cause?: any): Error => {
    const msg = message === undefined ? null : message == null ? null : str(message);
    if (kind === 'Throwable') {
      return cause !== undefined && cause !== null ? new Error(msg ?? String(cause), { cause }) : new Error(msg ?? undefined);
    }
    const Ctor = own(exceptionClasses, kind) ? exceptionClasses[kind] : undefined;
    if (!Ctor) return fail('exception', kind);
    return new Ctor(msg, cause ?? null);
  };
  const unit = K.kotlin.Unit;
  function checkValue(v: any): void {
    if (!object(v) || typeof v === 'function' || v === unit || v instanceof Error || registered(v) || isArray(v) || isLong(v) || K.isChar(v) ||
      isMap(v) || type(v, C.Iterable) || isSeq(v) || isJava(v) || isProgression(v) ||
      v instanceof K.kotlin.Pair || v instanceof K.kotlin.Triple || v instanceof T.Regex ||
      v instanceof T.StringBuilder || v instanceof T.RegexOption || v instanceof T.MatchGroup ||
      type(v, C.Map.Entry) || type(v, C.IndexedValue) || type(v, T.MatchResult) || type(v, T.MatchGroupCollection) ||
      comparators.has(v) || destructured.has(v) || iterators.has(v) || javaEntries.has(v)) return;
    fail('unregistered receiver', typeof v);
  }
  const str = (v: any, hint?: string): string => {
    checkValue(v);
    if (v === undefined || v === null) return 'null';
    if (v === unit) return 'kotlin.Unit';
    if (typeof v === 'number' && /^(Double|Float)\??$/.test(hint ?? '') && Number.isInteger(v) && !/[.eE]/.test(String(v))) {
      return (Object.is(v, -0) ? '-0' : String(v)) + '.0';
    }
    if (v instanceof TreeMap) {
      const parts: string[] = [];
      for (const entry of v.entries()) parts.push(`${str(entry.key)}=${str(entry.value)}`);
      return `{${parts.join(', ')}}`;
    }
    if (v instanceof TreeSet || v instanceof PriorityQueue) {
      const parts: string[] = [];
      for (const item of v) parts.push(str(item));
      return `[${parts.join(', ')}]`;
    }
    return K.toString(v);
  };
  const dataStr = (v: any): string => {
    if (v != null && isArray(v)) {
      const parts: string[] = [];
      for (const item of iterate(v)) parts.push(str(item));
      return `[${parts.join(', ')}]`;
    }
    return str(v);
  };
  const equals = (a: any, b: any): boolean => { checkValue(a); checkValue(b); return K.equals(a == null ? null : a, b == null ? null : b); };
  const hashCode = (v: any): number => {
    checkValue(v);
    if (Object.is(v, -0)) return -2147483648;
    return K.hashCode(v == null ? null : v);
  };
  const fromBigInt64 = (val: bigint) => {
    const signed = BigInt.asIntN(64, val);
    return K.Long.fromBits(Number(BigInt.asIntN(32, signed)), Number(BigInt.asIntN(32, signed >> 32n)));
  };
  const long = (literal: string) => {
    const clean = String(literal).replace(/_/g, '');
    const neg = clean.startsWith('-');
    const digits = neg ? clean.slice(1) : clean;
    if (/^0[bBxX]/.test(digits)) {
      return fromBigInt64(neg ? -BigInt(digits) : BigInt(digits));
    }
    return T.toLong_pdl1vz$(clean);
  };
  const compareLongAndDouble = (longVal: any, numVal: number): number => {
    if (numVal === Infinity) return -1;
    if (numVal === -Infinity) return 1;
    if (numVal < -9223372036854775808) return 1;
    if (numVal >= 9223372036854775808) return -1;
    const fl = Math.floor(numVal);
    const lBig = BigInt(longVal.toString());
    const fBig = BigInt(fl);
    if (lBig < fBig) return -1;
    if (lBig > fBig) return 1;
    return numVal === fl ? 0 : -1;
  };
  const javaMathRoundDouble = (x: number): any => {
    if (Number.isNaN(x)) return K.Long.ZERO;
    if (x >= 9223372036854775808) return K.Long.MAX_VALUE;
    if (x <= -9223372036854775808) return K.Long.MIN_VALUE;
    const fl = Math.floor(x);
    const res = BigInt(fl) + (x - fl >= 0.5 ? 1n : 0n);
    if (res >= 9223372036854775807n) return K.Long.MAX_VALUE;
    return fromBigInt64(res);
  };
  const javaMathRoundFloat = (x: number): number => {
    if (Number.isNaN(x)) return 0;
    if (x >= 2147483647) return 2147483647;
    if (x <= -2147483648) return -2147483648;
    const fl = Math.floor(x);
    const res = fl + (x - fl >= 0.5 ? 1 : 0);
    return res >= 2147483647 ? 2147483647 : res | 0;
  };
  const asLong = (v: any) => isLong(v) ? v : K.numberToLong(v);
  const char = (value: string) => {
    if (typeof value !== 'string' || value.length !== 1) throw new Error('Char requires exactly one UTF-16 code unit');
    return K.toBoxedChar(value.charCodeAt(0));
  };
  const code = (v: any): number => K.unboxChar(v);
  const tagged = (v: any, types?: string[]) => {
    if (object(v) && types?.[0]) elementTypes.set(v, types[0]);
    return v;
  };
  const invoke = (ns: any, key: string, ...args: any[]) => {
    if (typeof ns[key] !== 'function') throw new Error(`Missing official Kotlin export: ${key}`);
    return ns[key](...args);
  };
  const member = (v: any, key: string, args: Args) => {
    if (typeof v[key] !== 'function') return fail('method', key);
    return v[key](...args);
  };
  const comparator = (value: any = (a: any, b: any) => K.compareTo(a, b)) => {
    if (object(value) && comparators.has(value)) return value;
    if (object(value) && registered(value)?.methods.has('compare')) return { compare: (a: any, b: any) => value.compare(a, b) | 0 };
    if (typeof value !== 'function') throw new Error('Comparator requires a comparison function');
    const result = { compare: (a: any, b: any) => value(a, b) | 0 };
    comparators.add(result);
    return result;
  };
  function kotlinIterable(value: any): any {
    nonNull(value);
    if (isSeq(value)) return S.asIterable_veqyi0$(value);
    if (isMap(value)) return value.entries;
    if (typeof value === 'string' || value instanceof T.StringBuilder) return T.toList_gw00vp$(value.toString());
    if (isArray(value)) return K.isCharArray(value) ? C.asIterable_355ntz$(value) : C.asIterable_us0mfu$(value);
    if (type(value, C.Iterable)) return value;
    if (isJava(value)) return { iterator: () => jsIterator((function* () {
      for (const item of value) {
        if (value instanceof TreeMap) javaEntries.add(item);
        yield item;
      }
    })()) };
    const info = registered(value);
    if (object(value) && iterators.has(value) && !info?.methods.has('iterator')) return { iterator: () => value };
    if (info?.methods.has('iterator')) return { iterator: () => { const it = info.methods.get('iterator')!.call(value); iterators.add(it); return it; } };
    if (object(value) && typeof value.iterator === 'function') return value;
    return fail('iterable', typeof value);
  }
  // Iterator adaptation only; all collection storage and lazy transformations are
  // official Kotlin implementations. hasNext never consumes more than one item.
  function jsIterator(iterator: Iterator<any>) {
    let pending: IteratorResult<any> | undefined;
    return {
      hasNext() { pending ??= iterator.next(); return !pending.done; },
      next() {
        pending ??= iterator.next();
        if (pending.done) throw K.kotlin.NoSuchElementException_init();
        const value = pending.value; pending = undefined; return value;
      },
    };
  }
  function sequence(factory: () => Generator<any>) {
    if (typeof factory !== 'function') throw new Error('sequence requires a generator factory');
    // Sequence_ms0qmx$ is inline-only and not exported. asSequence(Iterable)
    // constructs the official repeatable Sequence wrapper without evaluating it.
    return C.asSequence_7wnvza$({ iterator: () => jsIterator(factory()) });
  }
  function* iterate(value: any): Generator<any> {
    const iterator = kotlinIterable(value).iterator();
    while (iterator.hasNext()) yield iterator.next();
  }
  const protoIfaceOrigins = new WeakMap<object, Map<string, string>>();
  const findMemberOrigin = (proto: any, key: string): { defined: boolean; origin?: string } => {
    let cur = proto;
    while (cur && cur !== Object.prototype) {
      if (Object.prototype.hasOwnProperty.call(cur, key)) {
        return { defined: true, origin: protoIfaceOrigins.get(cur)?.get(key) };
      }
      cur = Object.getPrototypeOf(cur);
    }
    return { defined: false };
  };
  const ifaceSubtypes = (subName: string, superName: string): boolean => {
    if (subName === superName) return true;
    const reg = classes.get(subName) ?? classes.get(subName.split('.').pop()!);
    if (!reg) return false;
    const superBase = superName.split('.').pop()!;
    for (const s of reg.supers) {
      const sp = s.replace(/\?$/, '').replace(/<.*>$/, '');
      if (sp === superName || sp.split('.').pop() === superBase) return true;
    }
    return false;
  };
  function registerClass(name: string, ctor: any, fields: string[], data: boolean, astKey?: string, supers: string[] = [], ifaceCtors: any[] = []): void {
    safeName(name);
    if (typeof ctor !== 'function' || !ctor.prototype || ctor === Object || ctor === Function)
      throw new Error(`Invalid class registration: ${name}`);
    fields.forEach(safeName);
    let ownOrigins = protoIfaceOrigins.get(ctor.prototype);
    if (!ownOrigins) { ownOrigins = new Map(); protoIfaceOrigins.set(ctor.prototype, ownOrigins); }
    for (const iface of ifaceCtors) {
      if (!iface?.prototype) continue;
      const ifaceReg = prototypes.get(iface.prototype);
      const ifaceOriginMap = protoIfaceOrigins.get(iface.prototype);
      const ifaceName = ifaceReg?.name ?? '';
      for (const key of Object.getOwnPropertyNames(iface.prototype)) {
        if (key === 'constructor') continue;
        const memberSource = (ifaceOriginMap?.get(key)) || ifaceName;
        const existing = findMemberOrigin(ctor.prototype, key);
        if (existing.defined) {
          if (!existing.origin || !memberSource || existing.origin === memberSource || !ifaceSubtypes(memberSource, existing.origin)) continue;
        }
        Object.defineProperty(ctor.prototype, key, Object.getOwnPropertyDescriptor(iface.prototype, key)!);
        if (memberSource) ownOrigins.set(key, memberSource);
      }
    }
    const parent = prototypes.get(Object.getPrototypeOf(ctor.prototype));
    const methods = new Map<string, Function>(parent?.methods);
    const getters = new Map<string, PropertyDescriptor>(parent?.getters);
    const allSupers = new Set<string>(parent?.supers);
    for (const s of supers) {
      allSupers.add(s);
      const sReg = classes.get(s) ?? classes.get(s.split('.').pop()!);
      if (sReg) for (const ss of sReg.supers) allSupers.add(ss);
    }
    for (const key of Object.getOwnPropertyNames(ctor.prototype)) {
      if (key === 'constructor') continue;
      safeName(key);
      const d = Object.getOwnPropertyDescriptor(ctor.prototype, key)!;
      if (typeof d.value === 'function') methods.set(key, d.value);
      if (d.get || d.set) getters.set(key, d);
    }
    // Kotlin's helpers call these conventional hooks. Generated methods remain
    // the emitter's responsibility; registration does not synthesize data classes.
    if (methods.has('compareTo') && !methods.has('compareTo_11rb$'))
      Object.defineProperty(ctor.prototype, 'compareTo_11rb$', { value: methods.get('compareTo'), configurable: true });
    const prev = classes.get(name);
    const ctors = prev && astKey && prev.astKey === astKey ? new Set([...prev.ctors, ctor]) : new Set([ctor]);
    const info: Registration = { name, ctor, ctors, astKey, fields: new Set([...(parent?.fields ?? []), ...fields]), methods, getters, data, supers: allSupers };
    classes.set(name, info);
    prototypes.set(ctor.prototype, info);
    registeredCtors.add(ctor);
  }
  function superMethod(self: any, superNames: string[], name: string, args: Args): any {
    safeName(name); nonNull(self);
    for (const s of superNames) {
      const reg = classes.get(s) ?? classes.get(s.split('.').pop()!);
      if (reg?.methods.has(name)) return reg.methods.get(name)!.apply(self, args);
    }
    if (name === 'hashCode') return hashCode(self);
    if (name === 'toString') return str(self);
    if (name === 'equals') return equals(self, args[0]);
    return fail('super method', name);
  }
  function superGet(self: any, superNames: string[], name: string): any {
    safeName(name); nonNull(self);
    for (const s of superNames) {
      const reg = classes.get(s) ?? classes.get(s.split('.').pop()!);
      const d = reg?.getters.get(name);
      if (d?.get) return d.get.call(self);
      if (reg?.fields.has(name)) return own(self, name) ? self[name] : null;
    }
    return fail('super property', name);
  }
  function superSet(self: any, superNames: string[], name: string, item: any): any {
    safeName(name); nonNull(self);
    for (const s of superNames) {
      const reg = classes.get(s) ?? classes.get(s.split('.').pop()!);
      const d = reg?.getters.get(name);
      if (d?.set) { d.set.call(self, item); return item; }
      if (reg?.fields.has(name)) { self[name] = item; return item; }
    }
    return fail('super writable property', name);
  }
  function arrayIndex(value: any, key: any): number {
    if (!Number.isInteger(key) || key < 0 || key >= value.length)
      throw makeThrowable('IndexOutOfBoundsException', `Index ${str(key)} out of bounds for length ${value.length}`);
    return key;
  }
  function index(value: any, key: any): any {
    nonNull(value);
    if (isMap(value)) return value.get_11rb$(key);
    if (value instanceof TreeMap) return value.get(key);
    if (isList(value)) return value.get_za3lpa$(key);
    if (typeof value === 'string') return char(value.charAt(arrayIndex(value, key)));
    if (value instanceof T.StringBuilder) return K.toBoxedChar(value.charCodeAt(arrayIndex(value, key)));
    if (isArray(value)) return K.isCharArray(value) ? K.toBoxedChar(value[arrayIndex(value, key)]) : value[arrayIndex(value, key)];
    if (type(value, T.MatchGroupCollection)) return member(value, 'get_za3lpa$', [key]);
    const info = registered(value);
    if (info?.methods.has('get')) return info.methods.get('get')!.call(value, key);
    return fail('index receiver', typeof value);
  }
  function setIndex(value: any, key: any, item: any): any {
    nonNull(value);
    if (isMap(value)) return value.put_xwzc9p$(key, item);
    if (value instanceof TreeMap) return value.put(key, item);
    if (isList(value)) return value.set_wxm5ur$(key, item);
    if (value instanceof T.StringBuilder) { value.set_6t1mh3$(arrayIndex(value, key), code(item)); return; }
    if (isArray(value)) { value[arrayIndex(value, key)] = K.isCharArray(value) ? code(item) : item; return; }
    const info = registered(value);
    if (info?.methods.has('set')) return info.methods.get('set')!.call(value, key, item);
    return fail('indexed assignment', typeof value);
  }
  function get(value: any, name: string, recvType?: string): any {
    safeName(name); nonNull(value);
    if (object(value) && statics.has(value)) {
      const props = statics.get(value)!;
      if (own(props, name)) return props[name];
      return fail('static property', name);
    }
    if (name === 'absoluteValue' && (typeof value === 'number' || isLong(value))) {
      if (isLong(value)) return M.abs_s8cxhz$(value);
      if (recvType === 'Float') return Math.fround(Math.abs(value));
      if (recvType === 'Double' || !Number.isInteger(value)) return Math.abs(value);
      return M.abs_za3lpa$(value | 0);
    }
    if (value instanceof Error && (name === 'message' || name === 'cause')) return (value as any)[name] ?? null;
    if ((typeof value === 'function' || object(value)) && own(value, name)) return value[name];
    const info = registered(value);
    if (info) {
      const d = info.getters.get(name);
      if (d?.get) return d.get.call(value);
      if (info.fields.has(name)) return own(value, name) ? value[name] : null;
      return fail(`property on ${info.name}`, name);
    }
    if (name === 'length' && (typeof value === 'string' || isArray(value) || value instanceof T.StringBuilder)) return value.length;
    if (name === 'size' && (isCollection(value) || isMap(value))) return value.size;
    if (name === 'size' && isJava(value)) return value.size();
    if (name === 'size' && isArray(value)) return value.length;
    if (name === 'lastIndex' && (typeof value === 'string' || isArray(value) || isList(value))) return (isList(value) ? value.size : value.length) - 1;
    if (name === 'indices' && (typeof value === 'string' || isArray(value) || isCollection(value)))
      return new G.IntRange(0, (isCollection(value) ? value.size : value.length) - 1);
    if (K.isChar(value) && name === 'code') return code(value);
    if (isMap(value) && ['keys', 'values', 'entries'].includes(name)) return value[name];
    if (value instanceof TreeMap && ['keys', 'values', 'entries'].includes(name)) return S.asIterable_veqyi0$(sequence(function* () {
      const source = name === 'keys' ? value.keys() : name === 'values' ? value.values() : value.entries();
      for (const item of source) {
        if (name === 'entries') javaEntries.add(item);
        yield item;
      }
    }));
    if ((value instanceof K.kotlin.Pair || value instanceof K.kotlin.Triple) && ['first', 'second', ...(value instanceof K.kotlin.Triple ? ['third'] : [])].includes(name)) return value[name];
    if ((type(value, C.Map.Entry) || (object(value) && javaEntries.has(value))) && (name === 'key' || name === 'value')) return value[name];
    if (type(value, C.IndexedValue) && (name === 'index' || name === 'value')) return value[name];
    if (type(value, T.MatchResult) && ['value', 'range', 'groupValues', 'groups', 'destructured'].includes(name)) {
      const result = value[name];
      if (name === 'destructured') destructured.add(result);
      return result;
    }
    if (value instanceof T.MatchGroup && name === 'value') return value.value;
    if (value instanceof T.Regex && ['pattern', 'options'].includes(name)) return value[name];
    if (value instanceof T.RegexOption && ['name', 'ordinal'].includes(name)) return name === 'name' ? value.name$ : value.ordinal$;
    if (isProgression(value) && ['first', 'last', 'step', 'start', 'endInclusive', 'endExclusive'].includes(name)) {
      if (!(name in value)) return fail('range property', name);
      const result = value[name];
      return value instanceof G.CharProgression && name !== 'step' ? K.toBoxedChar(result) : result;
    }
    return fail('property', name);
  }
  function set(value: any, name: string, item: any): any {
    safeName(name); nonNull(value);
    if (typeof value === 'function' && registeredCtors.has(value) && own(value, name)) {
      (value as any)[name] = item; return item;
    }
    const info = registered(value);
    if (info) {
      const d = info.getters.get(name);
      if (d?.set) { d.set.call(value, item); return item; }
      if (info.fields.has(name) && own(value, name)) { value[name] = item; return item; }
    }
    if (value instanceof T.StringBuilder && name === 'length') { value.setLength_za3lpa$(item); return item; }
    return fail('writable property', name);
  }
  function isProgression(v: any) { return v instanceof G.IntProgression || v instanceof G.LongProgression || v instanceof G.CharProgression; }
  function is(value: any, name: string): boolean {
    safeName(name);
    const nullable = name.endsWith('?');
    const plain = name.replace(/\?$/, '').replace(/<.*>/, '');
    const base = plain.split('.').pop()!;
    if (value == null) return nullable;
    const valReg = registered(value);
    if (valReg) {
      for (const s of valReg.supers) {
        const sp = s.replace(/\?$/, '').replace(/<.*>$/, '');
        if (sp === plain || sp.split('.').pop() === base) return true;
      }
    }
    const reg = classes.get(plain) ?? classes.get(base);
    if (reg) {
      for (const ctor of reg.ctors) if (value instanceof ctor) return true;
      return false;
    }
    switch (base) {
      case 'Any': return true;
      case 'Nothing': return false;
      case 'String': return typeof value === 'string';
      case 'Char': return K.isChar(value);
      case 'Boolean': return typeof value === 'boolean';
      case 'Int': return typeof value === 'number' && (value | 0) === value;
      case 'Byte': return Number.isInteger(value) && value >= -128 && value <= 127;
      case 'Short': return Number.isInteger(value) && value >= -32768 && value <= 32767;
      case 'Double': case 'Float': return typeof value === 'number';
      case 'Number': return typeof value === 'number' || isLong(value);
      case 'Long': return isLong(value);
      case 'Array': return K.isArray(value);
      case 'IntArray': return K.isIntArray(value);
      case 'LongArray': return K.isLongArray(value);
      case 'CharArray': return K.isCharArray(value);
      case 'BooleanArray': return K.isBooleanArray(value);
      case 'ByteArray': return K.isByteArray(value);
      case 'ShortArray': return K.isShortArray(value);
      case 'FloatArray': return K.isFloatArray(value);
      case 'DoubleArray': return K.isDoubleArray(value);
      case 'Sequence': return isSeq(value);
      case 'PriorityQueue': return value instanceof PriorityQueue;
      case 'TreeMap': return value instanceof TreeMap;
      case 'TreeSet': return value instanceof TreeSet;
      case 'Throwable':
        return value instanceof Error || (object(value) && type(value, K.kotlin.Error));
      case 'Error':
      case 'Exception': case 'RuntimeException': case 'IllegalArgumentException': case 'IllegalStateException':
      case 'UnsupportedOperationException': case 'NoSuchElementException': case 'NullPointerException':
      case 'ArithmeticException': case 'ClassCastException': case 'AssertionError':
      case 'NumberFormatException': case 'NotImplementedError':
        return object(value) && type(value, exceptionClasses[base]);
      case 'IndexOutOfBoundsException':
        return (object(value) && type(value, exceptionClasses[base])) || value instanceof RangeError;
      case 'CharSequence':
        return typeof value === 'string' || value instanceof T.StringBuilder;
      case 'Comparable':
        return typeof value === 'number' || typeof value === 'string' || typeof value === 'boolean' ||
          isLong(value) || K.isChar(value) || type(value, K.kotlin.Comparable) ||
          !!registered(value)?.supers.has('Comparable') || !!registered(value)?.methods.has('compareTo');
      case 'Comparator':
        return comparators.has(value) || !!registered(value)?.supers.has('Comparator') || !!registered(value)?.methods.has('compare');
      case 'Iterable':
        return type(value, C.Iterable) || !!registered(value)?.supers.has('Iterable') || !!registered(value)?.supers.has('MutableIterable');
      case 'MutableIterable':
        return type(value, C.MutableIterable) || !!registered(value)?.supers.has('MutableIterable');
      case 'Iterator':
        return type(value, C.Iterator) || !!registered(value)?.supers.has('Iterator') || !!registered(value)?.supers.has('MutableIterator');
      case 'MutableIterator':
        return type(value, C.MutableIterator) || !!registered(value)?.supers.has('MutableIterator');
      case 'Unit':
        return value === unit;
    }
    if (classes.has(base)) return value instanceof classes.get(base)!.ctor;
    const types: Record<string, any> = { Iterable: C.Iterable, Collection: C.Collection, MutableCollection: C.MutableCollection,
      List: C.List, MutableList: C.MutableList, Set: C.Set, MutableSet: C.MutableSet, Map: C.Map, MutableMap: C.MutableMap,
      ArrayList: C.ArrayList, HashMap: C.HashMap, HashSet: C.HashSet, LinkedHashMap: C.LinkedHashMap, LinkedHashSet: C.LinkedHashSet,
      ArrayDeque: C.ArrayDeque, Pair: K.kotlin.Pair, Triple: K.kotlin.Triple, Regex: T.Regex, StringBuilder: T.StringBuilder,
      IntRange: G.IntRange, LongRange: G.LongRange, CharRange: G.CharRange };
    return own(types, base) ? type(value, types[base]) : fail('type', name);
  }
  const isPrimNumType = (t?: string) => !!t && /^(Byte|Short|Int|Float|Double)\??$/.test(t);
  const isAnyNumType = (t?: string) => !!t && /^(Byte|Short|Int|Long|Float|Double)\??$/.test(t);
  const doubleEqualsLong = (d: number, l: any): boolean => {
    if (!Number.isFinite(d)) return false;
    if (d === 0) return l.isZero();
    return Number.isInteger(d) && d >= -9223372036854775808 && d < 9223372036854775808 && BigInt(d) === BigInt(l.toString());
  };
  function binary(op: string, a: any, b: any, leftType?: string, rightType?: string): any {
    if (op === '==' || op === '!=') {
      let eq: boolean;
      if (a != null && b != null && isAnyNumType(leftType) && isAnyNumType(rightType)) {
        if (typeof a === 'number' && typeof b === 'number') eq = a === b;
        else if (typeof a === 'number' && isLong(b)) eq = doubleEqualsLong(a, b);
        else if (isLong(a) && typeof b === 'number') eq = doubleEqualsLong(b, a);
        else eq = equals(a, b);
      } else {
        eq = equals(a, b);
      }
      return op === '==' ? eq : !eq;
    }
    if (op === '===') return a === b;
    if (op === '!==') return a !== b;
    if (op === '?:') return a == null ? b : a;
    if (op === '&&') return a && b;
    if (op === '||') return a || b;
    if (op === 'in' || op === '!in') { const result = method(b, 'contains', [a]); return op === 'in' ? result : !result; }
    if (op === 'to') return new K.kotlin.Pair(a, b);
    if (op === '+' && typeof a === 'string') return a + str(b, rightType);
    if (op === '..' || op === '..<' || op === 'until' || op === 'downTo') {
      if (op === '..' || op === '..<') {
        const info = registered(a);
        const m = op === '..' ? 'rangeTo' : 'rangeUntil';
        if (info?.methods.has(m)) return info.methods.get(m)!.call(a, b);
      }
      if (K.isChar(a) && K.isChar(b)) {
        if (op === 'downTo') return new G.CharProgression(code(a), code(b), -1);
        if (op !== '..' && code(b) === 0) return new G.CharRange(1, 0);
        return new G.CharRange(code(a), code(b) - (op === '..' ? 0 : 1));
      }
      if (isLong(a) || isLong(b)) {
        a = asLong(a); b = asLong(b);
        if (op === 'downTo') return new G.LongProgression(a, b, K.Long.NEG_ONE);
        if (op !== '..' && b.equals(K.Long.MIN_VALUE)) return new G.LongRange(K.Long.ONE, K.Long.ZERO);
        return new G.LongRange(a, op === '..' ? b : b.dec());
      }
      return op === 'downTo' ? G.downTo_dqglrj$(a, b) : op === '..' ? new G.IntRange(a, b) : G.until_dqglrj$(a, b);
    }
    if (op === 'step') return method(a, 'step', [b]);
    if (['<', '<=', '>', '>='].includes(op)) {
      if (typeof a === 'number' && typeof b === 'number' && ((!leftType && !rightType) || (isPrimNumType(leftType) && isPrimNumType(rightType)))) {
        return op === '<' ? a < b : op === '<=' ? a <= b : op === '>' ? a > b : a >= b;
      }
      if ((isLong(a) && typeof b === 'number') || (typeof a === 'number' && isLong(b))) {
        const numSide = typeof a === 'number' ? a : b;
        const longSide = isLong(a) ? a : b;
        const floatMixed = /^(Float|Double)\??$/.test(leftType ?? '') || /^(Float|Double)\??$/.test(rightType ?? '') || !Number.isInteger(numSide);
        if (floatMixed) {
          if (Number.isNaN(numSide)) return false;
          const cmp = isLong(a) ? compareLongAndDouble(longSide, numSide) : -compareLongAndDouble(longSide, numSide);
          return op === '<' ? cmp < 0 : op === '<=' ? cmp <= 0 : op === '>' ? cmp > 0 : cmp >= 0;
        }
      }
      let x = a, y = b;
      if (isLong(x) || isLong(y) || leftType === 'Long' || rightType === 'Long') {
        x = asLong(x);
        y = asLong(y);
      }
      const cmp = K.compareTo(x, y);
      return op === '<' ? cmp < 0 : op === '<=' ? cmp <= 0 : op === '>' ? cmp > 0 : cmp >= 0;
    }
    if (K.isChar(a)) {
      if (op === '-' && K.isChar(b)) return code(a) - code(b);
      if ((op === '+' || op === '-') && typeof b === 'number') return K.toBoxedChar((code(a) + (op === '+' ? b : -b)) & 65535);
      return fail('Char operator', op);
    }
    if ((op === '+' || op === '-') && (isCollection(a) || isArray(a))) {
      const many = isCollection(b) || isArray(b) || isSeq(b);
      return invoke(C, op === '+' ? (many ? 'plus_q4559j$' : 'plus_2ws7j4$') : (many ? 'minus_q4559j$' : 'minus_2ws7j4$'), kotlinIterable(a), many ? kotlinIterable(b) : b);
    }
    const regA = registered(a);
    if (regA) {
      const opNames: Record<string, string[]> = { '+': ['plus'], '-': ['minus'], '*': ['times'], '/': ['div'], '%': ['rem', 'mod'] };
      const candidates = opNames[op];
      if (candidates) {
        for (const m of candidates) if (regA.methods.has(m)) return regA.methods.get(m)!.call(a, b);
      }
    }
    const floating = /^(Double|Float)\??$/.test(leftType ?? '') || /^(Double|Float)\??$/.test(rightType ?? '') ||
      (typeof a === 'number' && !Number.isInteger(a)) || (typeof b === 'number' && !Number.isInteger(b));
    if (!floating && (isLong(a) || isLong(b) || leftType === 'Long' || rightType === 'Long')) {
      const ops: Dispatch = { '+': 'add', '-': 'subtract', '*': 'multiply', '/': 'div', '%': 'modulo', and: 'and', or: 'or', xor: 'xor', shl: 'shiftLeft', shr: 'shiftRight', ushr: 'shiftRightUnsigned' };
      if (!own(ops, op)) return fail('Long operator', op);
      const rhs = ['shl', 'shr', 'ushr'].includes(op) ? Number(b) : asLong(b);
      if ((op === '/' || op === '%') && rhs.isZero()) throw makeThrowable('ArithmeticException', '/ by zero');
      return asLong(a)[ops[op]](rhs);
    }
    if (isLong(a)) a = a.toNumber();
    if (isLong(b)) b = b.toNumber();
    if (typeof a === 'boolean' && typeof b === 'boolean') {
      if (op === 'and') return a && b;
      if (op === 'or') return a || b;
      if (op === 'xor') return a !== b;
    }
    if (typeof a !== 'number' || typeof b !== 'number') return fail('operator', op);
    if (!floating && (op === '/' || op === '%') && b === 0) throw makeThrowable('ArithmeticException', '/ by zero');
    const isFloatResult = (leftType === 'Float' || rightType === 'Float') && leftType !== 'Double' && rightType !== 'Double';
    const finish = (v: number) => floating ? (isFloatResult ? Math.fround(v) : v) : v | 0;
    switch (op) {
      case '+': return finish(a + b);
      case '-': return finish(a - b);
      case '*': return floating ? finish(a * b) : K.imul(a, b);
      case '/': return finish(a / b);
      case '%': return finish(a % b);
      case 'and': return a & b;
      case 'or': return a | b;
      case 'xor': return a ^ b;
      case 'shl': return a << b;
      case 'shr': return a >> b;
      case 'ushr': return (a >>> b) | 0;
      default: return fail('operator', op);
    }
  }
  function unary(op: string, a: any, hint?: string): any {
    const reg = registered(a);
    if (reg) {
      const uMap: Record<string, string> = { '++': 'inc', '--': 'dec', '-': 'unaryMinus', '+': 'unaryPlus', '!': 'not' };
      const m = uMap[op];
      if (m && reg.methods.has(m)) return reg.methods.get(m)!.call(a);
    }
    if (op === '!') return !a;
    if (op === '++' || op === '--') {
      const next = binary(op === '++' ? '+' : '-', a, 1, hint, 'Int');
      if (hint === 'Byte') return K.toByte(next);
      if (hint === 'Short') return K.toShort(next);
      return next;
    }
    if (isLong(a)) {
      if (op === '-') return a.negate();
      if (op === '+') return a;
      if (op === 'inv' || op === '~') return a.not();
    }
    if (typeof a === 'number') {
      if (op === '-' || op === '+') return /^(Float|Double)$/.test(hint ?? '') || !Number.isInteger(a) ? (op === '-' ? -a : a) : (op === '-' ? -a : a) | 0;
      if (op === 'inv' || op === '~') return ~a;
    }
    return fail('unary operator', op);
  }

  function call(name: string, args: Args = [], typeArgs?: string[], argTypes?: string[]): any {
    safeName(name);
    if (/^(kotlin\.(collections\.|sequences\.|text\.|ranges\.|comparisons\.|math\.|io\.)?|java\.util\.)/.test(name)) name = name.replace(/^(kotlin\.(collections\.|sequences\.|text\.|ranges\.|comparisons\.|math\.|io\.)?|java\.util\.)/, '');
    const [a, b] = args;
    if (classes.has(name)) return new (classes.get(name)!.ctor)(...args);
    if (own(factories, name)) return tagged(invoke(C, factories[name], args), typeArgs);
    if (name !== 'String' && staticNames.has(name)) return staticNames.get(name);
    if (name.includes('.')) {
      const [owner, key, extra] = name.split('.');
      if (!extra && staticNames.has(owner)) return get(staticNames.get(owner), key);
    }
    const makeList = (value: any) => C.toList_7wnvza$(kotlinIterable(value));
    switch (name) {
      case 'String': {
        if (a === undefined) return '';
        if (typeof a === 'string') return a;
        if (K.isCharArray(a) || a instanceof Uint16Array || Array.isArray(a) || a instanceof Int32Array) {
          let s = '';
          for (let i = 0; i < a.length; i++) s += String.fromCharCode(typeof a[i] === 'number' ? a[i] : code(a[i]));
          return s;
        }
        return str(a);
      }
      case 'print': onStdout(str(a, argTypes?.[0])); return unit;
      case 'println': onStdout((args.length ? str(a, argTypes?.[0]) : '') + '\n'); return unit;
      case 'readLine': case 'readlnOrNull':
        return stdinCursor < stdinLines.length ? stdinLines[stdinCursor++] : null;
      case 'readln':
        if (stdinCursor >= stdinLines.length) throw makeThrowable('RuntimeException', 'EOF has already been reached');
        return stdinLines[stdinCursor++];
      case 'run': return a();
      case 'with': return b(a);
      case 'Throwable': case 'Error': case 'Exception': case 'RuntimeException':
      case 'IllegalArgumentException': case 'IllegalStateException': case 'UnsupportedOperationException':
      case 'IndexOutOfBoundsException': case 'NoSuchElementException': case 'NullPointerException':
      case 'ArithmeticException': case 'ClassCastException': case 'AssertionError':
      case 'NumberFormatException': case 'NotImplementedError':
        return makeThrowable(name, a, b);
      case 'Pair': case 'to': return new K.kotlin.Pair(a, b);
      case 'Triple': return new K.kotlin.Triple(a, b, args[2]);
      case 'emptyList': return tagged(C.emptyList_287e2$(), typeArgs);
      case 'emptySet': return tagged(C.emptySet_287e2$(), typeArgs);
      case 'emptyMap': return C.emptyMap_q3lmfv$();
      case 'ArrayList': case 'ArrayDeque': {
        const suffix = a === undefined ? '287e2$' : typeof a === 'number' ? 'ww73n8$' : 'mqih57$';
        return tagged(invoke(C, `${name}_init_${suffix}`, ...(a === undefined ? [] : [typeof a === 'number' ? a : makeList(a)])), typeArgs);
      }
      case 'HashMap': case 'LinkedHashMap': {
        const suffix = a === undefined ? 'q3lmfv$' : typeof a !== 'number' ? '73mtqc$' : b === undefined ? 'bwtc7$' : 'xf5xz2$';
        return invoke(C, `${name}_init_${suffix}`, ...(a === undefined ? [] : b === undefined ? [a] : [a, b]));
      }
      case 'HashSet': case 'LinkedHashSet': {
        const suffix = a === undefined ? '287e2$' : typeof a !== 'number' ? 'mqih57$' : b === undefined ? 'ww73n8$' : '2wofer$';
        return tagged(invoke(C, `${name}_init_${suffix}`, ...(a === undefined ? [] : typeof a !== 'number' ? [makeList(a)] : b === undefined ? [a] : [a, b])), typeArgs);
      }
      case 'List': case 'MutableList': {
        checkSize(a);
        if (typeof b !== 'function') throw new Error(`${name} requires an initializer`);
        return tagged(C.map_dvm6j0$(new G.IntRange(0, a - 1), b), typeArgs);
      }
      case 'Array': case 'IntArray': case 'LongArray': case 'CharArray': case 'BooleanArray': case 'ByteArray': case 'ShortArray': case 'FloatArray': case 'DoubleArray': {
        checkSize(a);
        const init = b ?? (() => name === 'LongArray' ? K.Long.ZERO : name === 'BooleanArray' ? false : name === 'Array' ? null : 0);
        if (typeof init !== 'function') throw new Error(`${name} initializer must be a function`);
        let result: any;
        if (name === 'Array') result = K.newArrayF(a, init);
        else if (name === 'CharArray') result = K.charArrayF(a, (i: number) => code(init(i)));
        else if (name === 'LongArray') result = K.longArrayF(a, init);
        else if (name === 'BooleanArray') result = K.booleanArrayF(a, init);
        else {
          const ctors: Record<string, any> = { IntArray: Int32Array, ByteArray: Int8Array, ShortArray: Int16Array, FloatArray: Float32Array, DoubleArray: Float64Array };
          result = new ctors[name](K.newArrayF(a, init));
        }
        return tagged(result, typeArgs ?? [name.replace('Array', '')]);
      }
      case 'arrayOf': return tagged(args.slice(), typeArgs);
      case 'emptyArray': return tagged([], typeArgs);
      case 'arrayOfNulls': checkSize(a); return tagged(K.newArray(a, null), typeArgs);
      case 'intArrayOf': return new Int32Array(args);
      case 'byteArrayOf': return new Int8Array(args);
      case 'shortArrayOf': return new Int16Array(args);
      case 'floatArrayOf': return new Float32Array(args);
      case 'doubleArrayOf': return new Float64Array(args);
      case 'charArrayOf': return K.charArrayOf(...args.map(code));
      case 'longArrayOf': return K.longArrayOf(...args);
      case 'booleanArrayOf': return K.booleanArrayOf(...args);
      case 'StringBuilder': return a === undefined ? T.StringBuilder_init() : typeof a === 'number' ? T.StringBuilder_init_za3lpa$(a) : T.StringBuilder_init_6bul2c$(a);
      case 'Regex': return b === undefined ? T.Regex_init_61zpoe$(a) : b instanceof T.RegexOption ? T.Regex_init_sb3q2$(a, b) : new T.Regex(a, b);
      case 'sequenceOf': return tagged(S.sequenceOf_i5x0yv$(args), typeArgs);
      case 'emptySequence': return tagged(S.emptySequence_287e2$(), typeArgs);
      case 'generateSequence': return tagged(args.length === 1 ? S.generateSequence_9ce4rd$(a) : typeof a === 'function' ? S.generateSequence_c6s9hp$(a, b) : S.generateSequence_gexuht$(a, b), typeArgs);
      case 'sequence': return sequence(a);
      case 'Comparator': return comparator(a);
      case 'naturalOrder': return comparator();
      case 'reverseOrder': return comparator((x: any, y: any) => K.compareTo(y, x));
      case 'compareBy': return markComparator(P.compareBy_bvgy4j$(args));
      case 'compareByDescending': return markComparator(P.reversed_2avth4$(P.compareBy_bvgy4j$(args)));
      case 'compareValues': case 'compareTo': return K.compareTo(a, b);
      case 'PriorityQueue': case 'TreeMap': case 'TreeSet': {
        const cmp = args.find(v => typeof v === 'function' || (object(v) && (comparators.has(v) || !!registered(v)?.methods.has('compare'))));
        const source = args.find(v => v != null && typeof v !== 'number' && v !== cmp);
        const compare = cmp === undefined ? (x: any, y: any) => K.compareTo(x, y) : typeof cmp === 'function' ? cmp : (x: any, y: any) => cmp.compare(x, y) | 0;
        const initial = source === undefined ? undefined : iterate(source);
        if (name === 'PriorityQueue') return new PriorityQueue(initial ?? args.find(v => typeof v === 'number'), compare, equals);
        if (name === 'TreeSet') return new TreeSet(initial, compare);
        const entries = initial && (function* () {
          for (const item of initial) yield item instanceof K.kotlin.Pair ? { key: item.first, value: item.second } : item;
        })();
        return new TreeMap(entries, compare, equals);
      }
      case 'require':
        if (!a) throw makeThrowable('IllegalArgumentException', typeof b === 'function' ? b() : b ?? 'Failed requirement.');
        return unit;
      case 'check':
        if (!a) throw makeThrowable('IllegalStateException', typeof b === 'function' ? b() : b ?? 'Check failed.');
        return unit;
      case 'assert':
        if (!a) throw makeThrowable('AssertionError', typeof b === 'function' ? b() : b ?? 'Assertion failed');
        return unit;
      case 'requireNotNull':
        if (a == null) throw makeThrowable('IllegalArgumentException', typeof b === 'function' ? b() : b ?? 'Required value was null.');
        return a;
      case 'checkNotNull':
        if (a == null) throw makeThrowable('IllegalStateException', typeof b === 'function' ? b() : b ?? 'Required value was null.');
        return a;
      case 'error': throw makeThrowable('IllegalStateException', a ?? 'Illegal state');
      case 'TODO': throw makeThrowable('NotImplementedError', a === undefined ? 'An operation is not implemented.' : `An operation is not implemented: ${str(a)}`);
      case 'minOf': case 'maxOf': {
        const isMin = name === 'minOf';
        return C.reduce_lrrcxv$(C.asIterable_us0mfu$(args), (x: any, y: any) => {
          if (typeof x === 'number' && typeof y === 'number') {
            if (Number.isNaN(x) || Number.isNaN(y)) return NaN;
            return isMin ? Math.min(x, y) : Math.max(x, y);
          }
          return (K.compareTo(x, y) < 0) === isMin ? x : y;
        });
      }
      case 'abs': case 'Math.abs': {
        if (isLong(a)) return M.abs_s8cxhz$(a);
        const t = argTypes?.[0];
        if (t === 'Float') return Math.fround(Math.abs(a));
        if (t === 'Double' || (typeof a === 'number' && !Number.isInteger(a))) return Math.abs(a);
        return M.abs_za3lpa$(a | 0);
      }
      case 'min': case 'Math.min': case 'max': case 'Math.max': {
        const isMax = name.endsWith('max');
        if (isLong(a) || isLong(b)) return (isMax ? M.max_3pjtqy$ : M.min_3pjtqy$)(asLong(a), asLong(b));
        if (typeof a === 'number' && typeof b === 'number') {
          if (Number.isNaN(a) || Number.isNaN(b)) return NaN;
          const out = isMax ? Math.max(a, b) : Math.min(a, b);
          return argTypes?.[0] === 'Float' && argTypes?.[1] === 'Float' ? Math.fround(out) : out;
        }
        return (K.compareTo(a, b) < 0) !== isMax ? a : b;
      }
      case 'Math.round':
        return argTypes?.[0] === 'Float' ? javaMathRoundFloat(a) : javaMathRoundDouble(a);
      case 'round': return argTypes?.[0] === 'Float' ? Math.fround(M.round_14dthe$(a)) : M.round_14dthe$(a);
      case 'sqrt': case 'Math.sqrt': return Math.sqrt(a);
      case 'floor': case 'Math.floor': return Math.floor(a);
      case 'ceil': case 'Math.ceil': return Math.ceil(a);
      case 'Math.pow': return Math.pow(a, b);
      case 'ln': case 'Math.log': return Math.log(a);
      case 'log': return M.log_lu1900$(a, b);
      case 'log2': return Math.log2(a);
      case 'log10': case 'Math.log10': return Math.log10(a);
      case 'exp': case 'Math.exp': return Math.exp(a);
      case 'sin': case 'Math.sin': return Math.sin(a);
      case 'cos': case 'Math.cos': return Math.cos(a);
      case 'tan': case 'Math.tan': return Math.tan(a);
      case 'asin': case 'Math.asin': return Math.asin(a);
      case 'acos': case 'Math.acos': return Math.acos(a);
      case 'atan': case 'Math.atan': return Math.atan(a);
      case 'atan2': case 'Math.atan2': return Math.atan2(a, b);
      case 'hypot': case 'Math.hypot': return Math.hypot(a, b);
      case 'truncate': return Math.trunc(a);
      case 'sign': return isLong(a) ? M.get_sign_mts6qi$(a) : argTypes?.[0] === 'Int' ? M.get_sign_s8ev3n$(a | 0) : Math.sign(a);
      case 'repeat': checkSize(a); C.forEach_i7id1t$(new G.IntRange(0, a - 1), b); return unit;
      default: return fail('global', name);
    }
  }
  function checkSize(n: number) { if (!Number.isInteger(n) || n < 0 || n > 2147483647) throw new Error(`Invalid Kotlin size: ${n}`); }
  function markComparator(v: any) { comparators.add(v); return v; }

  function method(value: any, name: string, args: Args = [], recvType?: string): any {
    safeName(name);
    if (name === 'toString') {
      if (args.length === 1 && (typeof value === 'number' || isLong(value))) {
        return isLong(value) ? T.toString_if0zpk$(value, args[0]) : T.toString_dqglrj$(value | 0, args[0]);
      }
      if (args.length > 0) {
        const reg = registered(value);
        if (reg?.methods.has('toString')) return reg.methods.get('toString')!.apply(value, args);
      }
      return str(value, recvType);
    }
    if (name === 'equals') return equals(value, args[0]);
    if (name === 'hashCode') return hashCode(value);
    if (name === 'isNullOrEmpty') return value == null || method(value, 'isEmpty', []);
    if (name === 'isNullOrBlank') return value == null || method(value, 'isBlank', []);
    if (name === 'orEmpty') {
      if (value != null) return value;
      const base = nonNullName(recvType ?? '');
      if (base === 'String' || base === 'CharSequence') return '';
      if (['Map', 'MutableMap', 'HashMap', 'LinkedHashMap', 'TreeMap', 'SortedMap'].includes(base)) return C.emptyMap_q3lmfv$();
      if (['Set', 'MutableSet', 'HashSet', 'LinkedHashSet', 'TreeSet'].includes(base)) return C.emptySet_287e2$();
      return C.emptyList_287e2$();
    }
    nonNull(value);
    const info = registered(value);
    if (info?.methods.has(name)) return info.methods.get(name)!.apply(value, args);
    if (info?.fields.has(name) && typeof value[name] === 'function') return value[name](...args);
    if (info?.getters.has(name)) { const fn = info.getters.get(name)!.get?.call(value); if (typeof fn === 'function') return fn(...args); }
    if ((info || (typeof value === 'function' && registeredCtors.has(value))) && own(value, name) && typeof value[name] === 'function') {
      return value[name](...args);
    }
    const [a, b] = args;
    if (name === 'let' || name === 'run') return a(value);
    if (name === 'also' || name === 'apply') { a(value); return value; }
    if (name === 'takeIf') return a(value) ? value : null;
    if (name === 'takeUnless') return a(value) ? null : value;
    if (name === 'to') return new K.kotlin.Pair(value, a);
    if (name === 'compareTo') {
      if (isLong(value) && typeof a === 'number' && !Number.isInteger(a)) {
        return Number.isNaN(a) ? -1 : compareLongAndDouble(value, a);
      }
      if (typeof value === 'number' && isLong(a) && !Number.isInteger(value)) {
        return Number.isNaN(value) ? 1 : -compareLongAndDouble(a, value);
      }
      return K.compareTo(value, a);
    }
    if (object(value) && comparators.has(value)) {
      if (name === 'compare') return value.compare(a, b);
      if (name === 'reversed') return markComparator(P.reversed_2avth4$(value));
      if (name === 'thenBy' || name === 'thenByDescending') {
        const next = name === 'thenBy' ? P.compareBy_bvgy4j$([a]) : P.reversed_2avth4$(P.compareBy_bvgy4j$([a]));
        return markComparator(P.then_15rrmw$(value, next));
      }
    }
    if (object(value) && iterators.has(value)) {
      const regIt = registered(value);
      if (regIt?.methods.has(name)) return regIt.methods.get(name)!.apply(value, args);
      if (name === 'hasNext' || name === 'next') return value[name]();
      return fail('iterator method', name);
    }
    if (name === 'iterator') { const result = kotlinIterable(value).iterator(); iterators.add(result); return result; }
    if (value instanceof K.kotlin.Pair || value instanceof K.kotlin.Triple) {
      if (/^component[123]$/.test(name) && typeof value[name] === 'function') return value[name]();
      if (name === 'copy') return value instanceof K.kotlin.Pair ? value.copy_xwzc9p$(...args) : value.copy_1llc0w$(...args);
      if (name === 'toList') return C.listOf_i5x0yv$(value instanceof K.kotlin.Pair ? [value.first, value.second] : [value.first, value.second, value.third]);
    }
    if (type(value, C.Map.Entry) || (object(value) && javaEntries.has(value))) {
      if (name === 'component1') return value.key;
      if (name === 'component2') return value.value;
      if (name === 'setValue' && type(value, C.Map.Entry)) return member(value, 'setValue_11rc$', args);
    }
    if (type(value, C.IndexedValue) && (name === 'component1' || name === 'component2')) return name === 'component1' ? value.index : value.value;
    if (object(value) && destructured.has(value) && (/^component(?:[1-9]|10)$/.test(name) || name === 'toList')) return value[name]();
    if (type(value, T.MatchResult) && name === 'next') return value.next();
    if (value instanceof T.Regex) {
      const table: Dispatch = { matches: 'matches_6bul2c$', containsMatchIn: 'containsMatchIn_6bul2c$', find: 'find_905azu$', findAll: 'findAll_905azu$',
        matchEntire: 'matchEntire_6bul2c$', matchAt: 'matchAt_905azu$', matchesAt: 'matchesAt_905azu$', split: 'split_905azu$', splitToSequence: 'splitToSequence_905azu$', replaceFirst: 'replaceFirst_x2uqeu$' };
      if (name === 'replace') return member(value, typeof b === 'function' ? 'replace_20wsma$' : 'replace_x2uqeu$', args);
      if (own(table, name)) return member(value, table[name], args);
    }
    if (value instanceof T.StringBuilder) {
      if (name === 'plusAssign') { method(value, 'append', [a]); return unit; }
      if (name === 'append') return member(value, K.isChar(a) ? 'append_s8itvh$' : 'append_s8jyv4$', [K.isChar(a) ? code(a) : a]);
      if (name === 'appendLine') { if (args.length) method(value, 'append', args); value.append_s8itvh$(10); return value; }
      if (['clear', 'reverse', 'capacity'].includes(name)) return value[name]();
      if (name === 'get') return K.toBoxedChar(value.charCodeAt(arrayIndex(value, a)));
      if (name === 'set' || name === 'setCharAt') { value.set_6t1mh3$(arrayIndex(value, a), code(b)); return unit; }
      if (name === 'deleteCharAt' || name === 'deleteAt') { value.deleteAt_za3lpa$(a); return value; }
      if (name === 'deleteRange') { value.deleteRange_vux9f0$(a, b); return value; }
      if (name === 'insert') return K.isChar(b) ? value.insert_6t1mh3$(a, code(b)) : value.insert_vqvrqt$(a, str(b));
      if (name === 'substring') return b === undefined ? value.substring_za3lpa$(a) : value.substring_vux9f0$(a, b);
      if (name === 'setLength') return value.setLength_za3lpa$(a);
    }
    if (K.isChar(value)) {
      const table: Dispatch = { isLetterOrDigit: 'isLetterOrDigit_myv2d0$', isLetter: 'isLetter_myv2d0$', isDigit: 'isDigit_myv2d0$', isWhitespace: 'isWhitespace_myv2d0$', isUpperCase: 'isUpperCase_myv2d0$', isLowerCase: 'isLowerCase_myv2d0$' };
      if (own(table, name)) return invoke(T, table[name], code(value));
      // These Kotlin intrinsics are inline-only (not public helper exports).
      if (name === 'lowercaseChar' || name === 'toLowerCase') return char(str(value).toLowerCase().charAt(0));
      if (name === 'uppercaseChar' || name === 'toUpperCase') return K.toBoxedChar(T.uppercaseChar_myv2d0$(code(value)));
      if (name === 'lowercase') return str(value).toLowerCase();
      if (name === 'uppercase') return str(value).toUpperCase();
      if (name === 'toInt') return code(value);
      if (name === 'toChar') return value;
      if (name === 'digitToInt' || name === 'digitToIntOrNull') return invoke(T, `${name}_${a === undefined ? 'myv2d0$' : 'a5dju6$'}`, code(value), ...args);
      if (name === 'plus' || name === 'minus') return binary(name === 'plus' ? '+' : '-', value, a);
      if (name === 'inc' || name === 'dec') return unary(name === 'inc' ? '++' : '--', value, recvType);
    }
    if (typeof value === 'number' || isLong(value)) {
      if (name === 'toLong') return asLong(value);
      if (name === 'toInt') return isLong(value) ? value.toInt() : K.numberToInt(value);
      if (name === 'toDouble') return isLong(value) ? value.toNumber() : value;
      if (name === 'toFloat') return Math.fround(isLong(value) ? value.toNumber() : value);
      if (name === 'toByte') return K.toByte(isLong(value) ? value.toInt() : K.numberToInt(value));
      if (name === 'toShort') return K.toShort(isLong(value) ? value.toInt() : K.numberToInt(value));
      if (name === 'toChar') return K.toBoxedChar(K.toChar(isLong(value) ? value.toInt() : value));
      if (name === 'mod') {
        const floating = /^(Double|Float)\??$/.test(recvType ?? '') || (typeof value === 'number' && !Number.isInteger(value)) || (typeof a === 'number' && !Number.isInteger(a));
        if (!floating && (isLong(value) || isLong(a))) {
          const x = BigInt(asLong(value).toString()), y = BigInt(asLong(a).toString());
          if (y === 0n) throw makeThrowable('ArithmeticException', '/ by zero');
          let r = x % y;
          if (r !== 0n && (r < 0n) !== (y < 0n)) r += y;
          return isLong(a) ? fromBigInt64(r) : Number(r) | 0;
        }
        if (floating) {
          const lhs = isLong(value) ? value.toNumber() : value;
          const rhs = isLong(a) ? a.toNumber() : a;
          const r = lhs % rhs;
          if (Number.isNaN(r)) return NaN;
          const res = (r !== 0 && ((r < 0) !== (rhs < 0))) ? r + rhs : r;
          return recvType === 'Float' ? Math.fround(res) : res;
        }
        const lhs = value | 0, rhs = a | 0;
        if (rhs === 0) throw makeThrowable('ArithmeticException', '/ by zero');
        const r = lhs % rhs;
        return ((r !== 0 && ((r < 0) !== (rhs < 0))) ? r + rhs : r) | 0;
      }
      if (name === 'pow') return Math.pow(isLong(value) ? value.toNumber() : value, isLong(a) ? a.toNumber() : a);
      if (name === 'roundToInt') return M.roundToInt_yrwdxr$(value);
      if (name === 'roundToLong') return M.roundToLong_yrwdxr$(value);
      const ops: Dispatch = { plus: '+', minus: '-', times: '*', div: '/', rem: '%', and: 'and', or: 'or', xor: 'xor', shl: 'shl', shr: 'shr', ushr: 'ushr', rangeTo: '..', rangeUntil: '..<', until: 'until', downTo: 'downTo' };
      if (own(ops, name)) return binary(ops[name], value, a);
      if (name === 'inv') return unary('inv', value);
      if (name === 'inc' || name === 'dec') return unary(name === 'inc' ? '++' : '--', value, recvType);
      if (name === 'coerceAtLeast') return K.compareTo(value, a) < 0 ? a : value;
      if (name === 'coerceAtMost') return K.compareTo(value, a) > 0 ? a : value;
      if (name === 'coerceIn') {
        let lo = a, hi = b;
        if (args.length === 1 && isProgression(a)) {
          if (a.isEmpty()) throw makeThrowable('IllegalArgumentException', `Cannot coerce value to an empty range: ${str(a)}.`);
          lo = a.first;
          hi = a.last;
        }
        if (lo != null && hi != null && K.compareTo(lo, hi) > 0) throw makeThrowable('IllegalArgumentException', `Cannot coerce value to an empty range: maximum ${str(hi)} is less than minimum ${str(lo)}.`);
        return lo != null && K.compareTo(value, lo) < 0 ? lo : hi != null && K.compareTo(value, hi) > 0 ? hi : value;
      }
    }
    if (typeof value === 'string') {
      if (name === 'reversed') return invoke(T, 'reversed_gw00vp$', value).toString();
      if (own(stringHelpers, name)) return invoke(T, stringHelpers[name], value, ...args);
      if (name === 'get') return index(value, a);
      if (name === 'lowercase' || name === 'toLowerCase') return value.toLowerCase();
      if (name === 'uppercase' || name === 'toUpperCase') return value.toUpperCase();
      if (name === 'isEmpty') return value.length === 0;
      if (name === 'isNotEmpty') return value.length !== 0;
      if (name === 'isBlank' || name === 'isNotBlank') { const blank = T.isBlank_gw00vp$(value); return name === 'isBlank' ? blank : !blank; }
      if (name === 'toInt' || name === 'toIntOrNull' || name === 'toLong' || name === 'toLongOrNull') return invoke(T, `${name}_${a === undefined ? 'pdl1vz$' : '6ic1pp$'}`, value, ...args);
      if (name === 'toRegex') return call('Regex', [value, a]);
      if (name === 'substring' || name === 'subSequence') {
        const end = b ?? value.length;
        if (!Number.isInteger(a) || !Number.isInteger(end) || a < 0 || end < a || end > value.length) throw new Error('String index out of bounds');
        return value.substring(a, end);
      }
      if (name === 'trim') return a === undefined ? T.trim_gw00vp$(value).toString() : typeof a === 'function' ? T.trim_ouje1d$(value, (n: number) => a(K.toBoxedChar(n))) : T.trim_wqw3xr$(value, args.map(code));
      if (name === 'trimStart') return a === undefined ? T.trimStart_gw00vp$(value).toString() : typeof a === 'function' ? T.trimStart_ouje1d$(value, (n: number) => a(K.toBoxedChar(n))) : T.trimStart_wqw3xr$(value, args.map(code));
      if (name === 'trimEnd') return a === undefined ? T.trimEnd_gw00vp$(value).toString() : typeof a === 'function' ? T.trimEnd_ouje1d$(value, (n: number) => a(K.toBoxedChar(n))) : T.trimEnd_wqw3xr$(value, args.map(code));
      if (name === 'contains') return a instanceof T.Regex ? a.containsMatchIn_6bul2c$(value) : invoke(T, K.isChar(a) ? 'contains_sgbm27$' : 'contains_li3zpu$', value, K.isChar(a) ? code(a) : a, b);
      if (name === 'matches') return a instanceof T.Regex ? a.matches_6bul2c$(value) : fail('method', name);
      if (name === 'startsWith' || name === 'endsWith') return invoke(T, `${name}_${K.isChar(a) ? 'sgbm27$' : 'li3zpu$'}`, value, K.isChar(a) ? code(a) : a, b);
      if (name === 'indexOf' || name === 'lastIndexOf') return invoke(T, `${name}_${K.isChar(a) ? '8eortd$' : 'l5u8uk$'}`, value, K.isChar(a) ? code(a) : a, b, args[2]);
      if (name === 'replace') return a instanceof T.Regex ? method(a, 'replace', [value, b]) : invoke(T, K.isChar(a) ? 'replace_r2fvfm$' : 'replace_680rmw$', value, K.isChar(a) ? code(a) : a, K.isChar(b) ? code(b) : b, args[2]);
      if (name === 'replaceFirst') return a instanceof T.Regex ? method(a, 'replaceFirst', [value, b]) : invoke(T, K.isChar(a) ? 'replaceFirst_r2fvfm$' : 'replaceFirst_680rmw$', value, K.isChar(a) ? code(a) : a, K.isChar(b) ? code(b) : b, args[2]);
      if (name === 'removeSurrounding') return b === undefined ? T.removeSurrounding_gsj5wt$(value, a) : T.removeSurrounding_xhcipd$(value, a, b);
      if (name === 'split') {
        if (a instanceof T.Regex) return a.split_905azu$(value, b);
        const delimiters = isArray(a) ? Array.from(a) : args.filter(v => typeof v === 'string' || K.isChar(v));
        return invoke(T, delimiters.some(K.isChar) ? 'split_o64adg$' : 'split_ip8yn$', value, delimiters.map(v => K.isChar(v) ? code(v) : v), typeof b === 'boolean' ? b : false, typeof args[2] === 'number' ? args[2] : 0);
      }
      if (name === 'padStart' || name === 'padEnd') return invoke(T, `${name}_vrc1nu$`, value, a, b === undefined ? 32 : code(b));
      if (/^substring(Before|After)(Last)?$/.test(name)) return invoke(T, `${name}_${K.isChar(a) ? '8cymmc$' : 'j4ogox$'}`, value, K.isChar(a) ? code(a) : a, b);
      if (['filter', 'filterNot', 'takeWhile', 'dropWhile'].includes(name)) return invoke(T, `${name}_ouje1d$`, value, (n: number) => a(K.toBoxedChar(n)));
      if (name === 'chunked') return b === undefined ? T.chunked_94bcnn$(value, a) : T.chunked_hq8uo9$(value, a, b);
      if (name === 'windowed') return args[3] === undefined ? T.windowed_l0nco6$(value, a, b, args[2]) : T.windowed_tbil1a$(value, a, b, args[2], args[3]);
      if (name === 'zipWithNext') return a === undefined ? T.zipWithNext_gw00vp$(value) : T.zipWithNext_hf4kax$(value, (x: number, y: number) => a(K.toBoxedChar(x), K.toBoxedChar(y)));
    }
    if (isMap(value)) {
      // The published getOrDefault and remove(key,value) members are stubs.
      if (name === 'getOrDefault') return C.getOrElseNullable_e54js$(value, a, () => b);
      if (name === 'getOrElse') return C.getOrElseNullable_e54js$(value, a, b);
      if (name === 'getValue') return C.getOrImplicitDefault_t9ocha$(value, a);
      if (name === 'mapValues') return C.mapValues_8169ik$(value, a);
      if (name === 'mapKeys') return C.mapKeys_8169ik$(value, a);
      if (name === 'toMap') return C.toMap_abgq59$(value);
      if (name === 'toMutableMap') return C.toMutableMap_abgq59$(value);
      if (own(mapMembers, name)) return member(value, mapMembers[name], args);
      if (name === 'plusAssign') {
        if (a instanceof K.kotlin.Pair) value.put_xwzc9p$(a.first, a.second);
        else if (isMap(a)) for (const entry of iterate(a)) value.put_xwzc9p$(entry.key, entry.value);
        return unit;
      }
      if (name === 'minusAssign') {
        if (isCollection(a) || isArray(a) || isSeq(a)) for (const k of iterate(a)) value.remove_11rb$(k);
        else value.remove_11rb$(a);
        return unit;
      }
      if (name === 'remove') {
        if (args.length < 2) return value.remove_11rb$(a);
        if (!value.containsKey_11rb$(a) || !equals(value.get_11rb$(a), b)) return false;
        value.remove_11rb$(a); return true;
      }
      if (name === 'getOrPut') return C.getOrPut_9wl75a$(value, a, b);
      if (name === 'computeIfAbsent') {
        const old = value.get_11rb$(a);
        if (old != null) return old;
        const next = b(a);
        if (next != null) value.put_xwzc9p$(a, next);
        return next == null ? null : next;
      }
      if (name === 'contains') return value.containsKey_11rb$(a);
    }
    if (isList(value) && own(listMembers, name)) return member(value, listMembers[name], args);
    if (isCollection(value)) {
      if (name === 'plusAssign') {
        if (isCollection(a) || isArray(a) || isSeq(a)) member(value, 'addAll_brywnq$', [C.toList_7wnvza$(kotlinIterable(a))]);
        else member(value, 'add_11rb$', [a]);
        return unit;
      }
      if (name === 'minusAssign') {
        if (isCollection(a) || isArray(a) || isSeq(a)) member(value, 'removeAll_brywnq$', [C.toList_7wnvza$(kotlinIterable(a))]);
        else member(value, 'remove_11rb$', [a]);
        return unit;
      }
      if (name === 'add') return member(value, args.length > 1 ? 'add_wxm5ur$' : 'add_11rb$', args);
      if (name === 'addAll') return member(value, args.length > 1 ? 'addAll_u57x28$' : 'addAll_brywnq$', args.length > 1 ? [a, C.toList_7wnvza$(kotlinIterable(b))] : [C.toList_7wnvza$(kotlinIterable(a))]);
      if (name === 'removeAll' && typeof a === 'function') return isList(value) ? C.removeAll_qafx1e$(value, a) : C.removeAll_uhyeqt$(value, a);
      if (own(collectionMembers, name) && typeof a !== 'function') return member(value, collectionMembers[name], ['containsAll', 'removeAll', 'retainAll'].includes(name) ? [C.toList_7wnvza$(kotlinIterable(a))] : args);
    }
    if (value instanceof C.ArrayDeque) {
      if (['removeFirst', 'removeLast', 'removeFirstOrNull', 'removeLastOrNull', 'first', 'last', 'firstOrNull', 'lastOrNull'].includes(name)) return value[name]();
      if (name === 'addFirst' || name === 'addLast') return value[`${name}_11rb$`](a);
    }
    if (isJava(value)) {
      const names = value instanceof TreeMap ? ['get', 'put', 'set', 'remove', 'containsKey', 'containsValue', 'getOrDefault', 'computeIfAbsent', 'getOrPut', 'clear', 'isEmpty', 'firstKey', 'lastKey', 'floorKey', 'ceilingKey', 'lowerKey', 'higherKey', 'firstEntry', 'lastEntry', 'floorEntry', 'ceilingEntry', 'lowerEntry', 'higherEntry', 'pollFirstEntry', 'pollLastEntry', 'subMap', 'headMap', 'tailMap'] : value instanceof TreeSet ? ['add', 'remove', 'contains', 'clear', 'isEmpty', 'first', 'last', 'floor', 'ceiling', 'lower', 'higher', 'pollFirst', 'pollLast', 'subSet', 'headSet', 'tailSet'] : ['add', 'offer', 'poll', 'peek', 'remove', 'element', 'contains', 'clear', 'isEmpty'];
      if (names.includes(name)) {
        const out = member(value, name, args);
        if (value instanceof TreeMap && name.endsWith('Entry') && out != null && object(out)) javaEntries.add(out);
        return out;
      }
    }
    if (isProgression(value)) {
      if (name === 'step') return value instanceof G.LongProgression ? G.step_9rx6pe$(value, asLong(a)) : value instanceof G.CharProgression ? G.step_kf5xo7$(value, a) : G.step_xsgg7u$(value, a);
      if (name === 'isEmpty') return value.isEmpty();
      if (name === 'contains') {
        if (value.isEmpty()) return false;
        if (value instanceof G.LongProgression) {
          if (!isLong(a) && !(typeof a === 'number' && Number.isInteger(a))) return false;
          const v = asLong(a), s = value.step;
          const inBounds = s.compare(K.Long.ZERO) >= 0 ? value.first.compare(v) <= 0 && v.compare(value.last) <= 0 : value.last.compare(v) <= 0 && v.compare(value.first) <= 0;
          if (!inBounds) return false;
          if (value instanceof G.LongRange) return true;
          return (BigInt(v.toString()) - BigInt(value.first.toString())) % BigInt(s.toString()) === 0n;
        }
        if (value instanceof G.CharProgression) {
          if (!K.isChar(a)) return false;
          const v = code(a), s = value.step;
          const inBounds = s >= 0 ? v >= value.first && v <= value.last : v <= value.first && v >= value.last;
          return inBounds && (value instanceof G.CharRange || (v - value.first) % s === 0);
        }
        if (typeof a !== 'number' || !Number.isInteger(a)) return false;
        const s = value.step;
        const inBounds = s >= 0 ? a >= value.first && a <= value.last : a <= value.first && a >= value.last;
        return inBounds && (value instanceof G.IntRange || (a - value.first) % s === 0);
      }
    }
    const eligible = typeof value === 'string' || isArray(value) || isMap(value) || type(value, C.Iterable) || isSeq(value) || isJava(value) ||
      !!registered(value)?.supers.has('Iterable') || !!registered(value)?.supers.has('MutableIterable');
    if (!eligible) return fail('method', name);
    const seq = isSeq(value);
    const ns = seq ? S : C;
    const receiver = seq ? value : kotlinIterable(value);
    const table = seq ? sequenceHelpers : iterableHelpers;
    if (isArray(value) && name === 'get') return index(value, a);
    if (isArray(value) && name === 'set') return setIndex(value, a, b);
    if ((isList(value) || isArray(value)) && /^component[1-5]$/.test(name)) return index(value, Number(name.slice(9)) - 1);
    if (isArray(value) && name === 'fill') {
      const from = b ?? 0, to = args[2] ?? value.length;
      if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || from > to || to > value.length) {
        throw makeThrowable('IndexOutOfBoundsException', `fromIndex: ${from}, toIndex: ${to}, size: ${value.length}`);
      }
      const item = K.isCharArray(value) ? code(a) : a;
      for (let i = from; i < to; i++) value[i] = item;
      return unit;
    }
    if (isArray(value) && (name === 'copyOf' || name === 'copyOfRange')) {
      const from = name === 'copyOfRange' ? a : 0;
      const to = name === 'copyOfRange' ? b : (a ?? value.length);
      if (name === 'copyOfRange') {
        if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || from > to || to > value.length) {
          throw makeThrowable('IndexOutOfBoundsException', `fromIndex: ${from}, toIndex: ${to}, size: ${value.length}`);
        }
      } else {
        checkSize(to);
      }
      const len = to - from;
      const copyCount = Math.min(len, Math.max(0, value.length - from));
      let out: any;
      if (K.isIntArray(value)) out = new Int32Array(len);
      else if (K.isByteArray(value)) out = new Int8Array(len);
      else if (K.isShortArray(value)) out = new Int16Array(len);
      else if (K.isFloatArray(value)) out = new Float32Array(len);
      else if (K.isDoubleArray(value)) out = new Float64Array(len);
      else if (K.isCharArray(value)) out = K.charArray(len);
      else if (K.isLongArray(value)) out = K.longArrayF(len, () => K.Long.ZERO);
      else if (K.isBooleanArray(value)) out = K.booleanArrayF(len, () => false);
      else out = K.newArray(len, null);
      for (let i = 0; i < copyCount; i++) out[i] = value[from + i];
      return out;
    }
    if (isArray(value) && name === 'contentEquals') {
      if (!isArray(a) || value.length !== a.length) return false;
      for (let i = 0; i < value.length; i++) {
        const x = K.isCharArray(value) ? K.toBoxedChar(value[i]) : value[i];
        const y = K.isCharArray(a) ? K.toBoxedChar(a[i]) : a[i];
        if (!equals(x, y)) return false;
      }
      return true;
    }
    if (isArray(value) && name === 'contentToString') return dataStr(value);
    if (isArray(value) && (name === 'minOrNull' || name === 'maxOrNull' || name === 'min' || name === 'max')) {
      if (value.length === 0) return null;
      let extreme = value[0];
      for (let i = 1; i < value.length; i++) {
        const item = value[i];
        if (name === 'minOrNull' || name === 'min' ? (K.compareTo(item, extreme) < 0) : (K.compareTo(item, extreme) > 0)) {
          extreme = item;
        }
      }
      return extreme;
    }
    if (name === 'asSequence' && seq) return value;
    if (name === 'asList') return isArray(value) ? (K.isCharArray(value) ? C.asList_355ntz$(value) : C.asList_us0mfu$(value)) : C.toList_7wnvza$(receiver);
    if (name === 'toTypedArray') return Array.from(iterate(value));
    if (name === 'asReversed') return isList(value) ? C.asReversed_2p1efm$(value) : method(value, 'reversed', []);
    if (name === 'shuffled') return C.shuffled_7wnvza$(receiver);
    if (name === 'onEach') { C.onEach_w8vc4v$(receiver, a); return value; }
    if (name === 'onEachIndexed') { let idx = 0; for (const item of iterate(value)) a(idx++, item); return value; }
    if (name === 'find') return invoke(ns, seq ? 'firstOrNull_euau3h$' : 'firstOrNull_6jwkkr$', receiver, a);
    if (name === 'findLast') return invoke(ns, seq ? 'lastOrNull_euau3h$' : 'lastOrNull_6jwkkr$', receiver, a);
    if (name === 'min') return invoke(ns, seq ? 'minOrNull_gtzq52$' : 'minOrNull_exjks8$', receiver);
    if (name === 'max') return invoke(ns, seq ? 'maxOrNull_gtzq52$' : 'maxOrNull_exjks8$', receiver);
    if (name === 'minOf' || name === 'maxOf') {
      const isMin = name === 'minOf';
      let hasAny = false;
      let best: any;
      for (const item of iterate(value)) {
        const v = a(item);
        if (!hasAny) { hasAny = true; best = v; }
        else if (typeof v === 'number' && typeof best === 'number') {
          if (Number.isNaN(v) || Number.isNaN(best)) best = NaN;
          else best = isMin ? Math.min(best, v) : Math.max(best, v);
        } else if ((K.compareTo(v, best) < 0) === isMin) {
          best = v;
        }
      }
      if (!hasAny) throw makeThrowable('NoSuchElementException', 'Collection is empty.');
      return best;
    }
    if (name === 'average') {
      let sum = 0, count = 0;
      for (const item of iterate(value)) {
        sum += isLong(item) ? item.toNumber() : Number(item);
        count++;
      }
      return count === 0 ? NaN : sum / count;
    }
    if (name === 'binarySearch') {
      const target = isArray(value) ? (K.isCharArray(value) ? C.asList_355ntz$(value) : C.asList_us0mfu$(value)) : isList(value) ? value : C.toList_7wnvza$(receiver);
      if (args.length === 1 && typeof a === 'function') return C.binarySearch_sr7qim$(target, 0, target.size, a);
      if (typeof b === 'function' || (object(b) && comparators.has(b))) {
        return C.binarySearch_vikexg$(target, a, comparator(b), args[2] ?? 0, args[3] ?? target.size);
      }
      return C.binarySearch_jhx6be$(target, a, b ?? 0, args[2] ?? target.size);
    }
    if (name === 'getOrElse') {
      if (isArray(value)) return Number.isInteger(a) && a >= 0 && a < value.length ? index(value, a) : b(a);
      if (isList(value)) return Number.isInteger(a) && a >= 0 && a < value.size ? value.get_za3lpa$(a) : b(a);
      const list = C.toList_7wnvza$(receiver);
      return Number.isInteger(a) && a >= 0 && a < list.size ? list.get_za3lpa$(a) : b(a);
    }
    if (name === 'getOrNull') return seq ? S.elementAtOrNull_wuwhe2$(value, a) : C.elementAtOrNull_ba2ldo$(receiver, a);
    if (name === 'elementAt' || name === 'elementAtOrNull') return seq ? S[`${name}_wuwhe2$`](value, a) : C[`${name}_ba2ldo$`](receiver, a);
    if (name === 'isEmpty' || name === 'isNotEmpty') { const empty = !receiver.iterator().hasNext(); return name === 'isEmpty' ? empty : !empty; }
    if (name === 'removeFirst' && isList(value)) return value.removeAt_za3lpa$(0);
    if (name === 'removeLast' && isList(value)) return value.removeAt_za3lpa$(value.size - 1);
    if (name === 'sort' || name === 'sortDescending' || name === 'sortBy' || name === 'sortByDescending' || name === 'sortWith' || name === 'reverse') {
      if (!isList(value) && !isArray(value)) return fail('mutable list method', name);
      const target = isArray(value) ? C.asList_us0mfu$(value) : value;
      if (name === 'sort') return C.sort_4wi501$(target);
      if (name === 'sortDescending') return C.sortDescending_4wi501$(target);
      if (name === 'reverse') return C.reverse_vvxzk3$(target);
      return invoke(C, name === 'sortWith' ? 'sortWith_nqfjgj$' : name === 'sortBy' ? 'sortBy_yag3x6$' : 'sortByDescending_yag3x6$', target, name === 'sortWith' ? comparator(a) : a);
    }
    if (name === 'flatMap') return seq ? S.flatMap_49vfel$(receiver, (v: any) => kotlinIterable(a(v))) : C.flatMap_en2w03$(receiver, (v: any) => kotlinIterable(a(v)));
    if (name === 'sum' || name === 'sumOf') {
      const hint = name === 'sum' ? (object(value) ? elementTypes.get(value) : undefined) ??
        (K.isLongArray(value) ? 'Long' : K.isDoubleArray(value) ? 'Double' : K.isFloatArray(value) ? 'Float' : undefined) : undefined;
      if (name === 'sum' && hint) {
        const key = hint === 'Long' ? (seq ? 'sum_n83ncx$' : 'sum_dmxgdv$') :
          /^(Float|Double)$/.test(hint) ? (seq ? 'sum_1bslqu$' : 'sum_l63kqw$') : (seq ? 'sum_j17fkc$' : 'sum_plj8ka$');
        return invoke(ns, key, receiver);
      }
      // The ABI erases lambda return types. Use checker's inferred result type when available,
      // and infer untagged numeric results in a single official fold (never re-evaluate selector).
      const initKind = name === 'sumOf' && recvType === 'Long' ? 'Long' : name === 'sumOf' && /^(Float|Double)$/.test(recvType ?? '') ? 'Double' : 'Int';
      const initTotal = initKind === 'Long' ? K.Long.ZERO : 0;
      const result = invoke(ns, seq ? 'fold_azbry2$' : 'fold_l1hrho$', receiver,
        { total: initTotal, kind: initKind }, (state: { total: any; kind: string }, item: any) => {
          const next = name === 'sumOf' ? a(item) : item;
          const kind = state.kind === 'Double' || (typeof next === 'number' && !Number.isInteger(next)) ? 'Double' : isLong(next) || state.kind === 'Long' ? 'Long' : 'Int';
          return { total: binary('+', state.total, next, kind, kind), kind };
        });
      return result.total;
    }
    if (['first', 'last', 'single', 'firstOrNull', 'lastOrNull', 'singleOrNull', 'any', 'none', 'count'].includes(name))
      return invoke(ns, `${name}_${seq ? a === undefined ? 'veqyi0$' : 'euau3h$' : a === undefined ? '7wnvza$' : '6jwkkr$'}`, receiver, ...args);
    if (name === 'chunked') return invoke(ns, seq ? b === undefined ? 'chunked_wuwhe2$' : 'chunked_b62g8t$' : b === undefined ? 'chunked_ba2ldo$' : 'chunked_oqjilr$', receiver, ...args);
    if (name === 'windowed') return invoke(ns, seq ? args[3] === undefined ? 'windowed_1ll6yl$' : 'windowed_4fyara$' : args[3] === undefined ? 'windowed_vo9c23$' : 'windowed_au5p4$', receiver, ...args);
    if (name === 'zipWithNext') return invoke(ns, seq ? a === undefined ? 'zipWithNext_veqyi0$' : 'zipWithNext_k332kq$' : a === undefined ? 'zipWithNext_7wnvza$' : 'zipWithNext_kvcuaw$', receiver, ...args);
    if (name === 'zip') return invoke(ns, seq ? b === undefined ? 'zip_r7q3s9$' : 'zip_etk53i$' : b === undefined ? 'zip_45mdf7$' : 'zip_3h9v02$', receiver, seq ? method(a, 'asSequence', []) : kotlinIterable(a), ...(b === undefined ? [] : [b]));
    if (name === 'groupBy' || name === 'associateBy') return invoke(ns, `${name}_${seq ? b === undefined ? 'z5avom$' : 'rpj48c$' : b === undefined ? 'dvm6j0$' : '6kgnfi$'}`, receiver, ...args);
    if (own(table, name)) return invoke(ns, table[name], receiver, ...(name === 'sortedWith' ? [comparator(a)] : args));
    return fail('method', name);
  }
  function cast(value: any, name: string): any {
    const nullable = name.endsWith('?');
    if (value == null) {
      if (nullable) return null;
      throw makeThrowable('NullPointerException', `null cannot be cast to non-null type ${name}`);
    }
    const base = nonNullName(name);
    if (!is(value, name)) {
      throw makeThrowable('ClassCastException', `Cannot cast to ${base}`);
    }
    return value;
  }
  function nonNullName(name: string): string {
    return name.replace(/\?$/, '').replace(/<.*>/, '').split('.').pop()!;
  }
  // Explicit companion constants, represented by inert tokens, never JS classes.
  const constants: Record<string, Record<string, any>> = {
    Byte: { MIN_VALUE: -128, MAX_VALUE: 127, SIZE_BITS: 8, SIZE_BYTES: 1 },
    Short: { MIN_VALUE: -32768, MAX_VALUE: 32767, SIZE_BITS: 16, SIZE_BYTES: 2 },
    Int: { MIN_VALUE: -2147483648, MAX_VALUE: 2147483647, SIZE_BITS: 32, SIZE_BYTES: 4 },
    Long: { MIN_VALUE: K.Long.MIN_VALUE, MAX_VALUE: K.Long.MAX_VALUE, SIZE_BITS: 64, SIZE_BYTES: 8 },
    Char: { MIN_VALUE: char('\u0000'), MAX_VALUE: char('\uffff') },
    Double: { NaN: NaN, POSITIVE_INFINITY: Infinity, NEGATIVE_INFINITY: -Infinity, MAX_VALUE: Number.MAX_VALUE, MIN_VALUE: Number.MIN_VALUE },
    Float: { NaN: NaN, POSITIVE_INFINITY: Infinity, NEGATIVE_INFINITY: -Infinity, MAX_VALUE: 3.4028234663852886e38, MIN_VALUE: 1.401298464324817e-45 },
    Boolean: {},
    String: {},
    RegexOption: { IGNORE_CASE: T.RegexOption.IGNORE_CASE, MULTILINE: T.RegexOption.MULTILINE },
  };
  function varargPack(arrayType: string, items: any[]): any {
    switch (arrayType) {
      case 'IntArray': return new Int32Array(items);
      case 'ByteArray': return new Int8Array(items);
      case 'ShortArray': return new Int16Array(items);
      case 'FloatArray': return new Float32Array(items);
      case 'DoubleArray': return new Float64Array(items);
      case 'CharArray': return K.charArrayOf(...items.map(code));
      case 'LongArray': return K.longArrayOf(...items);
      case 'BooleanArray': return K.booleanArrayOf(...items);
      default: return items;
    }
  }
  for (const [name, props] of Object.entries(constants)) { const token = Object.freeze(Object.create(null)); statics.set(token, props); staticNames.set(name, token); }
  return { call, method, get, set, index, setIndex, iterate, binary, unary, nonNull, is, cast, str, dataStr, long, char, equals, hashCode, sequence, registerClass, superMethod, superGet, superSet, varargPack, unit };
}

export type KotlinRuntime = ReturnType<typeof createRuntime>;
