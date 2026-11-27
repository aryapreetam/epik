import { describe, expect, it } from 'vitest';
import { executeKotlin } from './index.ts';
import { benchmarks } from './benchmarks.ts';

describe('Epik clean-room compiler execution benchmarks', () => {
  for (const benchmark of benchmarks) {
    it(`[${benchmark.suite}] ${benchmark.name}`, async () => {
      const result = await executeKotlin(benchmark.code);
      expect(result.error).toBeUndefined();
      expect(result.success).toBe(true);
      expect(result.output.trim()).toBe(benchmark.expected);
    });
  }
});
