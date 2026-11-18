import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from './password.js';

describe('password', () => {
  it('menerima password yang cocok dengan hash bcrypt', async () => {
    const hash = await hashPassword('rahasia123', 4);

    expect(hash.startsWith('$2')).toBe(true);
    await expect(verifyPassword('rahasia123', hash)).resolves.toBe(true);
  });

  it('menolak password yang salah', async () => {
    const hash = await hashPassword('rahasia123', 4);

    await expect(verifyPassword('salah', hash)).resolves.toBe(false);
  });

  it('mengembalikan false untuk hash rusak tanpa melempar', async () => {
    await expect(verifyPassword('apa saja', 'bukan-hash')).resolves.toBe(false);
  });
});
