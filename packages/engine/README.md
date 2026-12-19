# `@epik-js/engine`

Client-side Kotlin compiler, scoped semantic analyzer, Web Worker execution pool, and optional JetBrains API fallback runner with zero backend or UI dependencies.

## Subpath Exports

| Import | Purpose | Includes Kotlin Runtime? |
| :--- | :--- | :--- |
| `@epik-js/engine` | `compileKotlin`, `executeKotlin`, `analyzeKotlin`, runners | Yes (`kotlin@1.9.25`, `kotlinx-coroutines-core@1.7.3`) |
| `@epik-js/engine/analyzer` | Lexer, parser, and semantic checker for editors | No (`143.3 KB` raw / `34.3 KB` gzip) |
| `@epik-js/engine/runner` | `EpikRunner` worker pool, `ApiRunner`, `RunnerAdapter` | No (`14.3 KB` raw / `4.4 KB` gzip) |
| `@epik-js/engine/worker` | `registerEpikWorker()` handler for dedicated workers | Yes |

## Quick Start

```ts
import { executeKotlin, analyzeKotlin } from '@epik-js/engine';

const analysis = analyzeKotlin('val n: Int = "oops"');
console.log(analysis.diagnostics);

const result = await executeKotlin(`
  fun main() {
    println((1..5).map { it * it })
  }
`);
console.log(result.output); // "[1, 4, 9, 16, 25]\n"
```

For browser UIs, load `@epik-js/engine/analyzer` and `@epik-js/engine/runner` on the main thread and run `@epik-js/engine/worker` inside a Web Worker.

## License

Apache-2.0. See root [LICENSE](https://github.com/aryapreetam/epik/blob/main/LICENSE) and [THIRD_PARTY_NOTICES.md](https://github.com/aryapreetam/epik/blob/main/THIRD_PARTY_NOTICES.md).
