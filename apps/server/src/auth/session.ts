import { createHmac, timingSafeEqual } from 'node:crypto';

export const SESSION_COOKIE = 'sd_session';

export interface SessionPayload {
  sub: string;
  exp: number;
}

function mac(value: string, secret: string): Buffer {
  return createHmac('sha256', secret).update(value).digest();
}

export function signSession(payload: SessionPayload, secret: string): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = mac(body, secret).toString('base64url');
  return `${body}.${signature}`;
}

export function verifySession(
  token: string,
  secret: string,
  now: Date = new Date(),
): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [body, signature] = parts;
  if (!body || !signature) return null;

  let given: Buffer;
  try {
    given = Buffer.from(signature, 'base64url');
  } catch {
    return null;
  }

  const expected = mac(body, secret);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;

  let payload: unknown;
  try {
    payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    return null;
  }

  if (!payload || typeof payload !== 'object') return null;
  const { sub, exp } = payload as Partial<SessionPayload>;
  if (typeof sub !== 'string' || !sub.trim() || typeof exp !== 'number') return null;
  if (exp * 1000 <= now.getTime()) return null;

  return { sub, exp };
}

export function parseCookies(header: string | undefined): Record<string, string> {
  if (!header) return {};

  const cookies: Record<string, string> = {};
  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator === -1) continue;

    const name = part.slice(0, separator).trim();
    if (!name) continue;
    cookies[name] = decodeURIComponent(part.slice(separator + 1).trim());
  }
  return cookies;
}
