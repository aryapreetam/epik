import { describe, expect, it } from 'vitest';
import { dedentCode, encodeShareHash } from './utils.ts';
import { resolveWorkerUrl } from './worker-loader.ts';

describe('@epik-js/embed utilities', () => {
  it('dedents indented inline HTML/Markdown Kotlin blocks cleanly', () => {
    const raw = `
        fun main() {
            println("hello")
        }
    `;
    expect(dedentCode(raw)).toBe('fun main() {\n    println("hello")\n}');
  });

  it('encodes UTF-8 Kotlin source into a URL-safe base64url hash', () => {
    const hash = encodeShareHash('fun main() { println("नमस्ते 🚀") }');
    expect(hash.startsWith('#code=')).toBe(true);
    const payload = hash.slice('#code='.length);
    expect(payload).not.toContain('+');
    expect(payload).not.toContain('/');
    expect(payload).not.toContain('=');
  });

  it('resolves explicit worker URL overrides cleanly', () => {
    expect(resolveWorkerUrl('https://cdn.example.com/epik/epik-worker.js')).toBe(
      'https://cdn.example.com/epik/epik-worker.js'
    );
  });
});
