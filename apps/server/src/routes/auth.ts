import bcrypt from 'bcryptjs';
import type { FastifyInstance } from 'fastify';
import type { Config } from '../env.js';
import { verifyPassword } from '../auth/password.js';
import { SESSION_COOKIE, signSession } from '../auth/session.js';

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const DUMMY_HASH = bcrypt.hashSync('skydeck-dummy-password', 12);

interface Attempt {
  count: number;
  resetAt: number;
}

function cookie(value: string, maxAge: number): string {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  return `${SESSION_COOKIE}=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${secure}`;
}

export function registerAuth(
  app: FastifyInstance,
  { config, now = () => new Date() }: { config: Config; now?: () => Date },
): void {
  const attempts = new Map<string, Attempt>();

  app.post('/api/auth/login', async (request, reply) => {
    const current = now();
    const timestamp = current.getTime();
    const entry = attempts.get(request.ip);

    if (entry && entry.resetAt > timestamp && entry.count >= MAX_ATTEMPTS) {
      return reply.status(429).send({
        ok: false,
        error: {
          code: 'too_many_attempts',
          message: 'Terlalu banyak percobaan. Coba lagi 15 menit lagi.',
        },
      });
    }

    const withinWindow = entry !== undefined && entry.resetAt > timestamp;
    const count = withinWindow ? entry.count : 0;
    const resetAt = withinWindow ? entry.resetAt : timestamp + WINDOW_MS;

    const body = (request.body ?? {}) as {
      passphrase?: unknown;
      username?: unknown;
      password?: unknown;
    };
    const isPassphraseMode = typeof body.passphrase === 'string';
    const username = typeof body.username === 'string' ? body.username : '';
    const secret = isPassphraseMode
      ? (body.passphrase as string).trim()
      : typeof body.password === 'string'
        ? body.password
        : '';

    const usernameMatches = isPassphraseMode ? true : username === config.authUsername;
    const passwordMatches = await verifyPassword(
      secret,
      usernameMatches ? config.authPasswordHash : DUMMY_HASH,
    );

    if (!usernameMatches || !passwordMatches) {
      attempts.set(request.ip, { count: count + 1, resetAt });
      return reply.status(401).send({
        ok: false,
        error: {
          code: 'unauthorized',
          message: isPassphraseMode ? 'Passphrase salah' : 'Username atau password salah',
        },
      });
    }

    attempts.delete(request.ip);

    const maxAge = config.authSessionDays * 24 * 60 * 60;
    const exp = Math.floor(timestamp / 1000) + maxAge;
    const token = signSession({ sub: config.authUsername || 'owner', exp }, config.authSecret);

    return reply.header('set-cookie', cookie(token, maxAge)).send({ ok: true });
  });

  app.post('/api/auth/logout', async (_request, reply) => {
    return reply.header('set-cookie', cookie('', 0)).send({ ok: true });
  });

  app.get('/api/auth/session', async () => {
    return { ok: true, data: { username: config.authUsername } };
  });
}
