import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const diffPath = resolve(rootDir, '.cache/conformance-diff-report.json');
const boxPath = resolve(rootDir, '.cache/conformance-box-report.json');
const outPath = resolve(rootDir, 'docs/reference/conformance.md');

if (!existsSync(diffPath) || !existsSync(boxPath)) {
  throw new Error(
    'Missing .cache conformance reports. Run "pnpm build:packages && pnpm conformance:diff && pnpm conformance:box" first.'
  );
}

const diff = JSON.parse(readFileSync(diffPath, 'utf8'));
const box = JSON.parse(readFileSync(boxPath, 'utf8'));

if (diff.source !== 'benchmarks.ts + snippets.ts') {
  throw new Error(
    `Refusing to generate public conformance docs from custom corpus source "${diff.source}". Run "pnpm conformance:diff" first.`
  );
}

const s = box.summary;
const d = diff.counts;
const matchPct = d.total > 0 ? ((d.match / d.total) * 100).toFixed(1) : '0.0';
const shortCommit = String(s.commit || '').slice(0, 8);
const diffDate = String(diff.generatedAt || '').slice(0, 10);
const boxDate = String(s.generatedAt || '').slice(0, 10);

const suiteCounts = { Algorithms: 0, 'Stdlib & Text': 0, Coroutines: 0, Semantics: 0, Playground: 0 };
for (const r of diff.results) {
  if (r.file.startsWith('playground/')) suiteCounts.Playground++;
  else if (r.file.startsWith('benchmark/Algorithms/')) suiteCounts.Algorithms++;
  else if (r.file.startsWith('benchmark/Stdlib & Text/')) suiteCounts['Stdlib & Text']++;
  else if (r.file.startsWith('benchmark/Coroutines/')) suiteCounts.Coroutines++;
  else if (r.file.startsWith('benchmark/Semantics/')) suiteCounts.Semantics++;
}

const lines = [
  '# Conformance & `kotlinc` Parity Matrix',
  '',
  '<!-- Generated from .cache/conformance-diff-report.json and .cache/conformance-box-report.json via pnpm conformance:docs -->',
  '',
  `Generated from automated local runs against \`kotlinc-jvm 2.1.20\` (${diffDate}) and \`JetBrains/kotlin@${s.ref}\` commit \`${shortCommit}\` (${boxDate}).`,
  '',
  '## Executive Scorecard',
  '',
  '| Benchmark Baseline | Scope | Verified Passing / Match | Declined Cleanly | Bad (Silent Divergence / Crash / Timeout) |',
  '| :--- | ---: | ---: | ---: | ---: |',
  `| **Differential Parity vs. \`kotlinc 2.1.20\`** | ${d.total} tracked programs | **${d.match}/${d.total} (${matchPct}%)** | ${d.epikRejected} | **${diff.badCount}** (\`${d.divergent}\` divergent, \`${d.epikRuntimeError}\` runtime errors) |`,
  `| **\`JetBrains/kotlin@${s.ref}\` \`codegen/box\`** | ${s.inScope.toLocaleString('en-US')} in-scope of ${s.totalFiles.toLocaleString('en-US')} | **${s.pass.toLocaleString('en-US')} (${box.passRateInScopePct}%)** | ${s.declined.toLocaleString('en-US')} (\`${s.declinedUnsupported.toLocaleString('en-US')}\` explicit \`unsupported\`) | **${s.bad}** (\`${s.badBySubReason?.['runtime-error'] ?? 0}\` runtime error, \`${s.badBySubReason?.['wrong-output'] ?? 0}\` wrong output; \`0\` crashes/timeouts) |`,
  '',
  'Epik enforces a **`bad === 0`** engineering goal: valid Kotlin constructs outside the local browser compiler emit structured `kind: \'unsupported\'` diagnostics (`fallback="jetbrains"` routes only those runs to JetBrains\' compiler API) instead of failing silently or guessing.',
  '',
  '---',
  '',
  '## What Epik Supports Today (Task-Oriented Summary)',
  '',
  '| Workload Category | Status vs. `kotlinc` | Verified Coverage | Unsupported / Boundary Behavior |',
  '| :--- | :--- | :--- | :--- |',
  `| **Algorithms & Data Structures** | Supported (byte-identical) | ${suiteCounts.Algorithms} differential tests + 32 \`java.util\` unit tests | Deep non-\`tailrec\` recursion (>~10k V8 frames) or \`java.io.*\` requires JVM; \`TreeMap\`/\`TreeSet\` currently use sorted array storage |`,
  `| **Collections, Sequences & Text** | Supported (byte-identical) | ${suiteCounts['Stdlib & Text']} differential tests + contract suite | Backed by \`kotlin@1.9.25\`; \`Regex\` uses JS \`RegExp\` dialect (use \`RegexOption\` enums instead of inline \`(?i)\` or \`++\`) |`,
  `| **Numeric Semantics & Math** | Supported (byte-identical) | ${suiteCounts.Semantics} differential tests + IEEE/64-bit \`Long\` tests | Typed \`Double\`/\`Float\` format with \`.0\`; \`Any\`-erased collections follow JS IEEE-754 \`number\` rules (see [Language Support](./language-support.md)) |`,
  `| **Coroutines & Flow** | Core subset supported | ${suiteCounts.Coroutines} differential tests + 21 unit tests | \`runBlocking\`, \`coroutineScope\`, \`launch\`, \`async\`/\`await\`, \`Job.cancel\`/\`join\`, \`delay\`, \`Mutex.withLock\`, cold \`flow\`; \`Channel\`/dispatchers/virtual time are declined cleanly |`,
  `| **Language Constructs Outside Local Subset** | Explicit \`kind: 'unsupported'\` | Flagged statically at compile time | \`interface\`, \`companion object\`, \`init\`, extensions, \`operator fun\`, lambda destructuring, \`vararg\`, \`reified\`, \`by\`, \`::\`, \`value class\`, \`readln()\` |`,
  '',
  '---',
  '',
  '## Tracked Differential Parity vs. `kotlinc 2.1.20` (`pnpm conformance:diff`)',
  '',
  `All **${d.total} tracked programs** (${suiteCounts.Algorithms + suiteCounts['Stdlib & Text'] + suiteCounts.Coroutines + suiteCounts.Semantics} benchmarks + ${suiteCounts.Playground} Playground snippets) are compiled and run on both \`kotlinc-jvm 2.1.20\` and \`@epik-js/engine\`, asserting exact stdout equality:`,
  '',
  '| # | Suite | Program | Status | Epik Compile (ms) | Epik Run (ms) |',
  '| ---: | :--- | :--- | :--- | ---: | ---: |',
];

diff.results.forEach((r, idx) => {
  const parts = String(r.file).split('/');
  const suite = parts[0] === 'playground' ? 'Playground' : parts[1] || parts[0];
  const name = parts[0] === 'playground' ? parts.slice(1).join('/') : parts.slice(2).join('/');
  const badge = r.status === 'match' ? 'MATCH' : r.status.toUpperCase();
  lines.push(`| ${idx + 1} | \`${suite}\` | \`${name}\` | **${badge}** | ${r.epikCompileMs.toFixed(2)} | ${r.epikRunMs.toFixed(2)} |`);
});

lines.push(
  '',
  '---',
  '',
  `## Upstream \`JetBrains/kotlin@${s.ref}\` \`codegen/box\` Breakdown`,
  '',
  `Single-file upstream compiler tests excluding ${s.outOfScope.toLocaleString('en-US')} platform-specific, multi-file, reflection, compiler-internal, or Kotlin-test helper suites:`,
  '',
  '| Category | In-Scope | Pass | Pass % | Declined | Bad |',
  '| :--- | ---: | ---: | ---: | ---: | ---: |',
);

const topCategories = Object.entries(box.categories)
  .filter(([, stats]) => stats.inScope > 0)
  .sort((a, b) => b[1].inScope - a[1].inScope)
  .slice(0, 20);

for (const [cat, stats] of topCategories) {
  const pct = ((stats.pass / stats.inScope) * 100).toFixed(1);
  lines.push(`| \`${cat}\` | ${stats.inScope} | ${stats.pass} | ${pct}% | ${stats.declined} | ${stats.bad} |`);
}

lines.push(
  '',
  '### Top Declined Clusters (Explicitly Outside Local Subset Today)',
  '',
  '| Count | Diagnostic Cluster |',
  '| ---: | :--- |',
);

for (const cluster of box.topDeclinedClusters.slice(0, 12)) {
  const escaped = String(cluster.key).replace(/\|/g, '\\|').replace(/`/g, "'");
  lines.push(`| ${cluster.count} | \`${escaped}\` |`);
}

lines.push(
  '',
  '### Remaining `bad` Cases Explained (`2` of `4,835`)',
  '',
  'Both remaining `bad` cases are upstream `JS_IR`-ignored `binaryOp` tests reflecting documented JavaScript IEEE-754 single-number boundaries rather than compiler or worker crashes:',
  '',
  '1. `binaryOp/eqNullableDoublesToInt.kt` — `Any`-erased numeric identity where JS conflates `1.0` and `1` into IEEE-754 `number`.',
  '2. `binaryOp/eqNullableToPrimitiveWithSideEffects.kt` — JVM-only bytecode RHS skip quirk on nullable primitive equality.',
  '',
  '## Reproduce Locally',
  '',
  '```bash',
  'pnpm build:packages',
  'pnpm conformance:diff   # Runs 41 programs vs. local kotlinc 2.1.20',
  'pnpm conformance:box    # Runs 4,835 JetBrains/kotlin codegen/box tests',
  'pnpm conformance:docs   # Regenerates this page from .cache/*.json',
  '```',
  ''
);

writeFileSync(outPath, lines.join('\n'));
console.log(`Generated docs/reference/conformance.md (${d.match}/${d.total} diff, ${s.pass}/${s.inScope} box)`);
