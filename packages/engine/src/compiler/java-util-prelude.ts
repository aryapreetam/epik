/** Clean-room Java-only collection shims; these do not replace Kotlin collections. */
export type Comparator<T> = ((left: T, right: T) => number) | {
  compare(left: T, right: T): number;
};

export interface MapEntry<K, V> {
  key: K;
  value: V;
}

function isComparator<T>(value: unknown): value is Comparator<T> {
  return typeof value === 'function' || (
    value !== null && typeof value === 'object' &&
    typeof (value as { compare?: unknown }).compare === 'function'
  );
}

function unbox(value: unknown): unknown {
  const boxed = value as { valueOf?: () => unknown };
  return typeof boxed.valueOf === 'function' ? boxed.valueOf() : value;
}

function naturalCompare<T>(left: T, right: T): number {
  if (left == null || right == null) {
    throw new TypeError('Natural ordering does not support null keys/elements');
  }

  // Use Kotlin's public Comparable hook before coercion, preserving all 64 Long bits.
  const comparable = left as T & {
    compareTo_11rb$?: (other: T) => number;
    compareTo?: (other: T) => number;
  };
  if (typeof comparable.compareTo_11rb$ === 'function') {
    return comparable.compareTo_11rb$(right);
  }
  if (typeof comparable.compareTo === 'function') {
    return comparable.compareTo(right);
  }

  const a = unbox(left);
  const b = unbox(right);
  if (typeof a === 'number' && typeof b === 'number') {
    // Java floating-point ordering: -0 precedes +0, and NaN follows all numbers.
    if (Object.is(a, b)) return 0;
    if (Number.isNaN(a)) return 1;
    if (Number.isNaN(b)) return -1;
    if (a === b) return Object.is(a, -0) ? -1 : 1;
    return a < b ? -1 : 1;
  }
  if (
    (typeof a === 'string' && typeof b === 'string') ||
    (typeof a === 'bigint' && typeof b === 'bigint') ||
    (typeof a === 'boolean' && typeof b === 'boolean')
  ) {
    return a === b ? 0 : a < b ? -1 : 1;
  }
  throw new TypeError('Values must be comparable or have an explicit comparator');
}

function comparison<T>(comparator?: Comparator<T> | null): (a: T, b: T) => number {
  if (comparator == null) return naturalCompare;
  if (typeof comparator === 'function') return comparator;
  // Do not detach the method: comparator objects may use their own state.
  return (a, b) => comparator.compare(a, b);
}

function noSuchElement(): never {
  throw new Error('NoSuchElementException');
}

/** Binary min-heap: O(log n) insertion/removal, O(1) peek, O(n) construction. */
export class PriorityQueue<T> implements Iterable<T> {
  private heap: T[] = [];
  private readonly compareValues: (a: T, b: T) => number;
  private readonly equalsValues: (a: T, b: T) => boolean;

  constructor(
    initial?: Iterable<T> | number | Comparator<T> | null,
    comparator?: Comparator<T> | null,
    equalsFn: (a: T, b: T) => boolean = Object.is,
  ) {
    this.compareValues = comparison(isComparator<T>(initial) ? initial : comparator);
    this.equalsValues = equalsFn;
    if (typeof initial === 'number') {
      if (!Number.isInteger(initial) || initial < 1) {
        throw new RangeError('Initial capacity must be a positive integer');
      }
    } else if (initial != null && !isComparator<T>(initial)) {
      this.heap = Array.from(initial);
      for (const value of this.heap) this.requireElement(value);
      if (this.heap.length > 0) this.compareValues(this.heap[0], this.heap[0]);
      for (let i = Math.floor(this.heap.length / 2) - 1; i >= 0; i--) {
        this.siftDown(i);
      }
    }
  }

  private requireElement(value: T): void {
    if (value == null) throw new TypeError('PriorityQueue does not permit null elements');
  }

  private siftUp(index: number): void {
    while (index > 0) {
      const parent = Math.floor((index - 1) / 2);
      if (this.compareValues(this.heap[parent], this.heap[index]) <= 0) break;
      [this.heap[parent], this.heap[index]] = [this.heap[index], this.heap[parent]];
      index = parent;
    }
  }

  private siftDown(index: number): void {
    while (index * 2 + 1 < this.heap.length) {
      let child = index * 2 + 1;
      if (child + 1 < this.heap.length && this.compareValues(this.heap[child + 1], this.heap[child]) < 0) {
        child++;
      }
      if (this.compareValues(this.heap[index], this.heap[child]) <= 0) break;
      [this.heap[index], this.heap[child]] = [this.heap[child], this.heap[index]];
      index = child;
    }
  }

  offer(value: T): boolean {
    this.requireElement(value);
    if (this.heap.length === 0) this.compareValues(value, value);
    const index = this.heap.length;
    this.heap.push(value);
    this.siftUp(index);
    return true;
  }

  add(value: T): boolean {
    return this.offer(value);
  }

  poll(): T | null {
    if (this.heap.length === 0) return null;
    const first = this.heap[0];
    const last = this.heap.pop()!;
    if (this.heap.length > 0) {
      this.heap[0] = last;
      this.siftDown(0);
    }
    return first;
  }

  remove(): T;
  remove(value: T): boolean;
  remove(value?: T): T | boolean {
    if (arguments.length === 0) {
      if (this.isEmpty()) return noSuchElement();
      return this.poll() as T;
    }
    if (value == null) return false;
    const index = this.heap.findIndex(item => this.equalsValues(item, value));
    if (index < 0) return false;
    const last = this.heap.pop()!;
    if (index < this.heap.length) {
      this.heap[index] = last;
      this.siftDown(index);
      if (this.heap[index] === last) this.siftUp(index);
    }
    return true;
  }

  element(): T {
    if (this.isEmpty()) return noSuchElement();
    return this.heap[0];
  }

  contains(value: T): boolean {
    if (value == null) return false;
    return this.heap.some(item => this.equalsValues(item, value));
  }

  clear(): void {
    this.heap.length = 0;
  }

  peek(): T | null {
    return this.heap.length === 0 ? null : this.heap[0];
  }

  size(): number {
    return this.heap.length;
  }

  isEmpty(): boolean {
    return this.heap.length === 0;
  }

  /** As in Java, iteration visits heap values, not necessarily sorted values. */
  [Symbol.iterator](): IterableIterator<T> {
    return this.heap[Symbol.iterator]();
  }

  iterator(): IterableIterator<T> {
    return this[Symbol.iterator]();
  }

  toString(): string {
    return `[${this.heap.map(v => String(v)).join(', ')}]`;
  }
}

interface Bound<K> {
  key: K;
  inclusive: boolean;
}

type EntryInput<K, V> = MapEntry<K, V> | readonly [K, V];

/**
 * Java sorted map backed by a shared sorted array, NOT a balanced tree.
 * Lookup/navigation and view size are O(log n); insertion/removal are O(n).
 * Range views are mutable and backed by the same storage as their parent.
 */
export class TreeMap<K, V> implements Iterable<MapEntry<K, V>> {
  private store: { entries: MapEntry<K, V>[] } = { entries: [] };
  private readonly compareValues: (a: K, b: K) => number;
  private readonly equalsValues: (a: unknown, b: unknown) => boolean;
  private lowerBound?: Bound<K>;
  private upperBound?: Bound<K>;

  constructor(
    initial?: Iterable<EntryInput<K, V>> | Comparator<K> | null,
    comparator?: Comparator<K> | null,
    equalsFn: (a: unknown, b: unknown) => boolean = Object.is,
  ) {
    this.compareValues = comparison(isComparator<K>(initial) ? initial : comparator);
    this.equalsValues = equalsFn;
    if (initial != null && !isComparator<K>(initial)) {
      for (const entry of initial) {
        if (Array.isArray(entry)) {
          this.put(entry[0], entry[1]);
        } else {
          const pair = entry as MapEntry<K, V>;
          this.put(pair.key, pair.value);
        }
      }
    }
  }

  /** First index >= key, or > key when afterEqual is true. */
  private search(key: K, afterEqual = false): number {
    let low = 0;
    let high = this.store.entries.length;
    while (low < high) {
      const middle = low + Math.floor((high - low) / 2);
      const order = this.compareValues(this.store.entries[middle].key, key);
      if (order < 0 || (afterEqual && order === 0)) low = middle + 1;
      else high = middle;
    }
    return low;
  }

  private range(): [number, number] {
    const start = this.lowerBound
      ? this.search(this.lowerBound.key, !this.lowerBound.inclusive) : 0;
    const end = this.upperBound
      ? this.search(this.upperBound.key, this.upperBound.inclusive) : this.store.entries.length;
    return [start, Math.max(start, end)];
  }

  private inRange(key: K): boolean {
    if (this.lowerBound) {
      const order = this.compareValues(key, this.lowerBound.key);
      if (order < 0 || (order === 0 && !this.lowerBound.inclusive)) return false;
    }
    if (this.upperBound) {
      const order = this.compareValues(key, this.upperBound.key);
      if (order > 0 || (order === 0 && !this.upperBound.inclusive)) return false;
    }
    return true;
  }

  private indexOf(key: K): number {
    this.compareValues(key, key);
    if (!this.inRange(key)) return -1;
    const index = this.search(key);
    return index < this.store.entries.length && this.compareValues(this.store.entries[index].key, key) === 0
      ? index : -1;
  }

  get(key: K): V | null {
    const index = this.indexOf(key);
    return index < 0 ? null : this.store.entries[index].value;
  }

  containsKey(key: K): boolean {
    return this.indexOf(key) >= 0;
  }

  containsValue(value: V): boolean {
    for (const entry of this.entries()) {
      if (this.equalsValues(entry.value, value)) return true;
    }
    return false;
  }

  getOrDefault(key: K, defaultValue: V): V {
    const index = this.indexOf(key);
    return index < 0 ? defaultValue : this.store.entries[index].value;
  }

  computeIfAbsent(key: K, mappingFunction: (k: K) => V | null): V | null {
    const existing = this.get(key);
    if (existing != null) return existing;
    const next = mappingFunction(key);
    if (next != null) this.put(key, next);
    return next == null ? null : next;
  }

  getOrPut(key: K, defaultValue: () => V): V {
    const existing = this.get(key);
    if (existing != null) return existing;
    const next = defaultValue();
    this.put(key, next);
    return next;
  }

  has(key: K): boolean {
    return this.containsKey(key);
  }

  /** Returns the previous value, or null when inserting a new key. */
  put(key: K, value: V): V | null {
    this.compareValues(key, key);
    if (!this.inRange(key)) throw new RangeError('Key outside view bounds');
    const index = this.search(key);
    const entry = this.store.entries[index];
    if (entry && this.compareValues(entry.key, key) === 0) {
      const previous = entry.value;
      entry.value = value;
      return previous;
    }
    this.store.entries.splice(index, 0, { key, value });
    return null;
  }

  /** Fluent JS-friendly alias; put retains the Java previous-value return convention. */
  set(key: K, value: V): this {
    this.put(key, value);
    return this;
  }

  remove(key: K): V | null {
    const index = this.indexOf(key);
    if (index < 0) return null;
    return this.store.entries.splice(index, 1)[0].value;
  }

  clear(): void {
    const [start, end] = this.range();
    this.store.entries.splice(start, end - start);
  }

  size(): number {
    const [start, end] = this.range();
    return end - start;
  }

  isEmpty(): boolean {
    return this.size() === 0;
  }

  private copyEntry(index: number): MapEntry<K, V> {
    const { key, value } = this.store.entries[index];
    return { key, value };
  }

  firstEntry(): MapEntry<K, V> | null {
    const [start, end] = this.range();
    return start < end ? this.copyEntry(start) : null;
  }

  lastEntry(): MapEntry<K, V> | null {
    const [start, end] = this.range();
    return start < end ? this.copyEntry(end - 1) : null;
  }

  firstKey(): K {
    const entry = this.firstEntry();
    return entry === null ? noSuchElement() : entry.key;
  }

  lastKey(): K {
    const entry = this.lastEntry();
    return entry === null ? noSuchElement() : entry.key;
  }

  private navigate(key: K, below: boolean, inclusive: boolean): MapEntry<K, V> | null {
    this.compareValues(key, key);
    const [start, end] = this.range();
    if (start === end) return null;
    const insertion = this.search(key, below ? inclusive : !inclusive);
    const index = below ? Math.min(insertion - 1, end - 1) : Math.max(insertion, start);
    return index >= start && index < end ? this.copyEntry(index) : null;
  }

  lowerEntry(key: K): MapEntry<K, V> | null {
    return this.navigate(key, true, false);
  }

  floorEntry(key: K): MapEntry<K, V> | null {
    return this.navigate(key, true, true);
  }

  ceilingEntry(key: K): MapEntry<K, V> | null {
    return this.navigate(key, false, true);
  }

  higherEntry(key: K): MapEntry<K, V> | null {
    return this.navigate(key, false, false);
  }

  lowerKey(key: K): K | null {
    const entry = this.lowerEntry(key);
    return entry === null ? null : entry.key;
  }

  floorKey(key: K): K | null {
    const entry = this.floorEntry(key);
    return entry === null ? null : entry.key;
  }

  ceilingKey(key: K): K | null {
    const entry = this.ceilingEntry(key);
    return entry === null ? null : entry.key;
  }

  higherKey(key: K): K | null {
    const entry = this.higherEntry(key);
    return entry === null ? null : entry.key;
  }

  pollFirstEntry(): MapEntry<K, V> | null {
    const entry = this.firstEntry();
    if (entry !== null) this.remove(entry.key);
    return entry;
  }

  pollLastEntry(): MapEntry<K, V> | null {
    const entry = this.lastEntry();
    if (entry !== null) this.remove(entry.key);
    return entry;
  }

  /** Nested views may touch excluded endpoints, but must not include or cross them. */
  private checkEndpoint(bound: Bound<K>): void {
    for (const [parent, lower] of [[this.lowerBound, true], [this.upperBound, false]] as const) {
      if (!parent) continue;
      const order = this.compareValues(bound.key, parent.key);
      if ((lower ? order < 0 : order > 0) || (order === 0 && bound.inclusive && !parent.inclusive)) {
        throw new RangeError('Range endpoint outside parent view');
      }
    }
  }

  private view(lower?: Bound<K>, upper?: Bound<K>): TreeMap<K, V> {
    if (lower) {
      this.compareValues(lower.key, lower.key);
      this.checkEndpoint(lower);
    }
    if (upper) {
      this.compareValues(upper.key, upper.key);
      this.checkEndpoint(upper);
    }
    const from = lower ?? this.lowerBound;
    const to = upper ?? this.upperBound;
    if (from && to && this.compareValues(from.key, to.key) > 0) {
      throw new RangeError('Lower endpoint must not follow upper endpoint');
    }
    const result = new TreeMap<K, V>(this.compareValues, undefined, this.equalsValues);
    result.store = this.store;
    result.lowerBound = from;
    result.upperBound = to;
    return result;
  }

  subMap(fromKey: K, toKey: K): TreeMap<K, V>;
  subMap(fromKey: K, fromInclusive: boolean, toKey: K, toInclusive: boolean): TreeMap<K, V>;
  subMap(fromKey: K, toOrInclusive: K | boolean, toKey?: K, toInclusive = false): TreeMap<K, V> {
    const explicitBounds = arguments.length === 4;
    return this.view(
      { key: fromKey, inclusive: explicitBounds ? toOrInclusive as boolean : true },
      { key: explicitBounds ? toKey as K : toOrInclusive as K, inclusive: explicitBounds && toInclusive },
    );
  }

  headMap(toKey: K, inclusive = false): TreeMap<K, V> {
    return this.view(undefined, { key: toKey, inclusive });
  }

  tailMap(fromKey: K, inclusive = true): TreeMap<K, V> {
    return this.view({ key: fromKey, inclusive });
  }

  /** Entries are {key, value} records, not JS Map tuples; record keys cannot corrupt storage. */
  *entries(): IterableIterator<MapEntry<K, V>> {
    const [start, end] = this.range();
    for (let i = start; i < end; i++) yield this.copyEntry(i);
  }

  *keys(): IterableIterator<K> {
    for (const entry of this.entries()) yield entry.key;
  }

  *values(): IterableIterator<V> {
    for (const entry of this.entries()) yield entry.value;
  }

  [Symbol.iterator](): IterableIterator<MapEntry<K, V>> {
    return this.entries();
  }

  iterator(): IterableIterator<MapEntry<K, V>> {
    return this.entries();
  }

  toString(): string {
    const parts: string[] = [];
    for (const entry of this.entries()) parts.push(`${String(entry.key)}=${String(entry.value)}`);
    return `{${parts.join(', ')}}`;
  }
}

/** Java sorted set using TreeMap's sorted array: O(log n) lookup, O(n) insertion/removal. */
export class TreeSet<T> implements Iterable<T> {
  private map: TreeMap<T, true>;

  constructor(
    initial?: Iterable<T> | Comparator<T> | null,
    comparator?: Comparator<T> | null,
  ) {
    this.map = new TreeMap<T, true>(isComparator<T>(initial) ? initial : comparator);
    if (initial != null && !isComparator<T>(initial)) {
      for (const value of initial) this.add(value);
    }
  }

  add(value: T): boolean {
    return this.map.put(value, true) === null;
  }

  contains(value: T): boolean {
    return this.map.containsKey(value);
  }

  has(value: T): boolean {
    return this.contains(value);
  }

  remove(value: T): boolean {
    return this.map.remove(value) !== null;
  }

  delete(value: T): boolean {
    return this.remove(value);
  }

  clear(): void {
    this.map.clear();
  }

  size(): number {
    return this.map.size();
  }

  isEmpty(): boolean {
    return this.map.isEmpty();
  }

  first(): T {
    return this.map.firstKey();
  }

  last(): T {
    return this.map.lastKey();
  }

  lower(value: T): T | null {
    return this.map.lowerKey(value);
  }

  floor(value: T): T | null {
    return this.map.floorKey(value);
  }

  ceiling(value: T): T | null {
    return this.map.ceilingKey(value);
  }

  higher(value: T): T | null {
    return this.map.higherKey(value);
  }

  pollFirst(): T | null {
    const entry = this.map.pollFirstEntry();
    return entry === null ? null : entry.key;
  }

  pollLast(): T | null {
    const entry = this.map.pollLastEntry();
    return entry === null ? null : entry.key;
  }

  private view(map: TreeMap<T, true>): TreeSet<T> {
    const result = new TreeSet<T>();
    result.map = map;
    return result;
  }

  subSet(fromElement: T, toElement: T): TreeSet<T>;
  subSet(fromElement: T, fromInclusive: boolean, toElement: T, toInclusive: boolean): TreeSet<T>;
  subSet(fromElement: T, toOrInclusive: T | boolean, toElement?: T, toInclusive = false): TreeSet<T> {
    return this.view(arguments.length === 4
      ? this.map.subMap(fromElement, toOrInclusive as boolean, toElement as T, toInclusive)
      : this.map.subMap(fromElement, toOrInclusive as T));
  }

  headSet(toElement: T, inclusive = false): TreeSet<T> {
    return this.view(this.map.headMap(toElement, inclusive));
  }

  tailSet(fromElement: T, inclusive = true): TreeSet<T> {
    return this.view(this.map.tailMap(fromElement, inclusive));
  }

  keys(): IterableIterator<T> {
    return this.map.keys();
  }

  values(): IterableIterator<T> {
    return this.keys();
  }

  /** JS-friendly entries; the set's default iterator yields elements instead. */
  *entries(): IterableIterator<[T, T]> {
    for (const value of this.values()) yield [value, value];
  }

  [Symbol.iterator](): IterableIterator<T> {
    return this.values();
  }

  iterator(): IterableIterator<T> {
    return this.values();
  }

  toString(): string {
    const parts: string[] = [];
    for (const value of this.values()) parts.push(String(value));
    return `[${parts.join(', ')}]`;
  }
}
