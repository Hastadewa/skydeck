export interface StateStore {
  getJson<T>(key: string, fallback: T): Promise<T>;
  putJson<T>(key: string, value: T): Promise<void>;
}

export function createR2StateStore(bucket: R2Bucket): StateStore {
  const mem = new Map<string, { value: unknown; expiresAt: number }>();
  const MEM_TTL_MS = 60_000;

  return {
    async getJson<T>(key: string, fallback: T): Promise<T> {
      const hit = mem.get(key);
      if (hit && hit.expiresAt > Date.now()) {
        return structuredClone(hit.value) as T;
      }

      try {
        const obj = await bucket.get(key);
        if (!obj) {
          mem.set(key, { value: fallback, expiresAt: Date.now() + MEM_TTL_MS });
          return structuredClone(fallback);
        }
        const parsed = (await obj.json()) as T;
        mem.set(key, { value: parsed, expiresAt: Date.now() + MEM_TTL_MS });
        return structuredClone(parsed);
      } catch {
        return structuredClone(fallback);
      }
    },

    async putJson<T>(key: string, value: T): Promise<void> {
      await bucket.put(key, JSON.stringify(value, null, 2), {
        httpMetadata: { contentType: 'application/json' },
      });
      mem.set(key, { value: structuredClone(value), expiresAt: Date.now() + MEM_TTL_MS });
    },
  };
}

export function createMemoryStateStore(initial: Record<string, unknown> = {}): StateStore {
  const data = new Map<string, unknown>(Object.entries(initial));
  return {
    async getJson<T>(key: string, fallback: T): Promise<T> {
      if (!data.has(key)) return structuredClone(fallback);
      return structuredClone(data.get(key)) as T;
    },
    async putJson<T>(key: string, value: T): Promise<void> {
      data.set(key, structuredClone(value));
    },
  };
}
