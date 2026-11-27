import { describe, expect, it } from 'vitest';
import { decodeCodeFromHash, encodeCodeToHash } from './share.ts';

describe('Playground #code= share codec', () => {
  it('round-trips arbitrary UTF-8 Kotlin source losslessly', () => {
    const sample = 'fun main() {\n  println("Hello Epik — नमस्ते 🚀")\n}';
    const hash = encodeCodeToHash(sample);
    expect(hash.startsWith('#code=')).toBe(true);
    expect(decodeCodeFromHash(hash)).toBe(sample);
  });

  it('returns null for missing or malformed hashes', () => {
    expect(decodeCodeFromHash('')).toBeNull();
    expect(decodeCodeFromHash('#other=123')).toBeNull();
    expect(decodeCodeFromHash('#code=!!!not-base64!!!')).toBeNull();
  });
});
