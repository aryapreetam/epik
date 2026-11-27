const CODE_HASH_PREFIX = '#code=';

export function encodeCodeToHash(code: string): string {
  const bytes = new TextEncoder().encode(code);
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  const base64url = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  return `${CODE_HASH_PREFIX}${base64url}`;
}

export function decodeCodeFromHash(hash: string): string | null {
  if (!hash || !hash.startsWith(CODE_HASH_PREFIX)) return null;
  const payload = hash.slice(CODE_HASH_PREFIX.length).trim();
  if (!payload) return null;

  try {
    const padded = payload.replace(/-/g, '+').replace(/_/g, '/');
    const padLength = (4 - (padded.length % 4)) % 4;
    const binary = atob(padded + '='.repeat(padLength));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}
