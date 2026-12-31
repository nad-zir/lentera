interface CacheRecord<T> {
  data: T;
  expiresAt: number;
}

const DEFAULT_TTL_MS = 20_000;
const dataCache = new Map<string, CacheRecord<unknown>>();
const inflightCache = new Map<string, Promise<unknown>>();

export async function fetchWithMemoryCache<T>(
  key: string,
  fetcher: () => Promise<T | null>,
  options?: { force?: boolean; ttlMs?: number }
): Promise<T | null> {
  const force = options?.force ?? false;
  const ttlMs = options?.ttlMs ?? DEFAULT_TTL_MS;
  const now = Date.now();

  if (!force) {
    const cached = dataCache.get(key);
    if (cached && cached.expiresAt > now) {
      return cached.data as T;
    }

    const inflight = inflightCache.get(key);
    if (inflight) {
      return inflight as Promise<T | null>;
    }
  }

  const promise = (async () => {
    try {
      const result = await fetcher();
      if (result !== null) {
        dataCache.set(key, {
          data: result,
          expiresAt: Date.now() + ttlMs,
        });
      }
      return result;
    } finally {
      inflightCache.delete(key);
    }
  })();

  inflightCache.set(key, promise);
  return promise;
}

export function invalidateMemoryCache(prefix?: string): void {
  if (!prefix) {
    dataCache.clear();
    inflightCache.clear();
    return;
  }
  for (const key of dataCache.keys()) {
    if (key.startsWith(prefix)) dataCache.delete(key);
  }
  for (const key of inflightCache.keys()) {
    if (key.startsWith(prefix)) inflightCache.delete(key);
  }
}
