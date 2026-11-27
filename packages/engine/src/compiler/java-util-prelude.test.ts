/// <reference types="node" />
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { PriorityQueue, TreeMap, TreeSet } from './java-util-prelude';

interface KotlinComparable {
  compareTo_11rb$(other: KotlinComparable): number;
  toString(): string;
}

// Load only the official npm library; it is CommonJS and ships no TypeScript declarations.
const kotlin = createRequire(import.meta.url)('kotlin') as {
  Long: { fromString(value: string): KotlinComparable };
  toBoxedChar(code: number): KotlinComparable;
};

function drain<T>(queue: PriorityQueue<T>): T[] {
  const result: T[] = [];
  while (!queue.isEmpty()) result.push(queue.remove());
  return result;
}

function numberMap(): TreeMap<number, string> {
  return new TreeMap([[30, 'thirty'], [10, 'ten'], [20, 'twenty']]);
}

describe('PriorityQueue', () => {
  it('supports min-heap operations, duplicates, and empty Java conventions', () => {
    const queue = new PriorityQueue<number>();
    expect(queue.size()).toBe(0);
    expect(queue.isEmpty()).toBe(true);
    expect(queue.peek()).toBeNull();
    expect(queue.poll()).toBeNull();
    expect(() => queue.remove()).toThrow('NoSuchElementException');
    expect(queue.add(4)).toBe(true);
    expect(queue.offer(1)).toBe(true);
    queue.add(3);
    queue.add(1);
    expect(queue.size()).toBe(4);
    expect(queue.peek()).toBe(1);
    expect(queue.poll()).toBe(1);
    expect(queue.remove()).toBe(1);
    expect(drain(queue)).toEqual([3, 4]);
    expect(queue.isEmpty()).toBe(true);
    queue.add(2);
    expect(queue.remove()).toBe(2);
  });

  it('accepts capacity, iterables, and comparator functions', () => {
    const queue = new PriorityQueue<number>(1, (a, b) => b - a);
    [2, 5, 3].forEach(value => queue.offer(value));
    expect(drain(queue)).toEqual([5, 3, 2]);
    expect(drain(new PriorityQueue([5, 1, 4, 2, 3]))).toEqual([1, 2, 3, 4, 5]);
    expect(drain(new PriorityQueue(new Set([1, 3, 2]), (a, b) => b - a))).toEqual([3, 2, 1]);
    const comparatorOnly = new PriorityQueue<number>((a, b) => b - a);
    comparatorOnly.add(1);
    comparatorOnly.add(2);
    expect(comparatorOnly.peek()).toBe(2);
    for (const capacity of [0, -1, 1.5, NaN, Infinity]) {
      expect(() => new PriorityQueue(capacity)).toThrow(RangeError);
    }
  });

  it('preserves this for comparator objects and iterates values without consuming them', () => {
    const comparator = {
      direction: -1,
      compare(a: number, b: number) { return this.direction * (a - b); },
    };
    const queue = new PriorityQueue([2, 8, 3, 8], comparator);
    expect([...queue].sort((a, b) => a - b)).toEqual([2, 3, 8, 8]);
    expect([...queue.iterator()]).toEqual([...queue]);
    expect(queue.size()).toBe(4);
    expect(drain(queue)).toEqual([8, 8, 3, 2]);
    const empty = new PriorityQueue(comparator);
    empty.offer(7);
    empty.offer(9);
    expect(empty.peek()).toBe(9);
  });

  it('rejects null elements even with a custom comparator', () => {
    const queue = new PriorityQueue<number | null>(() => 0);
    expect(() => queue.add(null)).toThrow(TypeError);
    expect(queue.isEmpty()).toBe(true);
    expect(() => new PriorityQueue([1, null])).toThrow(TypeError);
    expect(() => new PriorityQueue([undefined])).toThrow(TypeError);
  });

  it('uses logarithmic comparisons per insertion and removal, and linear heapification', () => {
    const count = 2048;
    let comparisons = 0;
    const compare = (a: number, b: number) => { comparisons++; return a - b; };
    const queue = new PriorityQueue(compare);
    for (let i = count; i > 0; i--) {
      const before = comparisons;
      queue.add(i);
      expect(comparisons - before).toBeLessThanOrEqual(Math.ceil(Math.log2(queue.size())) + 1);
    }
    for (let i = 1; i <= count; i++) {
      const before = comparisons;
      const size = queue.size();
      expect(queue.poll()).toBe(i);
      expect(comparisons - before).toBeLessThanOrEqual(2 * Math.ceil(Math.log2(size)));
    }
    comparisons = 0;
    const heapified = new PriorityQueue(Array.from({ length: count }, (_, i) => count - i), compare);
    expect(comparisons).toBeLessThan(3 * count);
    expect(heapified.peek()).toBe(1);
  });

  it('maintains the heap during interleaved additions and removals', () => {
    const queue = new PriorityQueue<number>();
    const reference: number[] = [];
    let seed = 12345;
    for (let step = 0; step < 1000; step++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      if (seed % 3 || reference.length === 0) {
        const value = seed % 101;
        queue.offer(value);
        reference.push(value);
        reference.sort((a, b) => a - b);
      } else {
        expect(queue.poll()).toBe(reference.shift());
      }
      expect(queue.size()).toBe(reference.length);
      expect(queue.peek()).toBe(reference[0] ?? null);
    }
    expect(drain(queue)).toEqual(reference);
  });
});

describe('natural comparison', () => {
  it('orders official Kotlin Longs exactly, including adjacent values above 2^53', () => {
    const sorted = [
      '-9223372036854775808', '-9007199254740993', '-1', '0',
      '9007199254740992', '9007199254740993', '9223372036854775807',
    ];
    const longs = sorted.map(value => kotlin.Long.fromString(value));
    const reversed = [...longs].reverse();
    expect(drain(new PriorityQueue(reversed)).map(value => value.toString())).toEqual(sorted);
    const set = new TreeSet(reversed);
    expect([...set].map(value => value.toString())).toEqual(sorted);
    const map = new TreeMap(reversed.map(value => [value, value.toString()] as const));
    expect([...map.values()]).toEqual(sorted);
    const high = kotlin.Long.fromString('9007199254740993');
    expect(map.get(high)).toBe('9007199254740993');
    expect(map.floorKey(high)?.toString()).toBe('9007199254740993');
    expect(map.lowerKey(high)?.toString()).toBe('9007199254740992');
    expect(map.subMap(longs[4], true, longs[5], true).size()).toBe(2);
    expect(set.add(kotlin.Long.fromString('9007199254740993'))).toBe(false);
  });

  it('orders official Kotlin boxed Chars, boxed numbers, and strings', () => {
    const chars = [90, 65, 97].map(value => kotlin.toBoxedChar(value));
    expect(drain(new PriorityQueue(chars)).map(value => value.toString())).toEqual(['A', 'Z', 'a']);
    expect([...new TreeSet(chars)].map(value => value.toString())).toEqual(['A', 'Z', 'a']);
    expect(drain(new PriorityQueue([new Number(10), new Number(2)])).map(Number)).toEqual([2, 10]);
    expect([...new TreeSet(['z', 'aa', 'b'])]).toEqual(['aa', 'b', 'z']);
    expect([...new TreeSet([new String('z'), new String('a')])].map(String)).toEqual(['a', 'z']);
  });

  it('uses user compareTo methods without primitive coercion', () => {
    class Key {
      readonly order: number;
      constructor(order: number) { this.order = order; }
      compareTo(other: Key) { return this.order - other.order; }
      valueOf(): never { throw new Error('Must not coerce a Comparable'); }
    }
    const map = new TreeMap<Key, string>();
    const original = new Key(2);
    map.put(original, 'old');
    expect(map.put(new Key(2), 'new')).toBe('old');
    map.put(new Key(1), 'first');
    expect(map.size()).toBe(2);
    expect(map.lastKey()).toBe(original);
    expect(map.get(new Key(2))).toBe('new');
    expect(drain(new PriorityQueue([original, new Key(1)])).map(key => key.order)).toEqual([1, 2]);
  });

  it('gives numbers a total order and rejects incomparable natural keys', () => {
    const set = new TreeSet([NaN, 0, -0, -Infinity, Infinity, NaN]);
    expect([...set]).toEqual([-Infinity, -0, 0, Infinity, NaN]);
    expect(() => new TreeSet([{}])).toThrow(TypeError);
    expect(() => new TreeMap<null, number>().put(null, 1)).toThrow(TypeError);
  });
});

describe('TreeMap', () => {
  it('supports put/get/set/remove, comparator equality, and sorted record entries', () => {
    const map = numberMap();
    expect(map.size()).toBe(3);
    expect(map.isEmpty()).toBe(false);
    expect(map.get(20)).toBe('twenty');
    expect(map.get(25)).toBeNull();
    expect(map.containsKey(20)).toBe(true);
    expect(map.has(25)).toBe(false);
    expect(map.put(20, 'updated')).toBe('twenty');
    expect(map.set(40, 'forty')).toBe(map);
    expect([...map.keys()]).toEqual([10, 20, 30, 40]);
    expect([...map.values()]).toEqual(['ten', 'updated', 'thirty', 'forty']);
    expect([...map.entries()]).toEqual([
      { key: 10, value: 'ten' }, { key: 20, value: 'updated' },
      { key: 30, value: 'thirty' }, { key: 40, value: 'forty' },
    ]);
    expect([...map]).toEqual([...map.entries()]);
    expect([...map.iterator()]).toEqual([...map]);
    expect([...new TreeMap(map)]).toEqual([...map]);
    expect(map.remove(20)).toBe('updated');
    expect(map.remove(20)).toBeNull();
    expect(map.size()).toBe(3);
  });

  it('distinguishes absent keys from present null values', () => {
    const map = new TreeMap<number, string | null>();
    expect(map.put(1, null)).toBeNull();
    expect(map.containsKey(1)).toBe(true);
    expect(map.get(1)).toBeNull();
    expect(map.put(1, 'value')).toBeNull();
    expect(map.size()).toBe(1);
    expect(map.remove(1)).toBe('value');
    expect(map.isEmpty()).toBe(true);
  });

  it.each([
    [5, null, null, 10, 10],
    [10, null, 10, 10, 20],
    [15, 10, 10, 20, 20],
    [20, 10, 20, 20, 30],
    [30, 20, 30, 30, null],
    [35, 30, 30, null, null],
  ])('navigates lower/floor/ceiling/higher at %s', (key, lower, floor, ceiling, higher) => {
    const map = numberMap();
    expect(map.lowerKey(key!)).toBe(lower);
    expect(map.floorKey(key!)).toBe(floor);
    expect(map.ceilingKey(key!)).toBe(ceiling);
    expect(map.higherKey(key!)).toBe(higher);
    expect(map.floorEntry(key!)).toEqual(floor === null ? null : { key: floor, value: map.get(floor) });
    expect(map.ceilingEntry(key!)).toEqual(ceiling === null ? null : { key: ceiling, value: map.get(ceiling) });
  });

  it('supports first/last keys and entry polling with Java empty behavior', () => {
    const map = numberMap();
    expect(map.firstKey()).toBe(10);
    expect(map.lastKey()).toBe(30);
    expect(map.pollFirstEntry()).toEqual({ key: 10, value: 'ten' });
    expect(map.pollLastEntry()).toEqual({ key: 30, value: 'thirty' });
    map.clear();
    expect(map.pollFirstEntry()).toBeNull();
    expect(map.pollLastEntry()).toBeNull();
    expect(map.firstEntry()).toBeNull();
    expect(map.lastEntry()).toBeNull();
    expect(map.floorKey(20)).toBeNull();
    expect(map.ceilingKey(20)).toBeNull();
    expect(() => map.firstKey()).toThrow('NoSuchElementException');
    expect(() => map.lastKey()).toThrow('NoSuchElementException');
  });

  it('uses comparator order for navigation and range endpoints', () => {
    const comparator = { direction: -1, compare(a: number, b: number) { return this.direction * (a - b); } };
    const map = new TreeMap<number, string>(comparator);
    for (const entry of numberMap()) map.put(entry.key, entry.value);
    expect([...map.keys()]).toEqual([30, 20, 10]);
    expect(map.firstKey()).toBe(30);
    expect(map.lastKey()).toBe(10);
    expect(map.lowerKey(20)).toBe(30);
    expect(map.floorKey(25)).toBe(30);
    expect(map.ceilingKey(25)).toBe(20);
    expect(map.higherKey(20)).toBe(10);
    expect([...map.subMap(30, 10).keys()]).toEqual([30, 20]);
    expect([...map.headMap(20).keys()]).toEqual([30]);
    expect([...map.tailMap(20).keys()]).toEqual([20, 10]);
    expect(() => map.subMap(10, 30)).toThrow(RangeError);
  });

  it('allows null keys when explicitly supported by a comparator', () => {
    const map = new TreeMap<number | null, string>((a, b) => (a ?? -Infinity) - (b ?? -Infinity) || 0);
    map.put(null, 'null');
    map.put(1, 'one');
    expect(map.firstKey()).toBeNull();
    expect(map.firstEntry()).toEqual({ key: null, value: 'null' });
    expect(map.get(null)).toBe('null');
    expect([...map.headMap(1)]).toEqual([{ key: null, value: 'null' }]);
  });
});

describe('backed map ranges', () => {
  it('implements default and explicit inclusive/exclusive endpoint overloads', () => {
    const map = numberMap();
    expect([...map.subMap(10, 30).keys()]).toEqual([10, 20]);
    expect([...map.subMap(10, false, 30, true).keys()]).toEqual([20, 30]);
    expect([...map.subMap(10, true, 30, true).keys()]).toEqual([10, 20, 30]);
    expect([...map.subMap(10, false, 30, false).keys()]).toEqual([20]);
    expect([...map.headMap(20).keys()]).toEqual([10]);
    expect([...map.headMap(20, true).keys()]).toEqual([10, 20]);
    expect([...map.tailMap(20).keys()]).toEqual([20, 30]);
    expect([...map.tailMap(20, false).keys()]).toEqual([30]);
    expect(map.subMap(20, 20).isEmpty()).toBe(true);
    expect([...map.subMap(20, true, 20, true).keys()]).toEqual([20]);
    const empty = map.subMap(20, false, 20, false);
    expect(empty.size()).toBe(0);
    expect([...empty]).toEqual([]);
    expect(empty.floorKey(100)).toBeNull();
    expect(empty.ceilingKey(0)).toBeNull();
    expect(() => empty.firstKey()).toThrow();
    expect(() => map.subMap(30, 10)).toThrow(RangeError);
  });

  it('is mutable in both directions, including nested and sibling views', () => {
    const map = numberMap();
    const view = map.subMap(10, false, 30, true);
    const sibling = map.tailMap(20);
    const nested = view.headMap(30);
    expect(view.put(25, 'twenty-five')).toBeNull();
    expect(map.get(25)).toBe('twenty-five');
    expect(sibling.get(25)).toBe('twenty-five');
    expect(nested.get(25)).toBe('twenty-five');
    map.put(22, 'twenty-two');
    map.put(20, 'changed');
    expect([...view.values()]).toEqual(['changed', 'twenty-two', 'twenty-five', 'thirty']);
    expect(view.size()).toBe(4);
    expect(nested.remove(22)).toBe('twenty-two');
    expect(map.containsKey(22)).toBe(false);
    expect(view.remove(10)).toBeNull();
    expect(view.get(10)).toBeNull();
    expect(view.containsKey(10)).toBe(false);
    expect(map.containsKey(10)).toBe(true);
    expect(() => view.put(10, 'outside')).toThrow(RangeError);
    expect(() => nested.set(30, 'outside')).toThrow(RangeError);
    expect(map.get(10)).toBe('ten');
    expect(map.get(30)).toBe('thirty');
    nested.clear();
    expect([...map.keys()]).toEqual([10, 30]);
    expect([...view.keys()]).toEqual([30]);
    map.put(21, 'new');
    expect([...nested.keys()]).toEqual([21]);
  });

  it('retains empty view bounds across later parent mutations', () => {
    const map = new TreeMap<number, string>();
    const view = map.subMap(10, false, 20, true);
    expect(view.isEmpty()).toBe(true);
    map.set(10, 'excluded').set(15, 'inside').set(20, 'included').set(25, 'outside');
    expect([...view.keys()]).toEqual([15, 20]);
    expect(view.pollFirstEntry()).toEqual({ key: 15, value: 'inside' });
    expect(view.pollLastEntry()).toEqual({ key: 20, value: 'included' });
    expect([...map.keys()]).toEqual([10, 25]);
    view.put(12, 'through view');
    expect(map.get(12)).toBe('through view');
  });

  it('clamps all navigation to the view, even for out-of-range queries', () => {
    const map = new TreeMap([10, 15, 20, 25, 30].map(key => [key, key] as const));
    const view = map.subMap(10, false, 30, false);
    expect(view.firstKey()).toBe(15);
    expect(view.lastKey()).toBe(25);
    expect(view.lowerKey(15)).toBeNull();
    expect(view.floorKey(10)).toBeNull();
    expect(view.ceilingKey(10)).toBe(15);
    expect(view.higherKey(10)).toBe(15);
    expect(view.floorKey(30)).toBe(25);
    expect(view.lowerKey(100)).toBe(25);
    expect(view.ceilingKey(30)).toBeNull();
    expect(view.higherKey(25)).toBeNull();
    expect(view.floorKey(20)).toBe(20);
    expect(view.ceilingKey(20)).toBe(20);
  });

  it('rejects widened nested ranges but permits excluded endpoint empty views', () => {
    const view = numberMap().subMap(10, false, 30, false);
    expect(() => view.subMap(10, 30)).toThrow(RangeError);
    expect(() => view.subMap(5, false, 25, false)).toThrow(RangeError);
    expect(() => view.headMap(31)).toThrow(RangeError);
    expect(() => view.headMap(30, true)).toThrow(RangeError);
    expect(() => view.tailMap(10, true)).toThrow(RangeError);
    expect(view.headMap(10, false).isEmpty()).toBe(true);
    expect(view.tailMap(30, false).isEmpty()).toBe(true);
    expect([...view.subMap(10, false, 30, false).keys()]).toEqual([20]);
  });

  it('disambiguates boolean keys by overload arity', () => {
    const map = new TreeMap<boolean, number>((a, b) => Number(a) - Number(b));
    map.set(false, 0).set(true, 1);
    expect([...map.subMap(false, true).keys()]).toEqual([false]);
    expect([...map.subMap(false, false, true, true).keys()]).toEqual([true]);
  });

  it('matches a sorted reference through repeated mutations and range navigation', () => {
    const map = new TreeMap<number, number>();
    const reference = new Map<number, number>();
    const view = map.subMap(7, false, 23, true);
    let seed = 42;
    for (let step = 0; step < 200; step++) {
      seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
      const key = seed % 31;
      if (step % 4 === 0) {
        expect(map.remove(key)).toBe(reference.get(key) ?? null);
        reference.delete(key);
      } else {
        expect(map.put(key, step)).toBe(reference.get(key) ?? null);
        reference.set(key, step);
      }
      const keys = [...reference.keys()].filter(value => value > 7 && value <= 23).sort((a, b) => a - b);
      expect([...view.keys()]).toEqual(keys);
      expect(view.size()).toBe(keys.length);
      for (const query of [0, 7, 8, 15, 23, 24, 31]) {
        expect(view.lowerKey(query)).toBe(keys.filter(value => value < query).at(-1) ?? null);
        expect(view.floorKey(query)).toBe(keys.filter(value => value <= query).at(-1) ?? null);
        expect(view.ceilingKey(query)).toBe(keys.find(value => value >= query) ?? null);
        expect(view.higherKey(query)).toBe(keys.find(value => value > query) ?? null);
      }
    }
  });
});

describe('TreeSet', () => {
  it('deduplicates, iterates sorted elements, and supports membership/removal', () => {
    const set = new TreeSet([3, 1, 2, 1]);
    expect(set.size()).toBe(3);
    expect(set.add(2)).toBe(false);
    expect(set.add(4)).toBe(true);
    expect(set.contains(2)).toBe(true);
    expect(set.has(9)).toBe(false);
    expect([...set]).toEqual([1, 2, 3, 4]);
    expect([...set.keys()]).toEqual([...set.values()]);
    expect([...set.iterator()]).toEqual([...set]);
    expect([...set.entries()]).toEqual([[1, 1], [2, 2], [3, 3], [4, 4]]);
    expect(set.remove(2)).toBe(true);
    expect(set.delete(2)).toBe(false);
    expect(set.size()).toBe(3);
  });

  it('supports navigable elements and Java empty conventions', () => {
    const set = new TreeSet([10, 20, 30]);
    expect(set.first()).toBe(10);
    expect(set.last()).toBe(30);
    expect(set.lower(20)).toBe(10);
    expect(set.floor(20)).toBe(20);
    expect(set.ceiling(20)).toBe(20);
    expect(set.higher(20)).toBe(30);
    expect(set.floor(5)).toBeNull();
    expect(set.ceiling(35)).toBeNull();
    expect(set.pollFirst()).toBe(10);
    expect(set.pollLast()).toBe(30);
    expect([...set]).toEqual([20]);
    set.clear();
    expect(set.isEmpty()).toBe(true);
    expect(set.pollFirst()).toBeNull();
    expect(set.pollLast()).toBeNull();
    expect(() => set.first()).toThrow('NoSuchElementException');
    expect(() => set.last()).toThrow('NoSuchElementException');
  });

  it('backs subset/headset/tailset mutations and polls with the parent set', () => {
    const set = new TreeSet([10, 20, 30, 40]);
    const view = set.subSet(10, false, 40, false);
    const nested = view.tailSet(20, false);
    expect([...set.subSet(10, 30)]).toEqual([10, 20]);
    expect([...set.headSet(20)]).toEqual([10]);
    expect([...set.headSet(20, true)]).toEqual([10, 20]);
    expect([...set.tailSet(30)]).toEqual([30, 40]);
    expect(view.add(25)).toBe(true);
    expect(set.contains(25)).toBe(true);
    set.add(35);
    expect([...nested]).toEqual([25, 30, 35]);
    expect(nested.pollFirst()).toBe(25);
    expect(view.pollLast()).toBe(35);
    expect(set.contains(25)).toBe(false);
    expect(set.contains(35)).toBe(false);
    expect(view.remove(10)).toBe(false);
    expect(() => view.add(10)).toThrow(RangeError);
    expect(() => view.tailSet(10)).toThrow(RangeError);
    expect(view.floor(100)).toBe(30);
    expect(view.ceiling(0)).toBe(20);
    expect(view.higher(30)).toBeNull();
    view.clear();
    expect([...set]).toEqual([10, 40]);
    set.add(22);
    expect([...view]).toEqual([22]);
  });

  it('retains comparator ordering and equality in backed subsets', () => {
    const compare = (a: string, b: string) => a.toLowerCase().localeCompare(b.toLowerCase());
    const set = new TreeSet(['C', 'b', 'A', 'a'], { compare });
    expect([...set]).toEqual(['A', 'b', 'C']);
    expect(set.add('B')).toBe(false);
    const view = set.subSet('a', false, 'c', true);
    expect([...view]).toEqual(['b', 'C']);
    expect(view.remove('B')).toBe(true);
    expect(set.contains('b')).toBe(false);
    const reverse = new TreeSet<number>((a, b) => b - a);
    [1, 2, 3].forEach(value => reverse.add(value));
    expect([...reverse.subSet(3, 1)]).toEqual([3, 2]);
    expect(reverse.floor(2.5)).toBe(3);
    expect(reverse.ceiling(2.5)).toBe(2);
  });
});
