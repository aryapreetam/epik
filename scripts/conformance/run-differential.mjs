import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import { dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';

const execFileAsync = promisify(execFile);
const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const kotlincCacheDir = resolve(rootDir, '.cache/kotlinc');
const jarCacheDir = resolve(rootDir, '.cache/diff-jars');
const KOTLIN_VERSION = '2.1.20';
const COROUTINES_VERSION = '1.7.3';

function parseArgs(argv) {
  const opts = {
    dir: null,
    filter: null,
    concurrency: 4,
    out: resolve(rootDir, '.cache/conformance-diff-report.json'),
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--dir' && argv[i + 1]) opts.dir = resolve(process.cwd(), argv[++i]);
    else if (arg === '--filter' && argv[i + 1]) opts.filter = argv[++i];
    else if (arg === '--concurrency' && argv[i + 1]) opts.concurrency = Math.max(1, Number(argv[++i]));
    else if (arg === '--out' && argv[i + 1]) opts.out = resolve(rootDir, argv[++i]);
  }
  return opts;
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

async function importTsModule(absPath) {
  const source = readFileSync(absPath, 'utf8');
  const transpiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  });
  const encoded = Buffer.from(transpiled.outputText, 'utf8').toString('base64');
  return import(`data:text/javascript;base64,${encoded}`);
}

async function collectRepoPrograms() {
  const items = [];
  const { benchmarks } = await importTsModule(resolve(rootDir, 'packages/engine/src/compiler/benchmarks.ts'));
  for (const b of benchmarks) {
    items.push({
      name: `benchmark/${b.suite}/${b.name}`,
      source: b.code,
    });
  }
  const { SNIPPETS } = await importTsModule(resolve(rootDir, 'apps/playground/src/snippets.ts'));
  for (const s of SNIPPETS) {
    items.push({
      name: `playground/${s.id}`,
      source: s.code,
    });
  }
  return items;
}

function ensureKotlincToolchain() {
  const libsDir = resolve(kotlincCacheDir, 'libs');
  mkdirSync(libsDir, { recursive: true });

  const coroutinesJar = resolve(libsDir, `kotlinx-coroutines-core-jvm-${COROUTINES_VERSION}.jar`);
  if (!existsSync(coroutinesJar)) {
    console.log(`Downloading kotlinx-coroutines-core-jvm-${COROUTINES_VERSION}.jar...`);
    execFileSync(
      'curl',
      [
        '-fsSL',
        `https://repo1.maven.org/maven2/org/jetbrains/kotlinx/kotlinx-coroutines-core-jvm/${COROUTINES_VERSION}/kotlinx-coroutines-core-jvm-${COROUTINES_VERSION}.jar`,
        '-o',
        coroutinesJar,
      ],
      { stdio: 'inherit' }
    );
  }

  let kotlincBin = process.env.KOTLINC_BIN || '';
  if (!kotlincBin) {
    try {
      kotlincBin = execFileSync('which', ['kotlinc'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    } catch {
      kotlincBin = '';
    }
  }
  if (!kotlincBin) {
    const cachedBin = resolve(kotlincCacheDir, 'kotlinc/bin/kotlinc');
    if (!existsSync(cachedBin)) {
      const zipPath = resolve(kotlincCacheDir, `kotlin-compiler-${KOTLIN_VERSION}.zip`);
      console.log(`Downloading official JetBrains kotlin-compiler-${KOTLIN_VERSION}.zip into .cache/kotlinc/...`);
      execFileSync(
        'curl',
        ['-fsSL', `https://github.com/JetBrains/kotlin/releases/download/v${KOTLIN_VERSION}/kotlin-compiler-${KOTLIN_VERSION}.zip`, '-o', zipPath],
        { stdio: 'inherit' }
      );
      execFileSync('unzip', ['-q', '-o', zipPath, '-d', kotlincCacheDir], { stdio: 'inherit' });
    }
    kotlincBin = cachedBin;
  }

  const versionOut = execFileSync(kotlincBin, ['-version'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  return { kotlincBin, coroutinesJar, version: versionOut };
}

async function runWithKotlinc(source, toolchain) {
  mkdirSync(jarCacheDir, { recursive: true });
  const hash = createHash('sha256').update(`${toolchain.version}\n${source}`).digest('hex').slice(0, 16);
  const ktPath = resolve(jarCacheDir, `${hash}.kt`);
  const jarPath = resolve(jarCacheDir, `${hash}.jar`);
  const needsCoroutines = /kotlinx\.coroutines/.test(source);

  if (!existsSync(jarPath)) {
    writeFileSync(ktPath, source);
    const compileArgs = [ktPath, '-include-runtime', '-d', jarPath];
    if (needsCoroutines) {
      compileArgs.push('-cp', toolchain.coroutinesJar);
    }
    try {
      await execFileAsync(toolchain.kotlincBin, compileArgs, { timeout: 30_000 });
    } catch (err) {
      return {
        success: false,
        stage: 'compile',
        stdout: '',
        error: (err.stderr || err.message || String(err)).trim(),
      };
    }
  }

  try {
    const manifest = (await execFileAsync('unzip', ['-p', jarPath, 'META-INF/MANIFEST.MF'])).stdout;
    const mainClassMatch = /^Main-Class:\s*(\S+)/m.exec(manifest);
    const mainClass = mainClassMatch?.[1];
    const cp = needsCoroutines ? `${jarPath}:${toolchain.coroutinesJar}` : jarPath;
    const javaArgs = mainClass ? ['-cp', cp, mainClass] : ['-jar', jarPath];
    const { stdout } = await execFileAsync('java', javaArgs, { timeout: 10_000 });
    return { success: true, stage: 'run', stdout: stdout.replace(/\r\n/g, '\n'), error: '' };
  } catch (err) {
    return {
      success: false,
      stage: 'runtime',
      stdout: (err.stdout || '').replace(/\r\n/g, '\n'),
      error: (err.stderr || err.message || String(err)).trim(),
    };
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const engineBundle = resolve(rootDir, 'packages/engine/dist/index.js');
  if (!existsSync(engineBundle)) {
    throw new Error('packages/engine/dist/index.js not found. Run "pnpm build:packages" first.');
  }

  const { compileKotlin, executeKotlin } = await import(pathToFileURL(engineBundle).href);
  const toolchain = ensureKotlincToolchain();

  let entries;
  let sourceLabel;
  if (opts.dir) {
    if (!existsSync(opts.dir)) {
      throw new Error(`Corpus directory not found: ${opts.dir}`);
    }
    entries = collectKtFiles(opts.dir)
      .sort()
      .map((f) => ({ name: relative(opts.dir, f).split(sep).join('/'), source: readFileSync(f, 'utf8') }));
    sourceLabel = relative(rootDir, opts.dir) || '.';
  } else {
    entries = await collectRepoPrograms();
    sourceLabel = 'benchmarks.ts + snippets.ts';
  }

  if (opts.filter) {
    entries = entries.filter((e) => e.name.includes(opts.filter));
  }

  console.log(`Running differential parity (${entries.length} programs from ${sourceLabel}) against local kotlinc...`);
  const results = new Array(entries.length);
  let cursor = 0;

  async function workerLoop() {
    while (true) {
      const idx = cursor++;
      if (idx >= entries.length) break;
      const entry = entries[idx];
      const kotlinRes = await runWithKotlinc(entry.source, toolchain);
      const compiled = compileKotlin(entry.source);
      const compileErrors = compiled.diagnostics.filter((d) => d.severity === 'error');
      const epikRes = await executeKotlin(entry.source, { timeoutMs: 2500 });

      let status;
      let detail = '';
      if (!kotlinRes.success) {
        status = 'kotlinc-error';
        detail = kotlinRes.error.slice(0, 200);
      } else if (compileErrors.length > 0 || !compiled.javascript) {
        status = 'epik-rejected';
        detail = compileErrors[0]?.message ?? epikRes.error ?? 'Compile error';
      } else if (!epikRes.success) {
        status = 'epik-runtime-error';
        detail = epikRes.error ?? 'Runtime error';
      } else if (epikRes.output.replace(/\r\n/g, '\n') === kotlinRes.stdout) {
        status = 'match';
      } else {
        status = 'divergent';
        detail = `kotlinc=${JSON.stringify(kotlinRes.stdout)} vs epik=${JSON.stringify(epikRes.output)}`;
      }

      results[idx] = {
        file: entry.name,
        status,
        detail,
        kotlincStdout: kotlinRes.stdout,
        epikStdout: epikRes.output,
        epikCompileMs: Number(epikRes.compileTimeMs.toFixed(2)),
        epikRunMs: Number(epikRes.runTimeMs.toFixed(2)),
      };
    }
  }

  const startedAt = performance.now();
  await Promise.all(Array.from({ length: Math.min(opts.concurrency, entries.length) }, () => workerLoop()));
  const elapsedSec = Number(((performance.now() - startedAt) / 1000).toFixed(1));

  const counts = {
    total: results.length,
    match: results.filter((r) => r.status === 'match').length,
    divergent: results.filter((r) => r.status === 'divergent').length,
    epikRuntimeError: results.filter((r) => r.status === 'epik-runtime-error').length,
    epikRejected: results.filter((r) => r.status === 'epik-rejected').length,
    kotlincError: results.filter((r) => r.status === 'kotlinc-error').length,
  };

  const report = {
    generatedAt: new Date().toISOString(),
    source: sourceLabel,
    kotlinc: toolchain.kotlincBin,
    elapsedSeconds: elapsedSec,
    counts,
    badCount: counts.divergent + counts.epikRuntimeError,
    results,
  };

  mkdirSync(dirname(opts.out), { recursive: true });
  writeFileSync(opts.out, JSON.stringify(report, null, 2));

  console.log(`\n=== Differential Parity vs. Local kotlinc (${elapsedSec}s) ===`);
  for (const r of results) {
    const tag =
      r.status === 'match'
        ? 'MATCH     '
        : r.status === 'divergent'
          ? 'DIVERGENT '
          : r.status === 'epik-runtime-error'
            ? 'RUNTIME!  '
            : r.status === 'epik-rejected'
              ? 'REJECTED  '
              : 'KOTLINC!  ';
    console.log(`  [${tag}] ${r.file}${r.detail ? ` — ${r.detail}` : ''}`);
  }

  console.log(
    `\nSummary: ${counts.match}/${counts.total} MATCH | ${counts.divergent} DIVERGENT (BAD) | ${counts.epikRuntimeError} RUNTIME-ERROR (BAD) | ${counts.epikRejected} REJECTED | ${counts.kotlincError} KOTLINC-ERROR`
  );
  console.log(`Full JSON report written to: ${relative(rootDir, opts.out)}`);

  if (counts.kotlincError > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
