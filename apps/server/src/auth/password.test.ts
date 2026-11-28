import { describe, expect, it } from 'vitest';
import { hashPassphrase, hashPassword, verifyPassword } from './password.js';

describe('password', () => {
  it('menerima password yang cocok dengan hash bcrypt', async () => {
    const hash = await hashPassword('rahasia123', 4);

    expect(hash.startsWith('$2')).toBe(true);
    await expect(verifyPassword('rahasia123', hash)).resolves.toBe(true);
  });

  it('menerima passphrase yang cocok dengan hash pbkdf2 Web Crypto', async () => {
    const hash = await hashPassphrase('langit biru awan cerah pagi tenang', 10_000);

    expect(hash.startsWith('pbkdf2:sha256:')).toBe(true);
    await expect(verifyPassword('langit biru awan cerah pagi tenang', hash)).resolves.toBe(true);
    await expect(verifyPassword('salah', hash)).resolves.toBe(false);
  });

  it('menolak password yang salah', async () => {
    const hash = await hashPassword('rahasia123', 4);

    await expect(verifyPassword('salah', hash)).resolves.toBe(false);
  });

  it('mengembalikan false untuk hash rusak tanpa melempar', async () => {
    await expect(verifyPassword('apa saja', 'bukan-hash')).resolves.toBe(false);
  });
});
