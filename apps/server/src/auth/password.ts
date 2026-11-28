import bcrypt from 'bcryptjs';

const PBKDF2_PREFIX = 'pbkdf2:sha256:';

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function fromHex(hex: string): Uint8Array | null {
  if (hex.length === 0 || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i]! ^ b[i]!;
  }
  return diff === 0;
}

async function derivePbkdf2(
  secret: string,
  salt: Uint8Array,
  iterations: number,
): Promise<Uint8Array> {
  const subtle = globalThis.crypto.subtle;
  const keyMaterial = await subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const saltBuf = new Uint8Array(salt).buffer;
  const bits = await subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: saltBuf, iterations },
    keyMaterial,
    256,
  );
  return new Uint8Array(bits);
}

/**
 * Web Crypto PBKDF2-SHA256 hash — runs in < 1 ms CPU on Cloudflare Workers
 * without hitting the 10 ms Free Tier CPU limit.
 */
export async function hashPassphrase(passphrase: string, iterations = 100_000): Promise<string> {
  const salt = new Uint8Array(16);
  globalThis.crypto.getRandomValues(salt);
  const derived = await derivePbkdf2(passphrase, salt, iterations);
  return `${PBKDF2_PREFIX}${iterations}:${toHex(salt)}:${toHex(derived)}`;
}

export async function hashPassword(password: string, rounds = 12): Promise<string> {
  return bcrypt.hash(password, rounds);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  try {
    if (hash.startsWith(PBKDF2_PREFIX)) {
      const rest = hash.slice(PBKDF2_PREFIX.length);
      const parts = rest.split(':');
      if (parts.length !== 3) return false;
      const iterations = Number(parts[0]);
      const salt = fromHex(parts[1] ?? '');
      const expected = fromHex(parts[2] ?? '');
      if (!Number.isInteger(iterations) || iterations < 1000 || !salt || !expected) {
        return false;
      }
      const actual = await derivePbkdf2(password, salt, iterations);
      return constantTimeEqual(actual, expected);
    }

    return await bcrypt.compare(password, hash);
  } catch {
    return false;
  }
}
