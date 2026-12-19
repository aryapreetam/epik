export const UNSUPPORTED_FEATURE_LABELS: Readonly<Record<string, string>> = {
  'reified-type-parameter': 'reified type parameters',
  'variance-projection': 'variance projections (in/out)',
  'import-alias': 'import aliases',
  'reflection': 'reflection (::class)',
  'jvm-platform-api': 'JVM/platform APIs',
  'external-import': 'external imports',
  'labeled-loop': 'statement labels',
  'qualified-this': 'qualified this/super',
  'annotations': 'annotations (@...)',
  'init-block': 'init blocks',
  'secondary-constructor': 'secondary constructors',
  'companion-object': 'companion objects',
  'typealias': 'type aliases',
  'interface-declaration': 'interfaces',
  'platform-modifier': 'platform modifiers (expect/actual/external)',
  'inner-class': 'inner classes',
  'inline-class': 'value/inline classes',
  'lateinit-property': 'lateinit properties',
  'delegated-property': 'delegated properties (by)',
  'operator-overloading': 'operator overloading',
  'extension-function': 'extension functions',
  'vararg-parameter': 'vararg parameters',
  'tailrec-optimization': 'tailrec loop optimization',
  'class-delegation': 'class delegation (by)',
  'enum-entry-body': 'enum entry bodies',
  'callable-reference': 'callable references (::)',
  'object-expression': 'anonymous objects',
  'spread-operator': 'spread operator (*)',
  'lambda-destructuring': 'lambda destructuring',
  'subclass-builtin': 'inheriting from built-in/external classes',
  'reified-array-cast': 'reified array casts (as Array<T>)',
  'unsupported-stdlib-type': 'JVM/stdlib types outside local subset',
  'comparable-range': 'non-integral ranges',
  'non-local-return': 'non-local return from lambda',
  'return-in-expression': 'return inside expression',
  'non-local-break-continue': 'non-local break/continue from lambda',
  'jump-in-expression': 'break/continue inside expression',
  'unsupported-kotlin-runtime': 'runtime operation outside local subset',
  'infix-function': 'infix functions',
  'stdin-io': 'standard input (readln/readLine)',
  'unsupported-kotlin-feature': 'unsupported Kotlin feature',
};

/** Returns a concise human-readable label for a compiler unsupported-feature slug. */
export function formatUnsupportedFeature(feature: string): string {
  return UNSUPPORTED_FEATURE_LABELS[feature] ?? feature;
}

/** Formats the shared banner message shown when execution falls back to JetBrains API. */
export function formatUnsupportedFallbackNotice(features?: string[]): string {
  const list = (features ?? []).map(formatUnsupportedFeature);
  const detail = list.length > 0 ? ` (${list.join(', ')})` : '';
  return `Uses Kotlin feature outside Epik local subset${detail} — executed via JetBrains JVM API.`;
}
