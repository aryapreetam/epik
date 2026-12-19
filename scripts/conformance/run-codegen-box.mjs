import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { cpus } from 'node:os';
import { dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const cacheDir = resolve(rootDir, '.cache/kotlin-codegen-box');
const boxRoot = resolve(cacheDir, 'compiler/testData/codegen/box');
const workerScript = resolve(rootDir, 'scripts/conformance/box-worker.mjs');
const DEFAULT_REF = 'v2.1.20';

function parseArgs(argv) {
  const opts = {
    ref: DEFAULT_REF,
    category: null,
    limit: 0,
    maxBad: null,
    workers: Math.max(2, Math.min(8, cpus().length - 1)),
    timeoutMs: 400,
    out: resolve(rootDir, '.cache/conformance-box-report.json'),
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--') continue;
    if (arg === '--ref' && argv[i + 1]) opts.ref = argv[++i];
    else if (arg === '--category' && argv[i + 1]) opts.category = argv[++i];
    else if (arg === '--limit' && argv[i + 1]) opts.limit = Number(argv[++i]);
    else if (arg === '--max-bad' && argv[i + 1]) opts.maxBad = Number(argv[++i]);
    else if (arg === '--workers' && argv[i + 1]) opts.workers = Math.max(1, Number(argv[++i]));
    else if (arg === '--timeout' && argv[i + 1]) opts.timeoutMs = Math.max(50, Number(argv[++i]));
    else if (arg === '--out' && argv[i + 1]) opts.out = resolve(rootDir, argv[++i]);
  }
  return opts;
}

function ensureCheckout(ref) {
  if (!existsSync(resolve(cacheDir, '.git'))) {
    mkdirSync(dirname(cacheDir), { recursive: true });
    console.log(`Sparse-checking out JetBrains/kotlin@${ref} (compiler/testData/codegen/box)...`);
    execFileSync(
      'git',
      ['clone', '--depth', '1', '--branch', ref, '--filter=blob:none', '--sparse', 'https://github.com/JetBrains/kotlin.git', cacheDir],
      { stdio: 'inherit' }
    );
    execFileSync('git', ['-C', cacheDir, 'sparse-checkout', 'set', 'compiler/testData/codegen/box'], {
      stdio: 'inherit',
    });
  }
  const commit = execFileSync('git', ['-C', cacheDir, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  return commit;
}

function collectKtFiles(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = resolve(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) collectKtFiles(full, out);
    else if (entry.endsWith('.kt')) out.push(full);
  }
  return out;
}

// Explicit platform, interop, bytecode-optimization, and multi-module directories
// outside Epik's single-file browser compiler scope.
const OUT_OF_SCOPE_CATEGORIES = new Map([
  // JVM interop / JDK / bytecode metadata
  ['javaInterop', 'jvm-interop'],
  ['javaFieldAndKotlinProperty', 'jvm-interop'],
  ['javaVisibility', 'jvm-interop'],
  ['jdk', 'jvm-only'],
  ['fullJdk', 'jvm-only'],
  ['jvm8', 'jvm-only'],
  ['jvmField', 'jvm-only'],
  ['jvmName', 'jvm-only'],
  ['jvmOverloads', 'jvm-only'],
  ['jvmPackageName', 'jvm-only'],
  ['jvmStatic', 'jvm-only'],
  ['platformTypes', 'jvm-interop'],
  ['polymorphicSignature', 'jvm-only'],
  ['synchronized', 'jvm-only'],
  ['volatile', 'jvm-only'],
  ['invokedynamic', 'jvm-only'],
  ['smap', 'jvm-bytecode'],
  ['multifileClasses', 'multi-file'],
  ['compileKotlinAgainstKotlin', 'multi-module'],
  ['sameFileInSourceAndDependencies', 'multi-module'],
  ['differentDependencyVersion', 'multi-module'],
  ['publishedApi', 'multi-module'],
  ['syntheticAccessors', 'jvm-bytecode'],
  ['syntheticExtensions', 'jvm-interop'],
  ['toArray', 'jvm-interop'],
  ['throws', 'jvm-interop'],
  ['fieldRename', 'jvm-bytecode'],
  ['parametersMetadata', 'jvm-bytecode'],
  ['typeMapping', 'jvm-bytecode'],
  ['external', 'platform-interop'],
  // Reflection / annotations / serialization / script / multiplatform / JS / Wasm
  ['reflection', 'reflection'],
  ['kclass', 'reflection'],
  ['ktype', 'reflection'],
  ['classLiteral', 'reflection'],
  ['annotations', 'annotations'],
  ['serialization', 'compiler-plugin'],
  ['script', 'script-repl'],
  ['multiplatform', 'multiplatform'],
  ['js', 'js-platform-only'],
  ['klib', 'multi-module'],
  ['wasm-new-exception-handling', 'wasm-platform-only'],
  // Compiler IR / backend optimization internal tests
  ['ir', 'compiler-internals'],
  ['involvesIrInterpreter', 'compiler-internals'],
  ['contextParameters', 'experimental-language'],
  ['contracts', 'experimental-language'],
  ['diagnostics', 'compiler-internals'],
  ['bce', 'jvm-bytecode'],
  ['boxingOptimization', 'jvm-bytecode'],
  ['checkcastOptimization', 'jvm-bytecode'],
  ['deadCodeElimination', 'jvm-bytecode'],
  ['devirtualization', 'jvm-bytecode'],
  ['directInvokeOptimization', 'jvm-bytecode'],
  ['escapeAnalysis', 'jvm-bytecode'],
  ['localEscapeAnalysis', 'jvm-bytecode'],
  ['lazyCodegen', 'jvm-bytecode'],
  ['lower', 'compiler-internals'],
  ['mangling', 'jvm-bytecode'],
  ['nullCheckOptimization', 'jvm-bytecode'],
  ['optimizations', 'jvm-bytecode'],
  ['size', 'jvm-bytecode'],
  ['storeStackBeforeInline', 'jvm-bytecode'],
  ['fir', 'compiler-internals'],
]);

function classifyScope(category, source) {
  if (OUT_OF_SCOPE_CATEGORIES.has(category)) {
    return OUT_OF_SCOPE_CATEGORIES.get(category);
  }
  const fileDirectives = source.match(/^\/\/\s*FILE:\s*(.+)$/gm) ?? [];
  if (fileDirectives.length > 1) return 'multi-file';
  if (fileDirectives.some((line) => /\.(java|js|mjs|c|def|h)\s*$/i.test(line))) return 'platform-interop';
  if (/^\/\/\s*MODULE:/m.test(source)) return 'multi-module';
  if (/^\/\/\s*TARGET_BACKEND:\s*(JVM|JVM_IR|NATIVE|WASM|JS_IR)\b/m.test(source)) return 'platform-specific-backend';
  if (/^\/\/\s*(WITH_REFLECT|FULL_JDK|JVM_TARGET|JS_MODULE_KIND|TARGET_API_MODE)\b/m.test(source)) return 'platform-directive';
  if (/^import\s+helpers\./m.test(source) || /^\/\/\s*WITH_COROUTINES\b/m.test(source)) return 'coroutine-compiler-helpers';
  if (/^import\s+(kotlin\.reflect|kotlin\.js|kotlin\.wasm|java\.(lang\.reflect|io|nio|net|time|util\.concurrent))\b/m.test(source)) {
    return 'platform-import';
  }
  if (!/\bfun\s+box\s*\(/.test(source)) return 'no-box-entrypoint';
  return null;
}

const KOTLIN_TEST_SHIM = `
fun assertEquals(expected: Any?, actual: Any?, message: String? = null) {
  if (expected != actual) throw IllegalStateException((message ?: "assertEquals failed") + ": expected=" + expected + ", actual=" + actual)
}
fun assertNotEquals(illegal: Any?, actual: Any?, message: String? = null) {
  if (illegal == actual) throw IllegalStateException((message ?: "assertNotEquals failed") + ": actual=" + actual)
}
fun assertTrue(actual: Boolean, message: String? = null) {
  if (!actual) throw IllegalStateException(message ?: "assertTrue failed")
}
fun assertFalse(actual: Boolean, message: String? = null) {
  if (actual) throw IllegalStateException(message ?: "assertFalse failed")
}
fun assertNull(actual: Any?, message: String? = null) {
  if (actual != null) throw IllegalStateException((message ?: "assertNull failed") + ": actual=" + actual)
}
fun assertNotNull(actual: Any?, message: String? = null) {
  if (actual == null) throw IllegalStateException(message ?: "assertNotNull failed")
}
fun fail(message: String? = null): Nothing {
  throw IllegalStateException(message ?: "fail()")
}
`;

function wrapBoxSource(source) {
  let wrapped = source;
  if (/^import\s+kotlin\.test\b/m.test(source) && !/\bfun\s+assertEquals\b/.test(source)) {
    wrapped = `${KOTLIN_TEST_SHIM}\n${wrapped}`;
  }
  if (!/\bfun\s+main\s*\(/.test(source)) {
    wrapped = `${wrapped}\n\nfun main() {\n  println("\\n__EPIK_BOX_RESULT__=" + box())\n}\n`;
  } else {
    wrapped = `${wrapped}\n\nprintln("\\n__EPIK_BOX_RESULT__=" + box())\n`;
  }
  return wrapped;
}

function normalizeDiagnosticCluster(detail) {
  return String(detail || 'unknown')
    .replace(/'[^']+'/g, "'<id>'")
    .replace(/"[^"]+"/g, '"<str>"')
    .replace(/\b\d+\b/g, '<n>')
    .slice(0, 96);
}

async function createReadyWorker() {
  const worker = new Worker(workerScript);
  await new Promise((resolveReady, rejectReady) => {
    const onMsg = (msg) => {
      if (msg?.type === 'ready') {
        worker.off('message', onMsg);
        worker.off('error', onErr);
        resolveReady();
      }
    };
    const onErr = (err) => {
      worker.off('message', onMsg);
      worker.off('error', onErr);
      rejectReady(err);
    };
    worker.on('message', onMsg);
    worker.on('error', onErr);
  });
  return worker;
}

async function runPool(tasks, workerCount, timeoutMs) {
  const results = new Array(tasks.length);
  let nextIndex = 0;

  async function spawnWorkerSlot() {
    let worker = await createReadyWorker();
    const hardTimeoutMs = timeoutMs + 800;

    while (true) {
      const idx = nextIndex++;
      if (idx >= tasks.length) break;
      const task = tasks[idx];

      const outcome = await new Promise((resolveTask) => {
        let settled = false;
        const timer = setTimeout(async () => {
          if (settled) return;
          settled = true;
          try {
            await worker.terminate();
          } catch {
            // ignore termination race
          }
          worker = await createReadyWorker();
          resolveTask({
            id: task.id,
            bucket: 'bad',
            subReason: 'hard-timeout',
            detail: `Hard worker timeout after ${hardTimeoutMs}ms`,
            elapsedMs: hardTimeoutMs,
          });
        }, hardTimeoutMs);

        const onMessage = (msg) => {
          if (msg.id !== task.id || settled) return;
          settled = true;
          clearTimeout(timer);
          worker.off('message', onMessage);
          worker.off('error', onError);
          resolveTask(msg);
        };

        const onError = async (err) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          worker.off('message', onMessage);
          worker.off('error', onError);
          try {
            await worker.terminate();
          } catch {
            // ignore
          }
          worker = await createReadyWorker();
          resolveTask({
            id: task.id,
            bucket: 'bad',
            subReason: 'worker-crash',
            detail: err instanceof Error ? err.message : String(err),
            elapsedMs: 0,
          });
        };

        worker.on('message', onMessage);
        worker.on('error', onError);
        worker.postMessage({ id: task.id, source: task.source, timeoutMs });
      });

      results[idx] = outcome;
    }

    await worker.terminate();
  }

  await Promise.all(Array.from({ length: workerCount }, () => spawnWorkerSlot()));
  return results;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const engineBundle = resolve(rootDir, 'packages/engine/dist/index.js');
  if (!existsSync(engineBundle)) {
    throw new Error('packages/engine/dist/index.js not found. Run "pnpm build:packages" first.');
  }

  const commit = ensureCheckout(opts.ref);
  const scanDir = opts.category ? resolve(boxRoot, opts.category) : boxRoot;
  if (!existsSync(scanDir)) {
    throw new Error(`Category directory not found: ${scanDir}`);
  }

  const allFiles = collectKtFiles(scanDir).sort();
  const outOfScopeByReason = {};
  const categoryStats = {};
  const inScopeTasks = [];

  const ensureCat = (cat) => {
    categoryStats[cat] ??= { total: 0, inScope: 0, outOfScope: 0, pass: 0, declined: 0, bad: 0 };
    return categoryStats[cat];
  };

  for (const file of allFiles) {
    const rel = relative(boxRoot, file).split(sep).join('/');
    const category = rel.split('/')[0];
    const source = readFileSync(file, 'utf8');
    const cat = ensureCat(category);
    cat.total++;

    const excludeReason = classifyScope(category, source);
    if (excludeReason) {
      cat.outOfScope++;
      outOfScopeByReason[excludeReason] = (outOfScopeByReason[excludeReason] ?? 0) + 1;
      continue;
    }

    cat.inScope++;
    inScopeTasks.push({
      id: inScopeTasks.length,
      rel,
      category,
      source: wrapBoxSource(source),
    });

    if (opts.limit > 0 && inScopeTasks.length >= opts.limit) break;
  }

  const startedAt = performance.now();
  console.log(
    `Running ${inScopeTasks.length} in-scope codegen/box tests (${allFiles.length} total, ${allFiles.length - inScopeTasks.length} out-of-scope) across ${opts.workers} workers...`
  );

  const outcomes = await runPool(inScopeTasks, opts.workers, opts.timeoutMs);
  const elapsedSec = ((performance.now() - startedAt) / 1000).toFixed(1);

  const summary = {
    ref: opts.ref,
    commit,
    generatedAt: new Date().toISOString(),
    elapsedSeconds: Number(elapsedSec),
    totalFiles: opts.limit > 0 ? inScopeTasks.length + Object.values(outOfScopeByReason).reduce((a, b) => a + b, 0) : allFiles.length,
    inScope: inScopeTasks.length,
    outOfScope: Object.values(outOfScopeByReason).reduce((a, b) => a + b, 0),
    pass: 0,
    declined: 0,
    declinedUnsupported: 0,
    compileRejected: 0,
    bad: 0,
    badBySubReason: {},
    outOfScopeByReason,
  };

  const declinedClusters = {};
  const badClusters = {};
  const badSamples = [];

  for (let i = 0; i < inScopeTasks.length; i++) {
    const task = inScopeTasks[i];
    const res = outcomes[i];
    const cat = ensureCat(task.category);
    if (res.bucket === 'pass') {
      summary.pass++;
      cat.pass++;
    } else if (res.bucket === 'declined') {
      summary.declined++;
      cat.declined++;
      if (res.subReason.startsWith('unsupported:')) summary.declinedUnsupported++;
      else summary.compileRejected++;
      const cluster = normalizeDiagnosticCluster(res.detail);
      declinedClusters[cluster] = (declinedClusters[cluster] ?? 0) + 1;
    } else {
      summary.bad++;
      cat.bad++;
      summary.badBySubReason[res.subReason] = (summary.badBySubReason[res.subReason] ?? 0) + 1;
      const cluster = `${res.subReason}: ${normalizeDiagnosticCluster(res.detail)}`;
      badClusters[cluster] = (badClusters[cluster] ?? 0) + 1;
      if (badSamples.length < 500) {
        badSamples.push({ file: task.rel, subReason: res.subReason, detail: res.detail });
      }
    }
  }

  const sortMap = (obj, topN = 25) =>
    Object.entries(obj)
      .sort((a, b) => b[1] - a[1])
      .slice(0, topN)
      .map(([key, count]) => ({ key, count }));

  const report = {
    summary,
    passRateInScopePct: summary.inScope > 0 ? Number(((summary.pass / summary.inScope) * 100).toFixed(2)) : 0,
    passRateTotalPct: summary.totalFiles > 0 ? Number(((summary.pass / summary.totalFiles) * 100).toFixed(2)) : 0,
    topDeclinedClusters: sortMap(declinedClusters, 30),
    topBadClusters: sortMap(badClusters, 30),
    badSamples,
    categories: categoryStats,
  };

  mkdirSync(dirname(opts.out), { recursive: true });
  writeFileSync(opts.out, JSON.stringify(report, null, 2));

  console.log(`\n=== JetBrains/kotlin@${opts.ref} (${commit.slice(0, 8)}) codegen/box Conformance ===`);
  console.log(`Elapsed        : ${elapsedSec}s`);
  console.log(`Total files    : ${summary.totalFiles}`);
  console.log(`Out-of-scope   : ${summary.outOfScope}`);
  console.log(`In-scope       : ${summary.inScope}`);
  console.log(`  PASS         : ${summary.pass} (${report.passRateInScopePct}% of in-scope, ${report.passRateTotalPct}% of total)`);
  console.log(`  DECLINED     : ${summary.declined} (explicit unsupported: ${summary.declinedUnsupported}, compile-rejected: ${summary.compileRejected})`);
  console.log(`  BAD          : ${summary.bad} (${JSON.stringify(summary.badBySubReason)})`);

  console.log('\nTop 15 Categories (by in-scope count):');
  const topCats = Object.entries(categoryStats)
    .filter(([, s]) => s.inScope > 0)
    .sort((a, b) => b[1].inScope - a[1].inScope)
    .slice(0, 15);
  for (const [name, s] of topCats) {
    const pct = ((s.pass / s.inScope) * 100).toFixed(1).padStart(5);
    console.log(`  ${name.padEnd(28)} inScope=${String(s.inScope).padStart(4)}  pass=${String(s.pass).padStart(4)} (${pct}%)  declined=${String(s.declined).padStart(4)}  bad=${String(s.bad).padStart(4)}`);
  }

  console.log('\nTop 10 Compile-Rejected / Declined Clusters:');
  for (const item of report.topDeclinedClusters.slice(0, 10)) {
    console.log(`  ${String(item.count).padStart(4)}  ${item.key}`);
  }

  console.log('\nTop 10 BAD (Silent Wrong Output / Runtime Crash / Timeout) Clusters:');
  for (const item of report.topBadClusters.slice(0, 10)) {
    console.log(`  ${String(item.count).padStart(4)}  ${item.key}`);
  }

  console.log(`\nFull JSON report written to: ${relative(rootDir, opts.out)}`);

  if (opts.maxBad !== null && summary.bad > opts.maxBad) {
    console.error(`Conformance regression: bad=${summary.bad} exceeds --max-bad=${opts.maxBad}`);
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
