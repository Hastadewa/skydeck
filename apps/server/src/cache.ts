export interface CacheEntry<T> {
  value: T;
  fetchedAt: string;
}

interface StoredEntry {
  value: unknown;
  expiresAt: number;
  fetchedAt: string;
}

export interface TtlCache {
  run<T>(
    key: string,
    ttlMs: number,
    force: boolean,
    fn: () => Promise<T>,
  ): Promise<CacheEntry<T>>;
  clear(): void;
}

export function createTtlCache(now: () => number = Date.now): TtlCache {
  const store = new Map<string, StoredEntry>();

  return {
    async run<T>(
      key: string,
      ttlMs: number,
      force: boolean,
      fn: () => Promise<T>,
    ): Promise<CacheEntry<T>> {
      const existing = store.get(key);
      if (!force && existing && now() < existing.expiresAt) {
        return { value: existing.value as T, fetchedAt: existing.fetchedAt };
      }

      const value = await fn();
      const timestamp = now();
      const entry: StoredEntry = {
        value,
        expiresAt: timestamp + ttlMs,
        fetchedAt: new Date(timestamp).toISOString(),
      };
      store.set(key, entry);
      return { value, fetchedAt: entry.fetchedAt };
    },
    clear() {
      store.clear();
    },
  };
}
