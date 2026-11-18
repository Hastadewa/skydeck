import type { preHandlerHookHandler } from 'fastify';
import { parseCookies, SESSION_COOKIE, verifySession } from './session.js';

const PUBLIC_PATHS = new Set(['/api/health', '/api/auth/login']);

export function createAuthGuard(secret: string): preHandlerHookHandler {
  return async (request, reply) => {
    const path = request.url.split('?')[0] ?? '';
    if (!path.startsWith('/api/') || PUBLIC_PATHS.has(path)) return;

    const token = parseCookies(request.headers.cookie)[SESSION_COOKIE];
    if (!token || !verifySession(token, secret)) {
      return reply
        .status(401)
        .send({ ok: false, error: { code: 'unauthorized', message: 'Silakan masuk' } });
    }
  };
}
