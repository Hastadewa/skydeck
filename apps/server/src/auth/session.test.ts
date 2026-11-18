import { describe, expect, it } from 'vitest';
import { signSession, verifySession } from './session.js';

const SECRET = 'x'.repeat(32);
const now = new Date('2026-11-18T10:00:00Z');
const valid = { sub: 'admin', exp: Math.floor(now.getTime() / 1000) + 3600 };

describe('signSession / verifySession', () => {
  it('menerima token yang ditandatangani dengan secret yang sama', () => {
    const token = signSession(valid, SECRET);

    expect(verifySession(token, SECRET, now)).toEqual(valid);
  });

  it('menolak token yang diubah satu karakter', () => {
    const token = signSession(valid, SECRET);
    const tampered = `${token.slice(0, -1)}${token.endsWith('A') ? 'B' : 'A'}`;

    expect(verifySession(tampered, SECRET, now)).toBeNull();
  });

  it('menolak token kedaluwarsa', () => {
    const token = signSession(
      { sub: 'admin', exp: Math.floor(now.getTime() / 1000) - 1 },
      SECRET,
    );

    expect(verifySession(token, SECRET, now)).toBeNull();
  });

  it('menolak secret yang berbeda', () => {
    const token = signSession(valid, SECRET);

    expect(verifySession(token, 'y'.repeat(32), now)).toBeNull();
  });

  it('menolak token yang bentuknya rusak', () => {
    expect(verifySession('', SECRET, now)).toBeNull();
    expect(verifySession('hanya-satu-bagian', SECRET, now)).toBeNull();
    expect(verifySession('a.b.c', SECRET, now)).toBeNull();
  });
});
