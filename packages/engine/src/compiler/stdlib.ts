import K from 'kotlin';
import { PriorityQueue, TreeMap, TreeSet } from './java-util-prelude.ts';

// Exact public exports of npm kotlin@1.9.25. No dynamic export-name lookup is
// performed on Kotlin program input. Inline wrappers are called normally: their
// JS function.length is often zero, even when they require arguments.
const C = K.kotlin.collections;
const S = K.kotlin.sequences;
const T = K.kotlin.text;
const G = K.kotlin.ranges;
const P = K.kotlin.comparisons;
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

/** The only runtime surface exposed to compiler-generated code. K stays private. */
export function createRuntime(onStdout: (chunk: string) => void) {
  type Registration = { name: string; ctor: any; fields: Set<string>; methods: Map<string, Function>; getters: Map<string, PropertyDescriptor>; data: boolean };
  const classes = new Map<string, Registration>();
  const prototypes = new WeakMap<object, Registration>();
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
  function checkValue(v: any): void {
    if (!object(v) || registered(v) || isArray(v) || isLong(v) || K.isChar(v) ||
      isMap(v) || type(v, C.Iterable) || isSeq(v) || isJava(v) || isProgression(v) ||
      v instanceof K.kotlin.Pair || v instanceof K.kotlin.Triple || v instanceof T.Regex ||
      v instanceof T.StringBuilder || v instanceof T.RegexOption || v instanceof T.MatchGroup ||
      type(v, C.Map.Entry) || type(v, C.IndexedValue) || type(v, T.MatchResult) || type(v, T.MatchGroupCollection) ||
      comparators.has(v) || destructured.has(v) || iterators.has(v) || javaEntries.has(v)) return;
    fail('unregistered receiver', typeof v);
  }
  const str = (v: any): string => { checkValue(v); return K.toString(v == null ? null : v); };
  const equals = (a: any, b: any): boolean => { checkValue(a); checkValue(b); return K.equals(a == null ? null : a, b == null ? null : b); };
  const hashCode = (v: any): number => { checkValue(v); return K.hashCode(v == null ? null : v); };
  const long = (decimal: string) => T.toLong_pdl1vz$(decimal);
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
    if (typeof value !== 'function') throw new Error('Comparator requires a comparison function');
    const result = { compare: (a: any, b: any) => value(a, b) | 0 };
    comparators.add(result);
    return result;
  };
  function kotlinIterable(value: any): any {
    nonNull(value);
    if (isSeq(value)) return S.asIterable_veqyi0$(value);
    if (isMap(value)) return value.entries;
    if (typeof value === 'string') return T.toList_gw00vp$(value);
    if (isArray(value)) return K.isCharArray(value) ? C.asIterable_355ntz$(value) : C.asIterable_us0mfu$(value);
    if (type(value, C.Iterable)) return value;
    if (isJava(value)) return { iterator: () => jsIterator((function* () {
      for (const item of value) {
        if (value instanceof TreeMap) javaEntries.add(item);
        yield item;
      }
    })()) };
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
  function registerClass(name: string, ctor: any, fields: string[], data: boolean): void {
    safeName(name);
    if (typeof ctor !== 'function' || !ctor.prototype || ctor === Object || ctor === Function)
      throw new Error(`Invalid class registration: ${name}`);
    fields.forEach(safeName);
    const parent = prototypes.get(Object.getPrototypeOf(ctor.prototype));
    const methods = new Map<string, Function>(parent?.methods);
    const getters = new Map<string, PropertyDescriptor>(parent?.getters);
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
    const info = { name, ctor, fields: new Set([...(parent?.fields ?? []), ...fields]), methods, getters, data };
    classes.set(name, info);
    prototypes.set(ctor.prototype, info);
  }
  function arrayIndex(value: any, key: any): number {
    if (!Number.isInteger(key) || key < 0 || key >= value.length)
      throw K.kotlin.IndexOutOfBoundsException_init(`Index ${str(key)} out of bounds for length ${value.length}`);
    return key;
  }
  function index(value: any, key: any): any {
    nonNull(value);
    if (isMap(value)) return value.get_11rb$(key);
    if (value instanceof TreeMap) return value.get(key);
    if (isList(value)) return value.get_za3lpa$(key);
    if (typeof value === 'string') return char(value.charAt(arrayIndex(value, key)));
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
    if (isArray(value)) { value[arrayIndex(value, key)] = K.isCharArray(value) ? code(item) : item; return; }
    const info = registered(value);
    if (info?.methods.has('set')) return info.methods.get('set')!.call(value, key, item);
    return fail('indexed assignment', typeof value);
  }
  function get(value: any, name: string): any {
    safeName(name); nonNull(value);
    if (object(value) && statics.has(value)) {
      const props = statics.get(value)!;
      if (own(props, name)) return props[name];
      return fail('static property', name);
    }
    if ((typeof value === 'function' || object(value)) && own(value, name)) return value[name];
    const info = registered(value);
    if (info) {
      if (info.fields.has(name) && own(value, name)) return value[name];
      const d = info.getters.get(name);
      if (d?.get) return d.get.call(value);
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
    const base = name.replace(/\?$/, '').replace(/<.*>/, '').split('.').pop()!;
    if (value == null) return nullable;
    if (classes.has(base)) return value instanceof classes.get(base)!.ctor;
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
      case 'Throwable': case 'Exception': case 'Error': case 'RuntimeException':
      case 'IllegalArgumentException': case 'IllegalStateException': case 'IndexOutOfBoundsException':
      case 'NoSuchElementException': case 'NullPointerException': case 'ArithmeticException':
        return value instanceof Error || (object(value) && K.isType(value, K.kotlin.Throwable));
    }
    if (classes.has(base)) return value instanceof classes.get(base)!.ctor;
    const types: Record<string, any> = { Iterable: C.Iterable, Collection: C.Collection, MutableCollection: C.MutableCollection,
      List: C.List, MutableList: C.MutableList, Set: C.Set, MutableSet: C.MutableSet, Map: C.Map, MutableMap: C.MutableMap,
      ArrayList: C.ArrayList, HashMap: C.HashMap, HashSet: C.HashSet, LinkedHashMap: C.LinkedHashMap, LinkedHashSet: C.LinkedHashSet,
      ArrayDeque: C.ArrayDeque, Pair: K.kotlin.Pair, Triple: K.kotlin.Triple, Regex: T.Regex, StringBuilder: T.StringBuilder,
      IntRange: G.IntRange, LongRange: G.LongRange, CharRange: G.CharRange };
    return own(types, base) ? type(value, types[base]) : fail('type', name);
  }
  function binary(op: string, a: any, b: any, leftType?: string, rightType?: string): any {
    if (op === '==') return equals(a, b);
    if (op === '!=') return !equals(a, b);
    if (op === '===') return a === b;
    if (op === '!==') return a !== b;
    if (op === '?:') return a == null ? b : a;
    if (op === '&&') return a && b;
    if (op === '||') return a || b;
    if (op === 'in' || op === '!in') { const result = method(b, 'contains', [a]); return op === 'in' ? result : !result; }
    if (op === 'to') return new K.kotlin.Pair(a, b);
    if (op === '+' && (typeof a === 'string' || typeof b === 'string')) return str(a) + str(b);
    if (op === '..' || op === '..<' || op === 'until' || op === 'downTo') {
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
    if (['<', '<=', '>', '>='].includes(op)) {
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
    const floating = /^(Double|Float)\??$/.test(leftType ?? '') || /^(Double|Float)\??$/.test(rightType ?? '') ||
      (typeof a === 'number' && !Number.isInteger(a)) || (typeof b === 'number' && !Number.isInteger(b));
    if (!floating && (isLong(a) || isLong(b) || leftType === 'Long' || rightType === 'Long')) {
      const ops: Dispatch = { '+': 'add', '-': 'subtract', '*': 'multiply', '/': 'div', '%': 'modulo', and: 'and', or: 'or', xor: 'xor', shl: 'shiftLeft', shr: 'shiftRight', ushr: 'shiftRightUnsigned' };
      if (!own(ops, op)) return fail('Long operator', op);
      return asLong(a)[ops[op]](['shl', 'shr', 'ushr'].includes(op) ? Number(b) : asLong(b));
    }
    if (isLong(a)) a = a.toNumber();
    if (isLong(b)) b = b.toNumber();
    if (typeof a === 'boolean' && typeof b === 'boolean') {
      if (op === 'and') return a && b;
      if (op === 'or') return a || b;
      if (op === 'xor') return a !== b;
    }
    if (typeof a !== 'number' || typeof b !== 'number') return fail('operator', op);
    if (!floating && (op === '/' || op === '%') && b === 0) throw K.kotlin.ArithmeticException_init('/ by zero');
    const finish = (v: number) => floating ? (leftType === 'Float' && rightType !== 'Double' ? Math.fround(v) : v) : v | 0;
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
    if (op === '!') return !a;
    if (op === '++') return binary('+', a, 1, hint, 'Int');
    if (op === '--') return binary('-', a, 1, hint, 'Int');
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

  function call(name: string, args: Args = [], typeArgs?: string[]): any {
    safeName(name);
    if (/^(kotlin\.(collections\.|sequences\.|text\.|ranges\.|comparisons\.)?|java\.util\.)/.test(name)) name = name.replace(/^(kotlin\.(collections\.|sequences\.|text\.|ranges\.|comparisons\.)?|java\.util\.)/, '');
    const [a, b] = args;
    if (classes.has(name)) return new (classes.get(name)!.ctor)(...args);
    if (own(factories, name)) return tagged(invoke(C, factories[name], args), typeArgs);
    if (staticNames.has(name)) return staticNames.get(name);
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
      case 'print': onStdout(str(a)); return;
      case 'println': onStdout((args.length ? str(a) : '') + '\n'); return;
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
        const cmp = args.find(v => typeof v === 'function' || (object(v) && comparators.has(v)));
        const source = args.find(v => v != null && typeof v !== 'number' && v !== cmp);
        const compare = cmp === undefined ? (x: any, y: any) => K.compareTo(x, y) : typeof cmp === 'function' ? cmp : (x: any, y: any) => cmp.compare(x, y);
        const initial = source === undefined ? undefined : iterate(source);
        if (name === 'PriorityQueue') return new PriorityQueue(initial ?? args.find(v => typeof v === 'number'), compare);
        if (name === 'TreeSet') return new TreeSet(initial, compare);
        const entries = initial && (function* () {
          for (const item of initial) yield item instanceof K.kotlin.Pair ? { key: item.first, value: item.second } : item;
        })();
        return new TreeMap(entries, compare);
      }
      case 'require': case 'check': case 'assert': if (!a) throw new Error(typeof b === 'function' ? str(b()) : b ?? `${name} failed`); return;
      case 'requireNotNull': case 'checkNotNull': if (a == null) throw new Error(typeof b === 'function' ? str(b()) : b ?? 'Required value was null'); return a;
      case 'error': case 'TODO': throw new Error(a ?? 'Not yet implemented');
      case 'minOf': case 'maxOf': return C.reduce_lrrcxv$(C.asIterable_us0mfu$(args), (x: any, y: any) => (K.compareTo(x, y) < 0) === (name === 'minOf') ? x : y);
      case 'abs': return isLong(a) ? a.isNegative() ? a.negate() : a : Math.abs(a);
      case 'sqrt': return Math.sqrt(a);
      case 'repeat': checkSize(a); C.forEach_i7id1t$(new G.IntRange(0, a - 1), b); return;
      default: return fail('global', name);
    }
  }
  function checkSize(n: number) { if (!Number.isInteger(n) || n < 0 || n > 2147483647) throw new Error(`Invalid Kotlin size: ${n}`); }
  function markComparator(v: any) { comparators.add(v); return v; }

  function method(value: any, name: string, args: Args = []): any {
    safeName(name);
    if (name === 'toString') return str(value);
    if (name === 'equals') return equals(value, args[0]);
    if (name === 'hashCode') return hashCode(value);
    if (name === 'isNullOrEmpty') return value == null || method(value, 'isEmpty', []);
    if (name === 'isNullOrBlank') return value == null || method(value, 'isBlank', []);
    nonNull(value);
    const info = registered(value);
    if (info?.methods.has(name)) return info.methods.get(name)!.apply(value, args);
    const [a, b] = args;
    if (name === 'let' || name === 'run') return a(value);
    if (name === 'also' || name === 'apply') { a(value); return value; }
    if (name === 'takeIf') return a(value) ? value : null;
    if (name === 'takeUnless') return a(value) ? null : value;
    if (name === 'to') return new K.kotlin.Pair(value, a);
    if (name === 'compareTo') return K.compareTo(value, a);
    if (object(value) && comparators.has(value)) {
      if (name === 'compare') return value.compare(a, b);
      if (name === 'reversed') return markComparator(P.reversed_2avth4$(value));
      if (name === 'thenBy' || name === 'thenByDescending') {
        const next = name === 'thenBy' ? P.compareBy_bvgy4j$([a]) : P.reversed_2avth4$(P.compareBy_bvgy4j$([a]));
        return markComparator(P.then_15rrmw$(value, next));
      }
    }
    if (object(value) && iterators.has(value)) {
      if (name === 'hasNext' || name === 'next') return value[name]();
      return fail('iterator method', name);
    }
    if (name === 'iterator') { const result = kotlinIterable(value).iterator(); iterators.add(result); return result; }
    if (value instanceof K.kotlin.Pair || value instanceof K.kotlin.Triple) {
      if (/^component[123]$/.test(name) && typeof value[name] === 'function') return value[name]();
      if (name === 'copy') return value instanceof K.kotlin.Pair ? value.copy_xwzc9p$(...args) : value.copy_1llc0w$(...args);
      if (name === 'toList') return C.listOf_i5x0yv$(value instanceof K.kotlin.Pair ? [value.first, value.second] : [value.first, value.second, value.third]);
    }
    if (type(value, C.Map.Entry)) {
      if (name === 'component1') return value.key;
      if (name === 'component2') return value.value;
      if (name === 'setValue') return member(value, 'setValue_11rc$', args);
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
      if (name === 'append') return member(value, K.isChar(a) ? 'append_s8itvh$' : 'append_s8jyv4$', [K.isChar(a) ? code(a) : a]);
      if (name === 'appendLine') { if (args.length) method(value, 'append', args); value.append_s8itvh$(10); return value; }
      if (['clear', 'reverse', 'capacity'].includes(name)) return value[name]();
      if (name === 'get') return K.toBoxedChar(value.charCodeAt(arrayIndex(value, a)));
      if (name === 'set') return value.set_6t1mh3$(a, code(b));
      if (name === 'substring') return b === undefined ? value.substring_za3lpa$(a) : value.substring_vux9f0$(a, b);
      if (name === 'setLength') return value.setLength_za3lpa$(a);
    }
    if (K.isChar(value)) {
      const table: Dispatch = { isLetterOrDigit: 'isLetterOrDigit_myv2d0$', isLetter: 'isLetter_myv2d0$', isDigit: 'isDigit_myv2d0$', isWhitespace: 'isWhitespace_myv2d0$' };
      if (own(table, name)) return invoke(T, table[name], code(value));
      // These Kotlin intrinsics are inline-only (not public helper exports).
      if (name === 'lowercaseChar') return char(str(value).toLowerCase().charAt(0));
      if (name === 'uppercaseChar') return K.toBoxedChar(T.uppercaseChar_myv2d0$(code(value)));
      if (name === 'lowercase') return str(value).toLowerCase();
      if (name === 'uppercase') return str(value).toUpperCase();
      if (name === 'toInt') return code(value);
      if (name === 'digitToInt' || name === 'digitToIntOrNull') return invoke(T, `${name}_${a === undefined ? 'myv2d0$' : 'a5dju6$'}`, code(value), ...args);
      if (name === 'plus' || name === 'minus') return binary(name === 'plus' ? '+' : '-', value, a);
      if (name === 'inc' || name === 'dec') return unary(name === 'inc' ? '++' : '--', value);
    }
    if (typeof value === 'number' || isLong(value)) {
      if (name === 'toLong') return asLong(value);
      if (name === 'toInt') return isLong(value) ? value.toInt() : K.numberToInt(value);
      if (name === 'toDouble') return isLong(value) ? value.toNumber() : value;
      if (name === 'toFloat') return Math.fround(isLong(value) ? value.toNumber() : value);
      if (name === 'toByte') return K.toByte(isLong(value) ? value.toInt() : K.numberToInt(value));
      if (name === 'toShort') return K.toShort(isLong(value) ? value.toInt() : K.numberToInt(value));
      if (name === 'toChar') return K.toBoxedChar(K.toChar(isLong(value) ? value.toInt() : value));
      const ops: Dispatch = { plus: '+', minus: '-', times: '*', div: '/', rem: '%', mod: '%', and: 'and', or: 'or', xor: 'xor', shl: 'shl', shr: 'shr', ushr: 'ushr', rangeTo: '..', rangeUntil: '..<', until: 'until', downTo: 'downTo' };
      if (own(ops, name)) return binary(ops[name], value, a);
      if (name === 'inv') return unary('inv', value);
      if (name === 'inc' || name === 'dec') return unary(name === 'inc' ? '++' : '--', value);
      if (name === 'coerceAtLeast') return K.compareTo(value, a) < 0 ? a : value;
      if (name === 'coerceAtMost') return K.compareTo(value, a) > 0 ? a : value;
      if (name === 'coerceIn') { if (a != null && b != null && K.compareTo(a, b) > 0) throw new Error('Empty coercion range'); return a != null && K.compareTo(value, a) < 0 ? a : b != null && K.compareTo(value, b) > 0 ? b : value; }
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
      if (name === 'contains') return a instanceof T.Regex ? a.containsMatchIn_6bul2c$(value) : invoke(T, K.isChar(a) ? 'contains_sgbm27$' : 'contains_li3zpu$', value, K.isChar(a) ? code(a) : a, b);
      if (name === 'startsWith' || name === 'endsWith') return invoke(T, `${name}_${K.isChar(a) ? 'sgbm27$' : 'li3zpu$'}`, value, K.isChar(a) ? code(a) : a, b);
      if (name === 'indexOf' || name === 'lastIndexOf') return invoke(T, `${name}_${K.isChar(a) ? '8eortd$' : 'l5u8uk$'}`, value, K.isChar(a) ? code(a) : a, b, args[2]);
      if (name === 'replace') return a instanceof T.Regex ? method(a, 'replace', [value, b]) : invoke(T, K.isChar(a) ? 'replace_r2fvfm$' : 'replace_680rmw$', value, K.isChar(a) ? code(a) : a, K.isChar(b) ? code(b) : b, args[2]);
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
      if (name === 'getValue') return C.getOrImplicitDefault_t9ocha$(value, a);
      if (own(mapMembers, name)) return member(value, mapMembers[name], args);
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
      if (name === 'add') return member(value, args.length > 1 ? 'add_wxm5ur$' : 'add_11rb$', args);
      if (name === 'addAll') return member(value, args.length > 1 ? 'addAll_u57x28$' : 'addAll_brywnq$', args.length > 1 ? [a, C.toList_7wnvza$(kotlinIterable(b))] : [C.toList_7wnvza$(kotlinIterable(a))]);
      if (own(collectionMembers, name) && typeof a !== 'function') return member(value, collectionMembers[name], ['containsAll', 'removeAll', 'retainAll'].includes(name) ? [C.toList_7wnvza$(kotlinIterable(a))] : args);
    }
    if (value instanceof C.ArrayDeque) {
      if (['removeFirst', 'removeLast', 'removeFirstOrNull', 'removeLastOrNull', 'first', 'last', 'firstOrNull', 'lastOrNull'].includes(name)) return value[name]();
      if (name === 'addFirst' || name === 'addLast') return value[`${name}_11rb$`](a);
    }
    if (isJava(value)) {
      const names = value instanceof TreeMap ? ['get', 'put', 'set', 'remove', 'containsKey', 'containsValue', 'getOrDefault', 'computeIfAbsent', 'getOrPut', 'clear', 'isEmpty', 'firstKey', 'lastKey', 'floorKey', 'ceilingKey', 'lowerKey', 'higherKey', 'firstEntry', 'lastEntry', 'pollFirstEntry', 'pollLastEntry', 'subMap', 'headMap', 'tailMap'] : value instanceof TreeSet ? ['add', 'remove', 'contains', 'clear', 'isEmpty', 'first', 'last', 'floor', 'ceiling', 'lower', 'higher', 'pollFirst', 'pollLast', 'subSet', 'headSet', 'tailSet'] : ['add', 'offer', 'poll', 'peek', 'remove', 'element', 'contains', 'clear', 'isEmpty'];
      if (names.includes(name)) return member(value, name, args);
    }
    if (isProgression(value)) {
      if (name === 'step') return value instanceof G.LongProgression ? G.step_9rx6pe$(value, asLong(a)) : value instanceof G.CharProgression ? G.step_kf5xo7$(value, a) : G.step_xsgg7u$(value, a);
      if (name === 'isEmpty') return value.isEmpty();
    }
    const eligible = typeof value === 'string' || isArray(value) || isMap(value) || type(value, C.Iterable) || isSeq(value) || isJava(value);
    if (!eligible) return fail('method', name);
    const seq = isSeq(value);
    const ns = seq ? S : C;
    const receiver = seq ? value : kotlinIterable(value);
    const table = seq ? sequenceHelpers : iterableHelpers;
    if (isArray(value) && name === 'get') return index(value, a);
    if (isArray(value) && name === 'set') return setIndex(value, a, b);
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
    if (name === 'getOrNull') return seq ? S.elementAtOrNull_wuwhe2$(value, a) : C.elementAtOrNull_ba2ldo$(receiver, a);
    if (name === 'elementAt') return seq ? S.elementAt_wuwhe2$(value, a) : C.elementAt_ba2ldo$(receiver, a);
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
      // The ABI erases lambda return types. Infer untagged numeric results in a
      // single official fold (never probe/re-evaluate a selector or sequence).
      const result = invoke(ns, seq ? 'fold_azbry2$' : 'fold_l1hrho$', receiver,
        { total: 0, kind: 'Int' }, (state: { total: any; kind: string }, item: any) => {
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
  // Explicit companion constants, represented by inert tokens, never JS classes.
  const constants: Record<string, Record<string, any>> = {
    Int: { MIN_VALUE: -2147483648, MAX_VALUE: 2147483647, SIZE_BITS: 32, SIZE_BYTES: 4 },
    Long: { MIN_VALUE: K.Long.MIN_VALUE, MAX_VALUE: K.Long.MAX_VALUE, SIZE_BITS: 64, SIZE_BYTES: 8 },
    Char: { MIN_VALUE: char('\u0000'), MAX_VALUE: char('\uffff') },
    Double: { NaN: NaN, POSITIVE_INFINITY: Infinity, NEGATIVE_INFINITY: -Infinity, MAX_VALUE: Number.MAX_VALUE, MIN_VALUE: Number.MIN_VALUE },
    Float: { NaN: NaN, POSITIVE_INFINITY: Infinity, NEGATIVE_INFINITY: -Infinity, MAX_VALUE: 3.4028234663852886e38, MIN_VALUE: 1.401298464324817e-45 },
    RegexOption: { IGNORE_CASE: T.RegexOption.IGNORE_CASE, MULTILINE: T.RegexOption.MULTILINE },
  };
  for (const [name, props] of Object.entries(constants)) { const token = Object.freeze(Object.create(null)); statics.set(token, props); staticNames.set(name, token); }
  return { call, method, get, set, index, setIndex, iterate, binary, unary, nonNull, is, str, long, char, equals, hashCode, sequence, registerClass };
}

export type KotlinRuntime = ReturnType<typeof createRuntime>;
