import { randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { z } from 'zod';
import type { AccountProvider, ManagedAccount } from '@skydeck/shared';
import type { Config } from '../env.js';

export interface AccountRecord {
  id: string;
  provider: AccountProvider;
  label: string;
  token: string;
  teamId?: string;
  source: 'env' | 'file';
}

export interface AddAccountInput {
  provider: AccountProvider;
  label: string;
  token: string;
  teamId?: string;
}

export interface AccountStore {
  list(provider?: AccountProvider): Promise<AccountRecord[]>;
  listPublic(provider?: AccountProvider): Promise<ManagedAccount[]>;
  get(provider: AccountProvider, id: string): Promise<AccountRecord | undefined>;
  add(input: AddAccountInput): Promise<ManagedAccount>;
  remove(provider: AccountProvider, id: string): Promise<'removed' | 'not_found' | 'readonly'>;
}

const storedEntrySchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  token: z.string().min(1),
  teamId: z.string().optional(),
});

const fileSchema = z.object({
  supabase: z.array(storedEntrySchema).default([]),
  vercel: z.array(storedEntrySchema).default([]),
});

type AccountsFileData = z.infer<typeof fileSchema>;

export function maskToken(token: string): string {
  const trimmed = token.trim();
  if (trimmed.length <= 8) return '••••';
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

function toPublic(record: AccountRecord): ManagedAccount {
  return {
    id: record.id,
    provider: record.provider,
    label: record.label,
    ...(record.teamId ? { teamId: record.teamId } : {}),
    tokenHint: maskToken(record.token),
    source: record.source,
  };
}

function makeAccountId(label: string): string {
  const slug = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 20);
  const suffix = randomBytes(3).toString('hex');
  return slug ? `${slug}-${suffix}` : `acc-${suffix}`;
}

async function readAccountsFile(file: string): Promise<AccountsFileData> {
  try {
    const raw = await readFile(file, 'utf8');
    const parsed = fileSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : { supabase: [], vercel: [] };
  } catch {
    return { supabase: [], vercel: [] };
  }
}

async function writeAccountsFile(file: string, data: AccountsFileData): Promise<void> {
  await writeFile(file, `${JSON.stringify(data, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 });
}

export function createAccountStore(
  config: Pick<Config, 'supabaseToken' | 'vercelToken' | 'vercelTeamId' | 'accountsFile'>,
): AccountStore {
  const file = config.accountsFile || './accounts.json';

  function envAccounts(provider?: AccountProvider): AccountRecord[] {
    const list: AccountRecord[] = [];
    if ((!provider || provider === 'supabase') && config.supabaseToken.trim()) {
      list.push({
        id: 'env-default',
        provider: 'supabase',
        label: 'Akun Utama',
        token: config.supabaseToken.trim(),
        source: 'env',
      });
    }
    if ((!provider || provider === 'vercel') && config.vercelToken.trim()) {
      list.push({
        id: 'env-default',
        provider: 'vercel',
        label: 'Akun Utama',
        token: config.vercelToken.trim(),
        ...(config.vercelTeamId ? { teamId: config.vercelTeamId } : {}),
        source: 'env',
      });
    }
    return list;
  }

  async function list(provider?: AccountProvider): Promise<AccountRecord[]> {
    const stored = await readAccountsFile(file);
    const records: AccountRecord[] = [...envAccounts(provider)];

    if (!provider || provider === 'supabase') {
      for (const item of stored.supabase) {
        records.push({
          id: item.id,
          provider: 'supabase',
          label: item.label,
          token: item.token,
          source: 'file',
        });
      }
    }

    if (!provider || provider === 'vercel') {
      for (const item of stored.vercel) {
        records.push({
          id: item.id,
          provider: 'vercel',
          label: item.label,
          token: item.token,
          ...(item.teamId ? { teamId: item.teamId } : {}),
          source: 'file',
        });
      }
    }

    return records;
  }

  return {
    list,
    async listPublic(provider?: AccountProvider): Promise<ManagedAccount[]> {
      const records = await list(provider);
      return records.map(toPublic);
    },
    async get(provider: AccountProvider, id: string): Promise<AccountRecord | undefined> {
      const records = await list(provider);
      return records.find((record) => record.id === id);
    },
    async add(input: AddAccountInput): Promise<ManagedAccount> {
      const stored = await readAccountsFile(file);
      const label = input.label.trim();
      const token = input.token.trim();
      const teamId = input.teamId?.trim() || undefined;
      const entry = {
        id: makeAccountId(label),
        label,
        token,
        ...(input.provider === 'vercel' && teamId ? { teamId } : {}),
      };

      stored[input.provider].push(entry);
      await writeAccountsFile(file, stored);

      return toPublic({ ...entry, provider: input.provider, source: 'file' });
    },
    async remove(
      provider: AccountProvider,
      id: string,
    ): Promise<'removed' | 'not_found' | 'readonly'> {
      if (id === 'env-default') return 'readonly';
      const stored = await readAccountsFile(file);
      const before = stored[provider].length;
      stored[provider] = stored[provider].filter((item) => item.id !== id);
      if (stored[provider].length === before) return 'not_found';

      await writeAccountsFile(file, stored);
      return 'removed';
    },
  };
}
