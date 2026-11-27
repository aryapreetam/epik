export interface SchemaEntry {
  name: string;
  params: string;
  returnType: string;
  kind: 'm' | 'ext' | 'p' | 'f' | 'c' | 'k';
  doc: string;
}

export const STDLIB_SCHEMA: {
  types: Record<string, SchemaEntry[]>;
  topLevel: SchemaEntry[];
  keywords: string[];
  typesList: string[];
} = {
  types: {
    List: [
      // ── Transformations ──
      { name: "map", params: "(transform: (T) -> R)", returnType: "List<R>", kind: "ext", doc: "Returns a list containing the results of applying the given transform function to each element in the original collection." },
      { name: "mapIndexed", params: "(transform: (index: Int, T) -> R)", returnType: "List<R>", kind: "ext", doc: "Returns a list containing the results of applying the given transform to each element and its index." },
      { name: "mapNotNull", params: "(transform: (T) -> R?)", returnType: "List<R>", kind: "ext", doc: "Returns a list containing only the non-null results of applying the transform function." },
      { name: "mapIndexedNotNull", params: "(transform: (index: Int, T) -> R)", returnType: "List<R>", kind: "ext", doc: "Returns a list containing only the non-null results of transform with index." },
      { name: "flatMap", params: "(transform: (T) -> Iterable<R>)", returnType: "List<R>", kind: "ext", doc: "Returns a single list of all elements yielded from results of transform function called on each element." },
      { name: "flatMapIndexed", params: "(transform: (index: Int, T) -> Iterable<R>)", returnType: "List<R>", kind: "ext", doc: "Returns a single list of all elements yielded from transform with index." },
      { name: "flatten", params: "()", returnType: "List<T>", kind: "ext", doc: "Returns a single list of all elements from all collections in this collection of collections." },
      { name: "unzip", params: "()", returnType: "Pair<List<T>, List<R>>", kind: "ext", doc: "Splits this collection of Pairs into a Pair of two lists." },

      // ── Filtering ──
      { name: "filter", params: "(predicate: (T) -> Boolean)", returnType: "List<T>", kind: "ext", doc: "Returns a list containing only elements matching the given predicate." },
      { name: "filterNot", params: "(predicate: (T) -> Boolean)", returnType: "List<T>", kind: "ext", doc: "Returns a list containing all elements not matching the given predicate." },
      { name: "filterNotNull", params: "()", returnType: "List<T>", kind: "ext", doc: "Returns a list containing all elements that are not null." },
      { name: "filterIndexed", params: "(predicate: (index: Int, T) -> Boolean)", returnType: "List<T>", kind: "ext", doc: "Returns a list containing only elements matching the given predicate with index." },
      { name: "filterIsInstance", params: "()", returnType: "List<R>", kind: "ext", doc: "Returns a list containing all elements that are instances of specified type parameter R." },

      // ── Aggregations & Math ──
      { name: "sum", params: "()", returnType: "Int", kind: "ext", doc: "Returns the sum of all elements in the collection." },
      { name: "sumOf", params: "(selector: (T) -> Int)", returnType: "Int", kind: "ext", doc: "Returns the sum of all values produced by selector function applied to each element in the collection." },
      { name: "average", params: "()", returnType: "Double", kind: "ext", doc: "Returns an average of elements in the collection." },
      { name: "minOrNull", params: "()", returnType: "T?", kind: "ext", doc: "Returns the smallest element or null if there are no elements." },
      { name: "maxOrNull", params: "()", returnType: "T?", kind: "ext", doc: "Returns the largest element or null if there are no elements." },
      { name: "minByOrNull", params: "(selector: (T) -> R)", returnType: "T?", kind: "ext", doc: "Returns the first element yielding the smallest value of the given function or null if there are no elements." },
      { name: "maxByOrNull", params: "(selector: (T) -> R)", returnType: "T?", kind: "ext", doc: "Returns the first element yielding the largest value of the given function or null if there are no elements." },
      { name: "minOf", params: "(selector: (T) -> R)", returnType: "R", kind: "ext", doc: "Returns the smallest value among all values produced by selector function." },
      { name: "maxOf", params: "(selector: (T) -> R)", returnType: "R", kind: "ext", doc: "Returns the greatest value among all values produced by selector function." },
      { name: "minOfOrNull", params: "(selector: (T) -> R)", returnType: "R?", kind: "ext", doc: "Returns the smallest value among all values produced by selector, or null if collection is empty." },
      { name: "maxOfOrNull", params: "(selector: (T) -> R)", returnType: "R?", kind: "ext", doc: "Returns the greatest value among all values produced by selector, or null if collection is empty." },

      // ── Reductions & Folds ──
      { name: "fold", params: "(initial: R, operation: (acc: R, T) -> R)", returnType: "R", kind: "ext", doc: "Accumulates value starting with initial value and applying operation from left to right to current accumulator value and each element." },
      { name: "foldIndexed", params: "(initial: R, operation: (index: Int, acc: R, T) -> R)", returnType: "R", kind: "ext", doc: "Accumulates value starting with initial value and applying operation with index." },
      { name: "foldRight", params: "(initial: R, operation: (T, acc: R) -> R)", returnType: "R", kind: "ext", doc: "Accumulates value starting with initial value and applying operation from right to left." },
      { name: "reduce", params: "(operation: (acc: T, T) -> T)", returnType: "T", kind: "ext", doc: "Accumulates value starting with the first element and applying operation from left to right." },
      { name: "reduceOrNull", params: "(operation: (acc: T, T) -> T)", returnType: "T?", kind: "ext", doc: "Accumulates value starting with first element or null if collection is empty." },
      { name: "reduceIndexed", params: "(operation: (index: Int, acc: T, T) -> T)", returnType: "T", kind: "ext", doc: "Accumulates value with index starting with first element." },
      { name: "scan", params: "(initial: R, operation: (acc: R, T) -> R)", returnType: "List<R>", kind: "ext", doc: "Returns a list containing successive accumulation values generated by applying operation from left to right." },
      { name: "scanIndexed", params: "(initial: R, operation: (index: Int, acc: R, T) -> R)", returnType: "List<R>", kind: "ext", doc: "Returns a list containing successive accumulation values generated by applying operation with index." },
      { name: "runningFold", params: "(initial: R, operation: (acc: R, T) -> R)", returnType: "List<R>", kind: "ext", doc: "Returns a list containing successive accumulation values generated by applying operation." },
      { name: "runningReduce", params: "(operation: (acc: T, T) -> T)", returnType: "List<T>", kind: "ext", doc: "Returns a list containing successive accumulation values starting with the first element." },

      // ── Sorting & Reversing ──
      { name: "sorted", params: "()", returnType: "List<T>", kind: "ext", doc: "Returns a list of all elements sorted according to their natural sort order." },
      { name: "sortedDescending", params: "()", returnType: "List<T>", kind: "ext", doc: "Returns a list of all elements sorted descending according to their natural sort order." },
      { name: "sortedBy", params: "(selector: (T) -> R)", returnType: "List<T>", kind: "ext", doc: "Returns a list of all elements sorted according to natural sort order of the value returned by selector." },
      { name: "sortedByDescending", params: "(selector: (T) -> R)", returnType: "List<T>", kind: "ext", doc: "Returns a list of all elements sorted descending according to natural sort order of value returned by selector." },
      { name: "sortedWith", params: "(comparator: Comparator<in T>)", returnType: "List<T>", kind: "ext", doc: "Returns a list of all elements sorted according to the specified comparator." },
      { name: "reversed", params: "()", returnType: "List<T>", kind: "ext", doc: "Returns a list with elements in reversed order." },
      { name: "shuffled", params: "()", returnType: "List<T>", kind: "ext", doc: "Returns a new list with the elements of this collection randomly shuffled." },

      // ── Grouping & Associating ──
      { name: "groupBy", params: "(keySelector: (T) -> K)", returnType: "Map<K, List<T>>", kind: "ext", doc: "Groups elements of the original collection by the key returned by the given keySelector." },
      { name: "associateBy", params: "(keySelector: (T) -> K)", returnType: "Map<K, T>", kind: "ext", doc: "Returns a Map containing keySelector results as keys and elements as values." },
      { name: "associateWith", params: "(valueSelector: (T) -> V)", returnType: "Map<T, V>", kind: "ext", doc: "Returns a Map where keys are elements from the given collection and values are produced by valueSelector." },
      { name: "associate", params: "(transform: (T) -> Pair<K, V>)", returnType: "Map<K, V>", kind: "ext", doc: "Returns a Map containing key-value pairs provided by transform function." },
      { name: "partition", params: "(predicate: (T) -> Boolean)", returnType: "Pair<List<T>, List<T>>", kind: "ext", doc: "Splits the original collection into pair of lists, where first list contains elements for which predicate yielded true." },

      // ── Subsets, Slicing & Windowing ──
      { name: "subList", params: "(fromIndex: Int, toIndex: Int)", returnType: "List<T>", kind: "m", doc: "Returns a view of the portion of this list between the specified fromIndex (inclusive) and toIndex (exclusive)." },
      { name: "slice", params: "(indices: Iterable<Int>)", returnType: "List<T>", kind: "ext", doc: "Returns a list containing elements at specified indices." },
      { name: "take", params: "(n: Int)", returnType: "List<T>", kind: "ext", doc: "Returns a list containing first n elements." },
      { name: "takeLast", params: "(n: Int)", returnType: "List<T>", kind: "ext", doc: "Returns a list containing last n elements." },
      { name: "takeWhile", params: "(predicate: (T) -> Boolean)", returnType: "List<T>", kind: "ext", doc: "Returns a list containing first elements satisfying the given predicate." },
      { name: "takeLastWhile", params: "(predicate: (T) -> Boolean)", returnType: "List<T>", kind: "ext", doc: "Returns a list containing last elements satisfying the given predicate." },
      { name: "drop", params: "(n: Int)", returnType: "List<T>", kind: "ext", doc: "Returns a list containing all elements except first n elements." },
      { name: "dropLast", params: "(n: Int)", returnType: "List<T>", kind: "ext", doc: "Returns a list containing all elements except last n elements." },
      { name: "dropWhile", params: "(predicate: (T) -> Boolean)", returnType: "List<T>", kind: "ext", doc: "Returns a list containing all elements except first elements satisfying predicate." },
      { name: "dropLastWhile", params: "(predicate: (T) -> Boolean)", returnType: "List<T>", kind: "ext", doc: "Returns a list containing all elements except last elements satisfying predicate." },
      { name: "chunked", params: "(size: Int)", returnType: "List<List<T>>", kind: "ext", doc: "Splits this collection into several lists each not exceeding the given size." },
      { name: "windowed", params: "(size: Int, step: Int = 1, partialWindows: Boolean = false)", returnType: "List<List<T>>", kind: "ext", doc: "Returns a list of snapshots of the window of the given size sliding along this collection with the given step." },
      { name: "zip", params: "(other: Iterable<R>)", returnType: "List<Pair<T, R>>", kind: "ext", doc: "Returns a list of pairs built from elements of both collections with same indexes." },
      { name: "zipWithNext", params: "()", returnType: "List<Pair<T, T>>", kind: "ext", doc: "Returns a list of pairs of each two adjacent elements in this collection." },

      // ── Finding & Querying ──
      { name: "find", params: "(predicate: (T) -> Boolean)", returnType: "T?", kind: "ext", doc: "Returns the first element matching the given predicate, or null if no such element was found." },
      { name: "findLast", params: "(predicate: (T) -> Boolean)", returnType: "T?", kind: "ext", doc: "Returns the last element matching the given predicate, or null if no such element was found." },
      { name: "first", params: "()", returnType: "T", kind: "ext", doc: "Returns the first element." },
      { name: "firstOrNull", params: "(predicate?: (T) -> Boolean)", returnType: "T?", kind: "ext", doc: "Returns first element matching predicate, or null if element was not found." },
      { name: "last", params: "()", returnType: "T", kind: "ext", doc: "Returns the last element." },
      { name: "lastOrNull", params: "(predicate?: (T) -> Boolean)", returnType: "T?", kind: "ext", doc: "Returns last element matching predicate, or null if element was not found." },
      { name: "single", params: "()", returnType: "T", kind: "ext", doc: "Returns the single element, or throws an exception if the list is empty or has more than one element." },
      { name: "singleOrNull", params: "(predicate?: (T) -> Boolean)", returnType: "T?", kind: "ext", doc: "Returns single element, or null if the list is empty or has more than one element." },
      { name: "elementAt", params: "(index: Int)", returnType: "T", kind: "ext", doc: "Returns an element at the given index or throws an IndexOutOfBoundsException." },
      { name: "elementAtOrNull", params: "(index: Int)", returnType: "T?", kind: "ext", doc: "Returns an element at the given index or null if the index is out of bounds." },
      { name: "elementAtOrElse", params: "(index: Int, defaultValue: (Int) -> T)", returnType: "T", kind: "ext", doc: "Returns an element at the given index or the result of calling the defaultValue function." },
      { name: "random", params: "()", returnType: "T", kind: "ext", doc: "Returns a random element from this collection." },
      { name: "randomOrNull", params: "()", returnType: "T?", kind: "ext", doc: "Returns a random element, or null if collection is empty." },
      { name: "binarySearch", params: "(element: T)", returnType: "Int", kind: "ext", doc: "Searches this list or its range for the provided element using the binary search algorithm." },

      // ── Testing & Counting ──
      { name: "any", params: "(predicate?: (T) -> Boolean)", returnType: "Boolean", kind: "ext", doc: "Returns true if at least one element matches the given predicate (or if collection is not empty when predicate is omitted)." },
      { name: "all", params: "(predicate: (T) -> Boolean)", returnType: "Boolean", kind: "ext", doc: "Returns true if all elements match the given predicate." },
      { name: "none", params: "(predicate?: (T) -> Boolean)", returnType: "Boolean", kind: "ext", doc: "Returns true if no elements match the given predicate." },
      { name: "count", params: "()", returnType: "Int", kind: "ext", doc: "Returns the number of elements in this collection." },
      { name: "count", params: "(predicate: (T) -> Boolean)", returnType: "Int", kind: "ext", doc: "Returns the number of elements matching the given predicate." },
      { name: "contains", params: "(element: T)", returnType: "Boolean", kind: "m", doc: "Checks if the specified element is contained in this collection." },
      { name: "containsAll", params: "(elements: Collection<T>)", returnType: "Boolean", kind: "m", doc: "Checks if all elements in the specified collection are contained in this collection." },
      { name: "isEmpty", params: "()", returnType: "Boolean", kind: "m", doc: "Returns true if the collection is empty." },
      { name: "isNotEmpty", params: "()", returnType: "Boolean", kind: "ext", doc: "Returns true if the collection is not empty." },

      // ── Deduplication & Sets ──
      { name: "distinct", params: "()", returnType: "List<T>", kind: "ext", doc: "Returns a list containing only distinct elements from the given collection." },
      { name: "distinctBy", params: "(selector: (T) -> K)", returnType: "List<T>", kind: "ext", doc: "Returns a list containing only elements with distinct keys returned by selector." },
      { name: "intersect", params: "(other: Iterable<T>)", returnType: "Set<T>", kind: "ext", doc: "Returns a set containing all elements that are contained by both this collection and other." },
      { name: "union", params: "(other: Iterable<T>)", returnType: "Set<T>", kind: "ext", doc: "Returns a set containing all distinct elements from both collections." },
      { name: "subtract", params: "(other: Iterable<T>)", returnType: "Set<T>", kind: "ext", doc: "Returns a set containing all elements that are in this collection but not in other." },

      // ── Formatting & Printing ──
      { name: "joinToString", params: "(separator: String = \", \", prefix: String = \"\", postfix: String = \"\")", returnType: "String", kind: "ext", doc: "Creates a string from all elements separated using separator and using prefixes/postfixes." },
      { name: "joinTo", params: "(buffer: Appendable, separator: String = \", \")", returnType: "Appendable", kind: "ext", doc: "Appends the string from all the elements separated using separator to the given buffer." },

      // ── Iteration ──
      { name: "forEach", params: "(action: (T) -> Unit)", returnType: "Unit", kind: "ext", doc: "Performs the given action on each element." },
      { name: "forEachIndexed", params: "(action: (index: Int, T) -> Unit)", returnType: "Unit", kind: "ext", doc: "Performs the given action on each element, providing sequential index with the element." },
      { name: "onEach", params: "(action: (T) -> Unit)", returnType: "List<T>", kind: "ext", doc: "Performs the given action on each element and returns the collection itself afterwards." },
      { name: "onEachIndexed", params: "(action: (index: Int, T) -> Unit)", returnType: "List<T>", kind: "ext", doc: "Performs the given action on each element with index and returns collection itself." },

      // ── Conversions & Operators ──
      { name: "size", params: "", returnType: "Int", kind: "p", doc: "Returns the size of the collection." },
      { name: "indices", params: "", returnType: "IntRange", kind: "p", doc: "Returns the range of valid indices for the collection." },
      { name: "lastIndex", params: "", returnType: "Int", kind: "p", doc: "Returns the index of the last item in the list or -1 if the list is empty." },
      { name: "get", params: "(index: Int)", returnType: "T", kind: "m", doc: "Returns the element at the specified index in the list." },
      { name: "getOrNull", params: "(index: Int)", returnType: "T?", kind: "ext", doc: "Returns an element at the given index or null if index is out of bounds." },
      { name: "getOrElse", params: "(index: Int, defaultValue: (Int) -> T)", returnType: "T", kind: "ext", doc: "Returns an element at the given index or defaultValue if index is out of bounds." },
      { name: "indexOf", params: "(element: T)", returnType: "Int", kind: "m", doc: "Returns the index of the first occurrence of the specified element in the list, or -1." },
      { name: "indexOfFirst", params: "(predicate: (T) -> Boolean)", returnType: "Int", kind: "ext", doc: "Returns index of the first element matching the given predicate, or -1." },
      { name: "indexOfLast", params: "(predicate: (T) -> Boolean)", returnType: "Int", kind: "ext", doc: "Returns index of the last element matching the given predicate, or -1." },
      { name: "lastIndexOf", params: "(element: T)", returnType: "Int", kind: "m", doc: "Returns the index of the last occurrence of the specified element in the list, or -1." },
      { name: "plus", params: "(elements: Iterable<T>)", returnType: "List<T>", kind: "ext", doc: "Returns a list containing all elements of the original collection and then all elements of the given elements." },
      { name: "minus", params: "(elements: Iterable<T>)", returnType: "List<T>", kind: "ext", doc: "Returns a list containing all elements of the original collection without elements of the given elements." },
      { name: "toMutableList", params: "()", returnType: "MutableList<T>", kind: "ext", doc: "Returns a new MutableList filled with all elements of this collection." },
      { name: "toList", params: "()", returnType: "List<T>", kind: "ext", doc: "Returns a List that contains all elements of the original collection." },
      { name: "toSet", params: "()", returnType: "Set<T>", kind: "ext", doc: "Returns a Set of all elements." },
      { name: "toTypedArray", params: "()", returnType: "Array<T>", kind: "ext", doc: "Returns a typed Array containing all elements of this collection." },
      { name: "toIntArray", params: "()", returnType: "IntArray", kind: "ext", doc: "Returns an IntArray containing all elements of this collection." },
      { name: "toDoubleArray", params: "()", returnType: "DoubleArray", kind: "ext", doc: "Returns a DoubleArray containing all elements of this collection." },
      { name: "asSequence", params: "()", returnType: "Sequence<T>", kind: "ext", doc: "Creates a Sequence instance that wraps the original collection." },

      // ── Mutable Operations ──
      { name: "add", params: "(element: T)", returnType: "Boolean", kind: "m", doc: "Adds the specified element to the end of this list." },
      { name: "addAll", params: "(elements: Collection<T>)", returnType: "Boolean", kind: "m", doc: "Appends all elements of the specified collection to the end of this list." },
      { name: "remove", params: "(element: T)", returnType: "Boolean", kind: "m", doc: "Removes a single instance of the specified element from this collection, if it is present." },
      { name: "removeAt", params: "(index: Int)", returnType: "T", kind: "m", doc: "Removes an element at the specified index from the list and returns it." },
      { name: "removeAll", params: "(elements: Collection<T>)", returnType: "Boolean", kind: "m", doc: "Removes all elements of the specified collection from this collection." },
      { name: "retainAll", params: "(elements: Collection<T>)", returnType: "Boolean", kind: "m", doc: "Retains only elements of this collection that are contained in the specified collection." },
      { name: "clear", params: "()", returnType: "Unit", kind: "m", doc: "Removes all elements from this collection." },
      { name: "set", params: "(index: Int, element: T)", returnType: "T", kind: "m", doc: "Replaces the element at the specified position in this list with the specified element." },
      { name: "sort", params: "()", returnType: "Unit", kind: "ext", doc: "Sorts elements in the list in-place according to their natural sort order." },
      { name: "sortBy", params: "(selector: (T) -> R)", returnType: "Unit", kind: "ext", doc: "Sorts elements in the list in-place according to natural sort order of the value returned by selector." }
    ],

    String: [
      { name: "length", params: "", returnType: "Int", kind: "p", doc: "Returns the length of this character sequence." },
      { name: "indices", params: "", returnType: "IntRange", kind: "p", doc: "Returns the range of valid character indices." },
      { name: "lastIndex", params: "", returnType: "Int", kind: "p", doc: "Returns the index of the last character in the string." },
      { name: "get", params: "(index: Int)", returnType: "Char", kind: "m", doc: "Returns the character at the specified index in this character sequence." },
      { name: "getOrNull", params: "(index: Int)", returnType: "Char?", kind: "ext", doc: "Returns the character at the given index or null if index is out of bounds." },
      { name: "substring", params: "(startIndex: Int, endIndex: Int)", returnType: "String", kind: "m", doc: "Returns the substring beginning at startIndex and ending right before endIndex." },
      { name: "subSequence", params: "(startIndex: Int, endIndex: Int)", returnType: "CharSequence", kind: "m", doc: "Returns a new character sequence that is a subsequence of this character sequence." },
      { name: "substringBefore", params: "(delimiter: String)", returnType: "String", kind: "ext", doc: "Returns a substring before the first occurrence of delimiter." },
      { name: "substringAfter", params: "(delimiter: String)", returnType: "String", kind: "ext", doc: "Returns a substring after the first occurrence of delimiter." },
      { name: "substringBeforeLast", params: "(delimiter: String)", returnType: "String", kind: "ext", doc: "Returns a substring before the last occurrence of delimiter." },
      { name: "substringAfterLast", params: "(delimiter: String)", returnType: "String", kind: "ext", doc: "Returns a substring after the last occurrence of delimiter." },
      { name: "split", params: "(delimiter: String)", returnType: "List<String>", kind: "ext", doc: "Splits this char sequence to a list of strings around occurrences of the specified delimiter." },
      { name: "lines", params: "()", returnType: "List<String>", kind: "ext", doc: "Splits this char sequence to a list of lines delimited by line endings." },
      { name: "reversed", params: "()", returnType: "String", kind: "ext", doc: "Returns a string with characters in reversed order." },
      { name: "lowercase", params: "()", returnType: "String", kind: "ext", doc: "Returns a copy of this string converted to lower case." },
      { name: "uppercase", params: "()", returnType: "String", kind: "ext", doc: "Returns a copy of this string converted to upper case." },
      { name: "trim", params: "()", returnType: "String", kind: "ext", doc: "Returns a string having leading and trailing whitespace removed." },
      { name: "trimStart", params: "()", returnType: "String", kind: "ext", doc: "Returns a string having leading whitespace removed." },
      { name: "trimEnd", params: "()", returnType: "String", kind: "ext", doc: "Returns a string having trailing whitespace removed." },
      { name: "trimIndent", params: "()", returnType: "String", kind: "ext", doc: "Detects a common minimal indent of all the input lines and removes it from every line." },
      { name: "trimMargin", params: "(marginPrefix: String = \"|\")", returnType: "String", kind: "ext", doc: "Trims leading whitespace characters followed by marginPrefix from each line." },
      { name: "padStart", params: "(length: Int, padChar: Char = ' ')", returnType: "String", kind: "ext", doc: "Pads the string to the specified length at the beginning with the specified character." },
      { name: "padEnd", params: "(length: Int, padChar: Char = ' ')", returnType: "String", kind: "ext", doc: "Pads the string to the specified length at the end with the specified character." },
      { name: "replace", params: "(oldValue: String, newValue: String)", returnType: "String", kind: "ext", doc: "Returns a new string with all occurrences of oldValue replaced with newValue." },
      { name: "replaceFirst", params: "(oldValue: String, newValue: String)", returnType: "String", kind: "ext", doc: "Returns a new string with the first occurrence of oldValue replaced with newValue." },
      { name: "replaceBefore", params: "(delimiter: String, replacement: String)", returnType: "String", kind: "ext", doc: "Replace part of string before the first occurrence of the specified delimiter." },
      { name: "replaceAfter", params: "(delimiter: String, replacement: String)", returnType: "String", kind: "ext", doc: "Replace part of string after the first occurrence of the specified delimiter." },
      { name: "startsWith", params: "(prefix: String)", returnType: "Boolean", kind: "ext", doc: "Returns true if this char sequence starts with the specified prefix." },
      { name: "endsWith", params: "(suffix: String)", returnType: "Boolean", kind: "ext", doc: "Returns true if this char sequence ends with the specified suffix." },
      { name: "contains", params: "(other: CharSequence)", returnType: "Boolean", kind: "ext", doc: "Returns true if this char sequence contains the specified other sequence." },
      { name: "matches", params: "(regex: Regex)", returnType: "Boolean", kind: "ext", doc: "Returns true if this entire char sequence matches the specified regex." },
      { name: "indexOf", params: "(string: String)", returnType: "Int", kind: "ext", doc: "Returns the index within this string of the first occurrence of the specified substring, or -1." },
      { name: "lastIndexOf", params: "(string: String)", returnType: "Int", kind: "ext", doc: "Returns the index within this string of the last occurrence of the specified substring, or -1." },
      { name: "toInt", params: "()", returnType: "Int", kind: "ext", doc: "Parses the string as an Int number and returns the result." },
      { name: "toIntOrNull", params: "()", returnType: "Int?", kind: "ext", doc: "Parses the string as an Int number or null if string is not a valid representation." },
      { name: "toLong", params: "()", returnType: "Long", kind: "ext", doc: "Parses the string as a Long number and returns the result." },
      { name: "toLongOrNull", params: "()", returnType: "Long?", kind: "ext", doc: "Parses the string as a Long number or null if invalid." },
      { name: "toDouble", params: "()", returnType: "Double", kind: "ext", doc: "Parses the string as a Double number and returns the result." },
      { name: "toDoubleOrNull", params: "()", returnType: "Double?", kind: "ext", doc: "Parses the string as a Double number or null if invalid." },
      { name: "toFloat", params: "()", returnType: "Float", kind: "ext", doc: "Parses the string as a Float number and returns the result." },
      { name: "toFloatOrNull", params: "()", returnType: "Float?", kind: "ext", doc: "Parses the string as a Float number or null if invalid." },
      { name: "toBoolean", params: "()", returnType: "Boolean", kind: "ext", doc: "Returns true if the contents of this string equals the word 'true'." },
      { name: "toBooleanStrict", params: "()", returnType: "Boolean", kind: "ext", doc: "Parses the string as a boolean or throws IllegalArgumentException." },
      { name: "toCharArray", params: "()", returnType: "CharArray", kind: "ext", doc: "Returns a CharArray containing characters of this string." },
      { name: "first", params: "()", returnType: "Char", kind: "ext", doc: "Returns the first character." },
      { name: "last", params: "()", returnType: "Char", kind: "ext", doc: "Returns the last character." },
      { name: "firstOrNull", params: "()", returnType: "Char?", kind: "ext", doc: "Returns the first character, or null if the string is empty." },
      { name: "lastOrNull", params: "()", returnType: "Char?", kind: "ext", doc: "Returns the last character, or null if the string is empty." },
      { name: "isEmpty", params: "()", returnType: "Boolean", kind: "ext", doc: "Returns true if this char sequence is empty." },
      { name: "isNotEmpty", params: "()", returnType: "Boolean", kind: "ext", doc: "Returns true if this char sequence is not empty." },
      { name: "isBlank", params: "()", returnType: "Boolean", kind: "ext", doc: "Returns true if this char sequence is empty or consists solely of whitespace." },
      { name: "isNotBlank", params: "()", returnType: "Boolean", kind: "ext", doc: "Returns true if this char sequence is not empty and not solely whitespace." },
      { name: "repeat", params: "(n: Int)", returnType: "String", kind: "ext", doc: "Returns a string to be repeated n times." },
      { name: "take", params: "(n: Int)", returnType: "String", kind: "ext", doc: "Returns a string containing first n characters." },
      { name: "takeLast", params: "(n: Int)", returnType: "String", kind: "ext", doc: "Returns a string containing last n characters." },
      { name: "drop", params: "(n: Int)", returnType: "String", kind: "ext", doc: "Returns a string containing all characters except first n characters." },
      { name: "dropLast", params: "(n: Int)", returnType: "String", kind: "ext", doc: "Returns a string containing all characters except last n characters." },
      { name: "format", params: "(vararg args: Any?)", returnType: "String", kind: "ext", doc: "Formats using the specified format string and arguments." }
    ],

    Map: [
      { name: "size", params: "", returnType: "Int", kind: "p", doc: "Returns the number of key/value pairs in the map." },
      { name: "keys", params: "", returnType: "Set<K>", kind: "p", doc: "Returns a read-only Set of all keys in this map." },
      { name: "values", params: "", returnType: "Collection<V>", kind: "p", doc: "Returns a read-only Collection of all values in this map." },
      { name: "entries", params: "", returnType: "Set<Map.Entry<K, V>>", kind: "p", doc: "Returns a read-only Set of all key/value pairs in this map." },
      { name: "containsKey", params: "(key: K)", returnType: "Boolean", kind: "m", doc: "Returns true if the map contains the specified key." },
      { name: "containsValue", params: "(value: V)", returnType: "Boolean", kind: "m", doc: "Returns true if the map maps one or more keys to the specified value." },
      { name: "get", params: "(key: K)", returnType: "V?", kind: "m", doc: "Returns the value corresponding to the given key, or null if not present." },
      { name: "getValue", params: "(key: K)", returnType: "V", kind: "ext", doc: "Returns the value corresponding to the given key, or throws NoSuchElementException." },
      { name: "getOrDefault", params: "(key: K, defaultValue: V)", returnType: "V", kind: "ext", doc: "Returns the value corresponding to key, or defaultValue if key is not present." },
      { name: "getOrPut", params: "(key: K, defaultValue: () -> V)", returnType: "V", kind: "ext", doc: "Returns value for key if exists, or evaluates defaultValue, puts and returns it." },
      { name: "getOrElse", params: "(key: K, defaultValue: () -> V)", returnType: "V", kind: "ext", doc: "Returns the value corresponding to key, or evaluates defaultValue if key is not present." },
      { name: "filter", params: "(predicate: (Map.Entry<K, V>) -> Boolean)", returnType: "Map<K, V>", kind: "ext", doc: "Returns a new map containing all key-value pairs matching the given predicate." },
      { name: "filterNot", params: "(predicate: (Map.Entry<K, V>) -> Boolean)", returnType: "Map<K, V>", kind: "ext", doc: "Returns a new map containing all key-value pairs not matching predicate." },
      { name: "filterKeys", params: "(predicate: (K) -> Boolean)", returnType: "Map<K, V>", kind: "ext", doc: "Returns a map containing all key-value pairs whose keys match given predicate." },
      { name: "filterValues", params: "(predicate: (V) -> Boolean)", returnType: "Map<K, V>", kind: "ext", doc: "Returns a map containing all key-value pairs whose values match given predicate." },
      { name: "mapKeys", params: "(transform: (Map.Entry<K, V>) -> R)", returnType: "Map<R, V>", kind: "ext", doc: "Returns a map with new keys produced by transform." },
      { name: "mapValues", params: "(transform: (Map.Entry<K, V>) -> R)", returnType: "Map<K, R>", kind: "ext", doc: "Returns a map with new values produced by transform." },
      { name: "forEach", params: "(action: (Map.Entry<K, V>) -> Unit)", returnType: "Unit", kind: "ext", doc: "Performs given action on each key-value pair." },
      { name: "onEach", params: "(action: (Map.Entry<K, V>) -> Unit)", returnType: "Map<K, V>", kind: "ext", doc: "Performs the given action on each entry and returns the map itself." },
      { name: "any", params: "(predicate?: (Map.Entry<K, V>) -> Boolean)", returnType: "Boolean", kind: "ext", doc: "Returns true if at least one entry matches the given predicate." },
      { name: "all", params: "(predicate: (Map.Entry<K, V>) -> Boolean)", returnType: "Boolean", kind: "ext", doc: "Returns true if all entries match the given predicate." },
      { name: "none", params: "(predicate?: (Map.Entry<K, V>) -> Boolean)", returnType: "Boolean", kind: "ext", doc: "Returns true if no entries match the given predicate." },
      { name: "count", params: "()", returnType: "Int", kind: "ext", doc: "Returns the number of entries in the map." },
      { name: "isEmpty", params: "()", returnType: "Boolean", kind: "m", doc: "Returns true if the map is empty." },
      { name: "isNotEmpty", params: "()", returnType: "Boolean", kind: "ext", doc: "Returns true if the map is not empty." },
      { name: "put", params: "(key: K, value: V)", returnType: "V?", kind: "m", doc: "Puts the given key/value pair into the map and returns previous value or null." },
      { name: "putAll", params: "(from: Map<out K, V>)", returnType: "Unit", kind: "m", doc: "Updates this map with key/value pairs from the specified map." },
      { name: "remove", params: "(key: K)", returnType: "V?", kind: "m", doc: "Removes the specified key and its corresponding value from this map." },
      { name: "clear", params: "()", returnType: "Unit", kind: "m", doc: "Removes all elements from this map." },
      { name: "toMutableMap", params: "()", returnType: "MutableMap<K, V>", kind: "ext", doc: "Returns a new MutableMap filled with all key-value pairs of this map." },
      { name: "toMap", params: "()", returnType: "Map<K, V>", kind: "ext", doc: "Returns a read-only Map copy of this map." }
    ],

    Set: [
      { name: "size", params: "", returnType: "Int", kind: "p", doc: "Returns the number of elements in the set." },
      { name: "contains", params: "(element: T)", returnType: "Boolean", kind: "m", doc: "Checks if the specified element is contained in this set." },
      { name: "containsAll", params: "(elements: Collection<T>)", returnType: "Boolean", kind: "m", doc: "Checks if all elements in the specified collection are contained in this set." },
      { name: "isEmpty", params: "()", returnType: "Boolean", kind: "m", doc: "Returns true if the set is empty." },
      { name: "isNotEmpty", params: "()", returnType: "Boolean", kind: "ext", doc: "Returns true if the set is not empty." },
      { name: "union", params: "(other: Iterable<T>)", returnType: "Set<T>", kind: "ext", doc: "Returns a set containing all distinct elements from both collections." },
      { name: "intersect", params: "(other: Iterable<T>)", returnType: "Set<T>", kind: "ext", doc: "Returns a set containing all elements that are contained by both this collection and other." },
      { name: "subtract", params: "(other: Iterable<T>)", returnType: "Set<T>", kind: "ext", doc: "Returns a set containing all elements that are in this set but not in other." },
      { name: "add", params: "(element: T)", returnType: "Boolean", kind: "m", doc: "Adds the specified element to the set." },
      { name: "addAll", params: "(elements: Collection<T>)", returnType: "Boolean", kind: "m", doc: "Adds all of the elements in the specified collection to this set." },
      { name: "remove", params: "(element: T)", returnType: "Boolean", kind: "m", doc: "Removes the specified element from this set of elements." },
      { name: "removeAll", params: "(elements: Collection<T>)", returnType: "Boolean", kind: "m", doc: "Removes from this set all of its elements that are contained in the specified collection." },
      { name: "clear", params: "()", returnType: "Unit", kind: "m", doc: "Removes all elements from this set." },
      { name: "toMutableSet", params: "()", returnType: "MutableSet<T>", kind: "ext", doc: "Returns a new MutableSet filled with all elements of this set." },
      { name: "toList", params: "()", returnType: "List<T>", kind: "ext", doc: "Returns a List of all elements in this set." }
    ],

    Int: [
      { name: "toDouble", params: "()", returnType: "Double", kind: "m", doc: "Converts this Int value to Double." },
      { name: "toLong", params: "()", returnType: "Long", kind: "m", doc: "Converts this Int value to Long." },
      { name: "toFloat", params: "()", returnType: "Float", kind: "m", doc: "Converts this Int value to Float." },
      { name: "toChar", params: "()", returnType: "Char", kind: "m", doc: "Converts this Int value to Char." },
      { name: "toByte", params: "()", returnType: "Byte", kind: "m", doc: "Converts this Int value to Byte." },
      { name: "toShort", params: "()", returnType: "Short", kind: "m", doc: "Converts this Int value to Short." },
      { name: "toString", params: "(radix: Int = 10)", returnType: "String", kind: "m", doc: "Returns a string representation of this Int in the specified radix." },
      { name: "coerceIn", params: "(minimumValue: Int, maximumValue: Int)", returnType: "Int", kind: "ext", doc: "Ensures that this value lies in the specified range." },
      { name: "coerceAtLeast", params: "(minimumValue: Int)", returnType: "Int", kind: "ext", doc: "Ensures that this value is not less than the specified minimumValue." },
      { name: "coerceAtMost", params: "(maximumValue: Int)", returnType: "Int", kind: "ext", doc: "Ensures that this value is not greater than the specified maximumValue." },
      { name: "rangeTo", params: "(other: Int)", returnType: "IntRange", kind: "m", doc: "Creates a range from this value to the specified other value." },
      { name: "rangeUntil", params: "(other: Int)", returnType: "IntRange", kind: "ext", doc: "Creates a range from this value up to but excluding the specified other value (..<)." },
      { name: "downTo", params: "(other: Int)", returnType: "IntProgression", kind: "ext", doc: "Returns a progression from this value down to the specified to value with step -1." },
      { name: "until", params: "(to: Int)", returnType: "IntRange", kind: "ext", doc: "Returns a range from this value up to but excluding the specified to value." },
      { name: "and", params: "(other: Int)", returnType: "Int", kind: "m", doc: "Performs a bitwise AND operation between two values." },
      { name: "or", params: "(other: Int)", returnType: "Int", kind: "m", doc: "Performs a bitwise OR operation between two values." },
      { name: "xor", params: "(other: Int)", returnType: "Int", kind: "m", doc: "Performs a bitwise XOR operation between two values." },
      { name: "inv", params: "()", returnType: "Int", kind: "m", doc: "Inverts the bits in this value." },
      { name: "shl", params: "(bitCount: Int)", returnType: "Int", kind: "m", doc: "Shifts this value left by the bitCount number of bits." },
      { name: "shr", params: "(bitCount: Int)", returnType: "Int", kind: "m", doc: "Shifts this value right by the bitCount number of bits, filling the leftmost bits with copies of the sign bit." },
      { name: "ushr", params: "(bitCount: Int)", returnType: "Int", kind: "m", doc: "Shifts this value right by the bitCount number of bits, filling the leftmost bits with zeros." },
      { name: "countOneBits", params: "()", returnType: "Int", kind: "ext", doc: "Counts the number of consecutive one bits in the binary representation." },
      { name: "countLeadingZeroBits", params: "()", returnType: "Int", kind: "ext", doc: "Counts the number of consecutive leading zero bits in the binary representation." },
      { name: "countTrailingZeroBits", params: "()", returnType: "Int", kind: "ext", doc: "Counts the number of consecutive trailing zero bits in the binary representation." }
    ],

    Char: [
      { name: "isDigit", params: "()", returnType: "Boolean", kind: "ext", doc: "Returns true if this character is a digit." },
      { name: "isLetter", params: "()", returnType: "Boolean", kind: "ext", doc: "Returns true if this character is a letter." },
      { name: "isLetterOrDigit", params: "()", returnType: "Boolean", kind: "ext", doc: "Returns true if this character is a letter or digit." },
      { name: "isWhitespace", params: "()", returnType: "Boolean", kind: "ext", doc: "Returns true if this character is a whitespace character." },
      { name: "isUpperCase", params: "()", returnType: "Boolean", kind: "ext", doc: "Returns true if this character is upper case." },
      { name: "isLowerCase", params: "()", returnType: "Boolean", kind: "ext", doc: "Returns true if this character is lower case." },
      { name: "uppercaseChar", params: "()", returnType: "Char", kind: "ext", doc: "Converts this character to upper case." },
      { name: "lowercaseChar", params: "()", returnType: "Char", kind: "ext", doc: "Converts this character to lower case." },
      { name: "digitToInt", params: "(radix: Int = 10)", returnType: "Int", kind: "ext", doc: "Returns the numeric value of the decimal digit that this character represents." },
      { name: "digitToIntOrNull", params: "(radix: Int = 10)", returnType: "Int?", kind: "ext", doc: "Returns the numeric value of the digit, or null if this character is not a digit." },
      { name: "code", params: "", returnType: "Int", kind: "p", doc: "Returns the integer code of this character." },
      { name: "plus", params: "(other: Int)", returnType: "Char", kind: "m", doc: "Adds the given integer value to this character." },
      { name: "minus", params: "(other: Int)", returnType: "Char", kind: "m", doc: "Subtracts the given integer value from this character." }
    ],

    Boolean: [
      { name: "not", params: "()", returnType: "Boolean", kind: "m", doc: "Performs logical negation on this boolean." },
      { name: "and", params: "(other: Boolean)", returnType: "Boolean", kind: "m", doc: "Performs logical AND operation between two values." },
      { name: "or", params: "(other: Boolean)", returnType: "Boolean", kind: "m", doc: "Performs logical OR operation between two values." },
      { name: "xor", params: "(other: Boolean)", returnType: "Boolean", kind: "m", doc: "Performs logical XOR operation between two values." },
      { name: "compareTo", params: "(other: Boolean)", returnType: "Int", kind: "m", doc: "Compares this value with the specified other value for order." }
    ],

    Math: [
      { name: "abs", params: "(x: Double)", returnType: "Double", kind: "f", doc: "Returns the absolute value of the given value." },
      { name: "min", params: "(a: Double, b: Double)", returnType: "Double", kind: "f", doc: "Returns the smaller of two values." },
      { name: "max", params: "(a: Double, b: Double)", returnType: "Double", kind: "f", doc: "Returns the greater of two values." },
      { name: "sqrt", params: "(x: Double)", returnType: "Double", kind: "f", doc: "Computes the positive square root of the value x." },
      { name: "cbrt", params: "(x: Double)", returnType: "Double", kind: "f", doc: "Computes the cubic root of the value x." },
      { name: "pow", params: "(n: Double)", returnType: "Double", kind: "ext", doc: "Raises this value to the power n." },
      { name: "hypot", params: "(x: Double, y: Double)", returnType: "Double", kind: "f", doc: "Computes sqrt(x^2 + y^2) without intermediate overflow or underflow." },
      { name: "sin", params: "(x: Double)", returnType: "Double", kind: "f", doc: "Computes the sine of the angle x given in radians." },
      { name: "cos", params: "(x: Double)", returnType: "Double", kind: "f", doc: "Computes the cosine of the angle x given in radians." },
      { name: "tan", params: "(x: Double)", returnType: "Double", kind: "f", doc: "Computes the tangent of the angle x given in radians." },
      { name: "asin", params: "(x: Double)", returnType: "Double", kind: "f", doc: "Computes the arc sine of the value x." },
      { name: "acos", params: "(x: Double)", returnType: "Double", kind: "f", doc: "Computes the arc cosine of the value x." },
      { name: "atan", params: "(x: Double)", returnType: "Double", kind: "f", doc: "Computes the arc tangent of the value x." },
      { name: "atan2", params: "(y: Double, x: Double)", returnType: "Double", kind: "f", doc: "Computes the angle theta of polar coordinates from cartesian coordinates." },
      { name: "exp", params: "(x: Double)", returnType: "Double", kind: "f", doc: "Computes Euler's number e raised to the power of the value x." },
      { name: "ln", params: "(x: Double)", returnType: "Double", kind: "f", doc: "Computes the natural logarithm (base e) of the value x." },
      { name: "log", params: "(x: Double, base: Double)", returnType: "Double", kind: "f", doc: "Computes the logarithm of the value x to the given base." },
      { name: "log10", params: "(x: Double)", returnType: "Double", kind: "f", doc: "Computes the common logarithm (base 10) of the value x." },
      { name: "log2", params: "(x: Double)", returnType: "Double", kind: "f", doc: "Computes the binary logarithm (base 2) of the value x." },
      { name: "round", params: "(x: Double)", returnType: "Double", kind: "f", doc: "Rounds the given value x towards the nearest integer with ties rounded towards even." },
      { name: "floor", params: "(x: Double)", returnType: "Double", kind: "f", doc: "Computes the largest integer value that is smaller than or equal to x." },
      { name: "ceil", params: "(x: Double)", returnType: "Double", kind: "f", doc: "Computes the smallest integer value that is greater than or equal to x." },
      { name: "truncate", params: "(x: Double)", returnType: "Double", kind: "f", doc: "Rounds the given value x towards zero to the nearest integer." }
    ],

    Any: [
      { name: "let", params: "(block: (T) -> R)", returnType: "R", kind: "ext", doc: "Calls the specified function block with this value as its argument and returns its result." },
      { name: "also", params: "(block: (T) -> Unit)", returnType: "T", kind: "ext", doc: "Calls the specified function block with this value as its argument and returns this value." },
      { name: "apply", params: "(block: T.() -> Unit)", returnType: "T", kind: "ext", doc: "Calls the specified function block with this value as its receiver and returns this value." },
      { name: "run", params: "(block: T.() -> R)", returnType: "R", kind: "ext", doc: "Calls the specified function block with this value as its receiver and returns its result." },
      { name: "takeIf", params: "(predicate: (T) -> Boolean)", returnType: "T?", kind: "ext", doc: "Returns this value if it satisfies the given predicate or null, if it doesn't." },
      { name: "takeUnless", params: "(predicate: (T) -> Boolean)", returnType: "T?", kind: "ext", doc: "Returns this value if it does not satisfy the given predicate or null, if it does." },
      { name: "toString", params: "()", returnType: "String", kind: "m", doc: "Returns a string representation of the object." },
      { name: "hashCode", params: "()", returnType: "Int", kind: "m", doc: "Returns a hash code value for the object." },
      { name: "equals", params: "(other: Any?)", returnType: "Boolean", kind: "m", doc: "Indicates whether some other object is equal to this one." }
    ]
  },
  topLevel: [
    // Collection factories
    { name: "listOf", params: "(vararg elements: T)", returnType: "List<T>", kind: "f", doc: "Returns a new read-only list of given elements." },
    { name: "mutableListOf", params: "(vararg elements: T)", returnType: "MutableList<T>", kind: "f", doc: "Returns a new MutableList with the given elements." },
    { name: "emptyList", params: "()", returnType: "List<T>", kind: "f", doc: "Returns an empty read-only list." },
    { name: "buildList", params: "(builderAction: MutableList<T>.() -> Unit)", returnType: "List<T>", kind: "f", doc: "Builds a new read-only List by populating a MutableList using the given builderAction." },

    { name: "mapOf", params: "(vararg pairs: Pair<K, V>)", returnType: "Map<K, V>", kind: "f", doc: "Returns a new read-only map with the specified contents." },
    { name: "mutableMapOf", params: "(vararg pairs: Pair<K, V>)", returnType: "MutableMap<K, V>", kind: "f", doc: "Returns a new MutableMap with the specified contents." },
    { name: "emptyMap", params: "()", returnType: "Map<K, V>", kind: "f", doc: "Returns an empty read-only map." },
    { name: "buildMap", params: "(builderAction: MutableMap<K, V>.() -> Unit)", returnType: "Map<K, V>", kind: "f", doc: "Builds a new read-only Map by populating a MutableMap using the given builderAction." },

    { name: "setOf", params: "(vararg elements: T)", returnType: "Set<T>", kind: "f", doc: "Returns a new read-only set of given elements." },
    { name: "mutableSetOf", params: "(vararg elements: T)", returnType: "MutableSet<T>", kind: "f", doc: "Returns a new MutableSet with the given elements." },
    { name: "emptySet", params: "()", returnType: "Set<T>", kind: "f", doc: "Returns an empty read-only set." },
    { name: "buildSet", params: "(builderAction: MutableSet<T>.() -> Unit)", returnType: "Set<T>", kind: "f", doc: "Builds a new read-only Set by populating a MutableSet using the given builderAction." },

    // Array factories
    { name: "arrayOf", params: "(vararg elements: T)", returnType: "Array<T>", kind: "f", doc: "Returns an array containing the specified elements." },
    { name: "intArrayOf", params: "(vararg elements: Int)", returnType: "IntArray", kind: "f", doc: "Returns an array of Int containing specified elements." },
    { name: "doubleArrayOf", params: "(vararg elements: Double)", returnType: "DoubleArray", kind: "f", doc: "Returns an array of Double containing specified elements." },
    { name: "booleanArrayOf", params: "(vararg elements: Boolean)", returnType: "BooleanArray", kind: "f", doc: "Returns an array of Boolean containing specified elements." },
    { name: "charArrayOf", params: "(vararg elements: Char)", returnType: "CharArray", kind: "f", doc: "Returns an array of Char containing specified elements." },
    { name: "longArrayOf", params: "(vararg elements: Long)", returnType: "LongArray", kind: "f", doc: "Returns an array of Long containing specified elements." },
    { name: "byteArrayOf", params: "(vararg elements: Byte)", returnType: "ByteArray", kind: "f", doc: "Returns an array of Byte containing specified elements." },
    { name: "shortArrayOf", params: "(vararg elements: Short)", returnType: "ShortArray", kind: "f", doc: "Returns an array of Short containing specified elements." },

    // IO & Control
    { name: "println", params: "(message: Any?)", returnType: "Unit", kind: "f", doc: "Prints the given message and newline to standard output." },
    { name: "print", params: "(message: Any?)", returnType: "Unit", kind: "f", doc: "Prints the given message to standard output." },
    { name: "readLine", params: "()", returnType: "String?", kind: "f", doc: "Reads a line of input from standard input stream." },
    { name: "readln", params: "()", returnType: "String", kind: "f", doc: "Reads a line of input from standard input stream, throwing ReadAfterEOFException on EOF." },
    { name: "readlnOrNull", params: "()", returnType: "String?", kind: "f", doc: "Reads a line of input from standard input stream, or returns null on EOF." },
    { name: "repeat", params: "(times: Int, action: (Int) -> Unit)", returnType: "Unit", kind: "f", doc: "Executes the given function action specified number of times." },
    { name: "minOf", params: "(a: T, b: T)", returnType: "T", kind: "f", doc: "Returns the smaller of two values." },
    { name: "maxOf", params: "(a: T, b: T)", returnType: "T", kind: "f", doc: "Returns the greater of two values." },
    { name: "generateSequence", params: "(seed: T?, nextFunction: (T) -> T?)", returnType: "Sequence<T>", kind: "f", doc: "Returns a sequence produced by repeatedly applying nextFunction." },
    { name: "sequenceOf", params: "(vararg elements: T)", returnType: "Sequence<T>", kind: "f", doc: "Returns a sequence that returns the specified elements." },
    { name: "buildString", params: "(builderAction: StringBuilder.() -> Unit)", returnType: "String", kind: "f", doc: "Builds a new String by populating a StringBuilder using the given builderAction." },

    { name: "PriorityQueue", params: "()", returnType: "PriorityQueue<T>", kind: "c", doc: "Creates a priority queue ordered by natural order or a supplied comparator." },
    { name: "ArrayDeque", params: "()", returnType: "ArrayDeque<T>", kind: "c", doc: "Creates a resizable double-ended queue." },
    { name: "TreeMap", params: "()", returnType: "TreeMap<K, V>", kind: "c", doc: "Creates a map whose keys are kept in sorted order." },
    { name: "TreeSet", params: "()", returnType: "TreeSet<T>", kind: "c", doc: "Creates a set whose elements are kept in sorted order." },
    { name: "StringBuilder", params: "()", returnType: "StringBuilder", kind: "c", doc: "Creates a mutable character sequence." },
    { name: "IntArray", params: "(size: Int)", returnType: "IntArray", kind: "c", doc: "Creates an array of integers initialized to zero." },
    { name: "Array", params: "(size: Int, init: (Int) -> T)", returnType: "Array<T>", kind: "c", doc: "Creates an array with an initializer for each index." },
    { name: "Pair", params: "(first: A, second: B)", returnType: "Pair<A, B>", kind: "c", doc: "Represents a generic pair of two values." },
    { name: "Triple", params: "(first: A, second: B, third: C)", returnType: "Triple<A, B, C>", kind: "c", doc: "Represents a triad of values." },
    { name: "runCatching", params: "(block: () -> R)", returnType: "Result<R>", kind: "f", doc: "Calls the specified function block and returns its encapsulated result if invocation was successful, or encapsulated exception if failed." },
    { name: "error", params: "(message: Any)", returnType: "Nothing", kind: "f", doc: "Throws an IllegalStateException with given message." },
    { name: "check", params: "(value: Boolean)", returnType: "Unit", kind: "f", doc: "Throws IllegalStateException if value is false." },
    { name: "checkNotNull", params: "(value: T?)", returnType: "T", kind: "f", doc: "Throws IllegalStateException if value is null, otherwise returns non-null value." },
    { name: "require", params: "(value: Boolean)", returnType: "Unit", kind: "f", doc: "Throws IllegalArgumentException if value is false." },
    { name: "requireNotNull", params: "(value: T?)", returnType: "T", kind: "f", doc: "Throws IllegalArgumentException if value is null, otherwise returns non-null value." },
    { name: "TODO", params: "(reason?: String)", returnType: "Nothing", kind: "f", doc: "Always throws NotImplementedError stating that operation is not implemented." }
  ],
  keywords: [
    "val", "var", "fun", "class", "data class", "object", "interface", "enum class", "sealed class",
    "when", "if", "else", "for", "while", "do", "return", "break", "continue", "throw", "try", "catch",
    "finally", "import", "package", "is", "in", "as", "by", "override", "open", "private", "public",
    "internal", "protected", "companion", "init", "constructor", "typealias", "suspend", "inline",
    "tailrec", "operator", "infix", "const", "lateinit", "vararg", "reified"
  ],
  typesList: [
    "Int", "Long", "Double", "Float", "Boolean", "Char", "Byte", "Short", "String",
    "List", "MutableList", "Map", "MutableMap", "Set", "MutableSet", "Sequence",
    "Array", "ByteArray", "ShortArray", "IntArray", "LongArray", "DoubleArray", "CharArray", "BooleanArray",
    "PriorityQueue", "ArrayDeque", "TreeMap", "TreeSet", "StringBuilder",
    "Any", "Unit", "Nothing", "Pair", "Triple", "IntRange", "LongRange", "CharRange"
  ]
};

function selectEntries(type: string, names: string): SchemaEntry[] {
  const selected = new Set(names.split(' '));
  return STDLIB_SCHEMA.types[type].filter(entry => selected.has(entry.name));
}

const collectionOperations = selectEntries('List',
  'map mapIndexed mapNotNull flatMap filter filterNot sorted sortedBy sortedDescending sortedWith ' +
  'first firstOrNull last lastOrNull count any all none find sum sumOf minOrNull maxOrNull ' +
  'forEach forEachIndexed joinToString toList toMutableList toSet toTypedArray');
const mutableCollectionOperations = selectEntries('List',
  'size contains containsAll isEmpty isNotEmpty add addAll remove removeAll retainAll clear');

STDLIB_SCHEMA.types.PriorityQueue = [
  ...mutableCollectionOperations,
  ...collectionOperations,
  { name: 'offer', params: '(element: T)', returnType: 'Boolean', kind: 'm', doc: 'Inserts an element into this priority queue.' },
  { name: 'poll', params: '()', returnType: 'T?', kind: 'm', doc: 'Removes and returns the head, or null if empty.' },
  { name: 'peek', params: '()', returnType: 'T?', kind: 'm', doc: 'Returns the head without removing it, or null if empty.' },
  { name: 'element', params: '()', returnType: 'T', kind: 'm', doc: 'Returns the head, throwing if the queue is empty.' },
];

STDLIB_SCHEMA.types.ArrayDeque = [
  ...STDLIB_SCHEMA.types.List,
  { name: 'addFirst', params: '(element: T)', returnType: 'Unit', kind: 'm', doc: 'Inserts an element at the front of the deque.' },
  { name: 'addLast', params: '(element: T)', returnType: 'Unit', kind: 'm', doc: 'Appends an element to the deque.' },
  { name: 'removeFirst', params: '()', returnType: 'T', kind: 'm', doc: 'Removes and returns the first element.' },
  { name: 'removeLast', params: '()', returnType: 'T', kind: 'm', doc: 'Removes and returns the last element.' },
  { name: 'removeFirstOrNull', params: '()', returnType: 'T?', kind: 'm', doc: 'Removes the first element, or returns null if empty.' },
  { name: 'removeLastOrNull', params: '()', returnType: 'T?', kind: 'm', doc: 'Removes the last element, or returns null if empty.' },
];

STDLIB_SCHEMA.types.TreeMap = [
  ...STDLIB_SCHEMA.types.Map,
  { name: 'firstKey', params: '()', returnType: 'K', kind: 'm', doc: 'Returns the lowest key.' },
  { name: 'lastKey', params: '()', returnType: 'K', kind: 'm', doc: 'Returns the highest key.' },
  ...['floor', 'ceiling', 'lower', 'higher'].map((bound): SchemaEntry => ({
    name: `${bound}Key`, params: '(key: K)', returnType: 'K?', kind: 'm',
    doc: `Returns the ${bound} key relative to the given key, or null if none exists.`,
  })),
  { name: 'firstEntry', params: '()', returnType: 'Map.Entry<K, V>?', kind: 'm', doc: 'Returns the entry with the lowest key, or null if empty.' },
  { name: 'lastEntry', params: '()', returnType: 'Map.Entry<K, V>?', kind: 'm', doc: 'Returns the entry with the highest key, or null if empty.' },
  { name: 'pollFirstEntry', params: '()', returnType: 'Map.Entry<K, V>?', kind: 'm', doc: 'Removes and returns the entry with the lowest key.' },
  { name: 'pollLastEntry', params: '()', returnType: 'Map.Entry<K, V>?', kind: 'm', doc: 'Removes and returns the entry with the highest key.' },
  { name: 'subMap', params: '(fromKey: K, toKey: K)', returnType: 'Map<K, V>', kind: 'm', doc: 'Returns a view from fromKey inclusive to toKey exclusive.' },
];

STDLIB_SCHEMA.types.TreeSet = [
  ...STDLIB_SCHEMA.types.Set,
  ...collectionOperations,
  ...['floor', 'ceiling', 'lower', 'higher'].map((bound): SchemaEntry => ({
    name: bound, params: '(element: T)', returnType: 'T?', kind: 'm',
    doc: `Returns the ${bound} element relative to the given element, or null if none exists.`,
  })),
  { name: 'pollFirst', params: '()', returnType: 'T?', kind: 'm', doc: 'Removes and returns the lowest element, or null if empty.' },
  { name: 'pollLast', params: '()', returnType: 'T?', kind: 'm', doc: 'Removes and returns the highest element, or null if empty.' },
  { name: 'descendingSet', params: '()', returnType: 'TreeSet<T>', kind: 'm', doc: 'Returns a reverse-order view of the set.' },
];

STDLIB_SCHEMA.types.StringBuilder = [
  ...selectEntries('String', 'length lastIndex indices get substring subSequence isEmpty isNotEmpty'),
  { name: 'append', params: '(value: Any?)', returnType: 'StringBuilder', kind: 'm', doc: 'Appends a value and returns this builder.' },
  { name: 'appendLine', params: '(value: Any?)', returnType: 'StringBuilder', kind: 'ext', doc: 'Appends a value and a newline.' },
  { name: 'insert', params: '(index: Int, value: Any?)', returnType: 'StringBuilder', kind: 'm', doc: 'Inserts a value at the specified index.' },
  { name: 'deleteAt', params: '(index: Int)', returnType: 'StringBuilder', kind: 'ext', doc: 'Removes the character at the specified index.' },
  { name: 'deleteRange', params: '(startIndex: Int, endIndex: Int)', returnType: 'StringBuilder', kind: 'ext', doc: 'Removes characters in the specified range.' },
  { name: 'setCharAt', params: '(index: Int, value: Char)', returnType: 'Unit', kind: 'm', doc: 'Replaces a character at the specified index.' },
  { name: 'setLength', params: '(newLength: Int)', returnType: 'Unit', kind: 'm', doc: 'Sets the length of this builder.' },
  { name: 'reverse', params: '()', returnType: 'StringBuilder', kind: 'm', doc: 'Reverses characters in place.' },
  { name: 'clear', params: '()', returnType: 'StringBuilder', kind: 'ext', doc: 'Removes all characters and returns this builder.' },
];

const arrayExcluded = new Set('add addAll remove removeAt removeAll retainAll clear subList set toTypedArray'.split(' '));
STDLIB_SCHEMA.types.Array = [
  ...STDLIB_SCHEMA.types.List.filter(entry => !arrayExcluded.has(entry.name)),
  { name: 'set', params: '(index: Int, value: T)', returnType: 'Unit', kind: 'm', doc: 'Replaces the element at the given index.' },
  { name: 'fill', params: '(value: T)', returnType: 'Unit', kind: 'ext', doc: 'Fills the array with the given value.' },
  { name: 'copyOf', params: '()', returnType: 'Array<T>', kind: 'ext', doc: 'Returns a copy of this array.' },
  { name: 'copyOfRange', params: '(fromIndex: Int, toIndex: Int)', returnType: 'Array<T>', kind: 'ext', doc: 'Copies the specified range into a new array.' },
  { name: 'contentEquals', params: '(other: Array<T>)', returnType: 'Boolean', kind: 'ext', doc: 'Checks whether two arrays contain equal elements in the same order.' },
  { name: 'contentToString', params: '()', returnType: 'String', kind: 'ext', doc: 'Returns a string representation of the array contents.' },
  { name: 'reverse', params: '()', returnType: 'Unit', kind: 'ext', doc: 'Reverses the array in place.' },
  { name: 'sortDescending', params: '()', returnType: 'Unit', kind: 'ext', doc: 'Sorts the array in descending order in place.' },
];
STDLIB_SCHEMA.types.IntArray = STDLIB_SCHEMA.types.Array.map(entry => ({
  ...entry,
  params: entry.params.replace(/Array<T>/g, 'IntArray').replace(/\bT\b/g, 'Int'),
  returnType: entry.returnType.replace(/Array<T>/g, 'IntArray').replace(/\bT\b/g, 'Int'),
}));

const numericConversions = selectEntries('Int', 'toDouble toLong toFloat toByte toShort');
numericConversions.push({ name: 'toInt', params: '()', returnType: 'Int', kind: 'm', doc: 'Converts this value to Int.' });
const bounds = selectEntries('Int', 'coerceIn coerceAtLeast coerceAtMost');
STDLIB_SCHEMA.types.Long = [
  ...numericConversions,
  ...selectEntries('Int', 'toString countOneBits countLeadingZeroBits countTrailingZeroBits'),
  ...[...bounds, ...selectEntries('Int', 'and or xor inv rangeTo rangeUntil downTo until')].map(entry => ({
    ...entry, params: entry.params.replace(/\bInt\b/g, 'Long'), returnType: entry.returnType.replace(/Int/g, 'Long'),
  })),
  ...selectEntries('Int', 'shl shr ushr').map(entry => ({ ...entry, returnType: 'Long' })),
];
STDLIB_SCHEMA.types.Double = [
  ...numericConversions,
  ...bounds.map(entry => ({ ...entry, params: entry.params.replace(/\bInt\b/g, 'Double'), returnType: 'Double' })),
  { name: 'isNaN', params: '()', returnType: 'Boolean', kind: 'ext', doc: 'Returns true if this value is not a number.' },
  { name: 'isFinite', params: '()', returnType: 'Boolean', kind: 'ext', doc: 'Returns true if this value is finite.' },
  { name: 'isInfinite', params: '()', returnType: 'Boolean', kind: 'ext', doc: 'Returns true if this value is infinite.' },
  { name: 'roundToInt', params: '()', returnType: 'Int', kind: 'ext', doc: 'Rounds this value to the nearest Int.' },
  { name: 'roundToLong', params: '()', returnType: 'Long', kind: 'ext', doc: 'Rounds this value to the nearest Long.' },
  ...selectEntries('Math', 'pow'),
];
