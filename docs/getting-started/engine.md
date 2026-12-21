# Engine API (`@epik-js/engine`)

`@epik-js/engine` contains Epik's Kotlin compiler, semantic analyzer, `kotlin@1.9.25` + `kotlinx-coroutines-core@1.7.3` runtime bridge, Web Worker runner, and optional JetBrains remote API runner. It has no UI or DOM framework dependencies.

## Installation

```bash
npm install @epik-js/engine
```

!!! note "Pre-1.0 release (`0.0.x`)"
    `@epik-js/engine` is published on npm as a pre-1.0 package; minor API adjustments may happen before `1.0.0`. For zero-install web pages, use the `<epik-kotlin>` CDN bundle in the [Embed Widget Guide](./embed.md).

## Subpath Exports

Entry points are split so browser UIs do not bundle the Kotlin stdlib runtime onto the main thread:

| Subpath | Contents | Includes Kotlin Runtime? | Measured Built Size |
| :--- | :--- | :--- | :--- |
| `@epik-js/engine` | `compileKotlin`, `executeKotlin`, `analyzeKotlin`, runners, benchmarks | Yes (`dependencies`) | Full package entry (Node or Worker) |
| `@epik-js/engine/analyzer` | `analyzeKotlin`, `parseKotlin`, `tokenize`, AST & diagnostic types | No | 143.3 KB raw / 34.3 KB gzip |
| `@epik-js/engine/runner` | `EpikRunner`, `ApiRunner`, `RunnerAdapter`, types | No | 14.3 KB raw / 4.4 KB gzip |
| `@epik-js/engine/worker` | `registerEpikWorker` Web Worker handler | Yes | Bundled into worker target |

---

## Direct Execution (Node or Worker)

```ts
import { compileKotlin, executeKotlin } from '@epik-js/engine';

// 1. Inspect AST, symbol table, diagnostics, and emitted JS without running
const compiled = compileKotlin(`
  fun main() {
    val nums = listOf(1, 2, 3)
    println(nums.sum())
  }
`);
console.log(compiled.diagnostics); // []
console.log(compiled.javascript);  // Emitted JS targeting $R runtime

// 2. Compile and execute with optional stdin, streaming stdout, and a watchdog timeout
const result = await executeKotlin(
  `fun main() { repeat(3) { println("tick $it") } }`,
  {
    stdin: 'optional line 1\noptional line 2',
    timeoutMs: 2500,
    onStdout: (chunk) => process.stdout.write(chunk),
  }
);

console.log({
  success: result.success,
  output: result.output,
  compileTimeMs: result.compileTimeMs,
  runTimeMs: result.runTimeMs,
  totalTimeMs: result.totalTimeMs,
});
```

---

## Semantic Analysis Only (`@epik-js/engine/analyzer`)

Use the analyzer subpath on the main thread for editor diagnostics, type inspection, or static tooling:

```ts
import { analyzeKotlin } from '@epik-js/engine/analyzer';

const analysis = analyzeKotlin(`
fun main() {
  val count: Int = "not a number"
  count = 5
}
`);

for (const diag of analysis.diagnostics) {
  console.log(`${diag.line}:${diag.col} [${diag.severity}] ${diag.message}`);
}
// 3:20 [error] Type mismatch: inferred type is String but Int was expected
// 4:3  [error] Val cannot be reassigned
```

---

## Browser Web Worker Runner (`@epik-js/engine/runner`)

In browser apps, execute user code inside a Web Worker with a 2,500ms parent-thread termination watchdog and warm worker reuse:

```ts
import { EpikRunner, ApiRunner, RunnerAdapter } from '@epik-js/engine/runner';
// With Vite:
import EpikWorker from './epik.worker.ts?worker'; // file calls registerEpikWorker() from '@epik-js/engine/worker'

const localRunner = new EpikRunner({
  createWorker: () => new EpikWorker(),
  maxRunsBeforeRecycle: 100, // recycles isolate periodically to bound memory growth
});

// Reuses a persistent worker isolate across runs
const res = await localRunner.run('fun main() { println("Running locally") }', {
  timeoutMs: 2500,
  onStdout: (chunk) => console.log(chunk),
});

// One-off isolated worker (terminated immediately after completion)
const isolated = await localRunner.runIsolated('fun main() { println("Isolated") }');
```

### Opt-In JetBrains Remote Fallback

By default, `RunnerAdapter` runs strictly locally and makes no outbound network requests. To fall back to JetBrains' public Kotlin API only when local compilation reports an unsupported construct (`kind: 'unsupported'`, for example unsupported JVM APIs or reflection — regular syntax and type errors stay local), opt in explicitly:

```ts
const adapter = new RunnerAdapter({
  localRunner,
  remoteRunner: new ApiRunner(),
  defaultFallback: 'never',
});

// Local execution only
await adapter.run(code);

// Opt-in fallback for a single run
const result = await adapter.run(code, { fallback: 'jetbrains' });
if (result.fallbackUsed) {
  console.log('Executed via JetBrains remote API fallback');
}

// Explicit remote execution
await adapter.run(code, {}, 'api');
```

---

## Execution Guardrails

1. **Two-tier watchdog:** Generated loops call `$tick()` (checked every 1,024 iterations via bitmask sampling) for cooperative cancellation, backed by a parent-thread `worker.terminate()` timer capped at `2500ms`.
2. **Output limit:** `stdout` is capped at `1 MB` per execution.
3. **Request scoping:** Every worker message carries a unique `requestId` so stale async chunks are ignored after cancellation or worker recycling.
