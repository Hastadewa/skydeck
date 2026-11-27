import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterEach, describe, expect, it } from 'vitest';
import { createAccountStore, maskToken } from './store.js';

const tempDirs: string[] = [];

async function makeTempFile(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'skydeck-accounts-'));
  tempDirs.push(dir);
  return join(dir, 'accounts.json');
}

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) await rm(dir, { recursive: true, force: true });
  }
});

describe('maskToken', () => {
  it('menyamarkan bagian tengah token agar tidak bocor', () => {
    expect(maskToken('sbp_1234567890abcd')).toBe('sbp_••••abcd');
    expect(maskToken('pendek')).toBe('••••');
  });
});

describe('createAccountStore', () => {
  it('menggabungkan akun dari .env dengan akun yang disimpan ke file', async () => {
    const accountsFile = await makeTempFile();
    const store = createAccountStore({
      supabaseToken: 'sbp_envtoken1234',
      vercelToken: 'vcp_envtoken9876',
      accountsFile,
    });

    const added = await store.add({
      provider: 'supabase',
      label: 'Klien A',
      token: 'sbp_klientoken5555',
    });

    expect(added.source).toBe('file');
    expect(added.tokenHint).toBe('sbp_••••5555');

    const supabaseAccounts = await store.listPublic('supabase');
    expect(supabaseAccounts).toHaveLength(2);
    expect(supabaseAccounts[0]).toMatchObject({ id: 'env-default', source: 'env' });
    expect(supabaseAccounts[1]).toMatchObject({ label: 'Klien A', source: 'file' });

    expect(await store.remove('supabase', 'env-default')).toBe('readonly');
    expect(await store.remove('supabase', added.id)).toBe('removed');
    expect(await store.listPublic('supabase')).toHaveLength(1);
  });
});
