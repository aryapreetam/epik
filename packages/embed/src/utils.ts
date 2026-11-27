/**
 * Strips common leading whitespace and outer blank lines from inline HTML/Markdown snippets.
 */
export function dedentCode(raw: string): string {
  const normalized = raw.replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');

  while (lines.length > 0 && lines[0].trim() === '') {
    lines.shift();
  }
  while (lines.length > 0 && lines[lines.length - 1].trim() === '') {
    lines.pop();
  }

  let minIndent = Number.POSITIVE_INFINITY;
  for (const line of lines) {
    if (line.trim() === '') continue;
    const match = /^[ \t]*/.exec(line);
    const indent = match ? match[0].length : 0;
    if (indent < minIndent) minIndent = indent;
  }

  if (!Number.isFinite(minIndent) || minIndent === 0) {
    return lines.join('\n');
  }
  return lines.map((line) => line.slice(minIndent)).join('\n');
}

/**
 * Encodes Kotlin source into a URL-safe base64url hash payload compatible with the Epik Playground (`#code=...`).
 */
export function encodeShareHash(code: string): string {
  const bytes = new TextEncoder().encode(code);
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  const base64 = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  return `#code=${base64}`;
}
