import { describe, expect, it } from 'vitest';
import { executeKotlin } from '@epik-js/engine';
import { SNIPPETS } from './snippets.ts';

describe('Playground preset snippets', () => {
  for (const snippet of SNIPPETS) {
    it(`compiles and executes preset "${snippet.id}" without errors`, async () => {
      const result = await executeKotlin(snippet.code);
      expect(result.error).toBeUndefined();
      expect(result.success).toBe(true);
      expect(result.output.trim().length).toBeGreaterThan(0);
    });
  }
});
