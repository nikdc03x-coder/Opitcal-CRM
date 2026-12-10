const MAX_ENTRIES = 150;

type CacheEntry = {
  value: unknown;
  expiresAt: number;
};

const store = new Map<string, CacheEntry>();
const inFlight = new Map<string, Promise<unknown>>();

export function isReadCacheEnabled(force = false): boolean {
  if (force) return true;
  if (
    process.env.NODE_ENV === "test" ||
    process.argv.includes("--test") ||
    Boolean(process.env.NODE_TEST_CONTEXT)
  ) {
    return false;
  }
  return true;
}

export function cachedRead<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>,
  options?: { force?: boolean },
): Promise<T> {
  if (!isReadCacheEnabled(options?.force)) {
    return loader();
  }

  const now = Date.now();
  const hit = store.get(key);
  if (hit && hit.expiresAt > now) {
    return Promise.resolve(hit.value as T);
  }
  if (hit) {
    store.delete(key);
  }

  const pending = inFlight.get(key);
  if (pending) {
    return pending as Promise<T>;
  }

  const request = loader()
    .then((value) => {
      if (store.size >= MAX_ENTRIES) {
        const oldest = store.keys().next().value;
        if (oldest) store.delete(oldest);
      }
      store.set(key, { value, expiresAt: Date.now() + ttlMs });
      return value;
    })
    .finally(() => {
      if (inFlight.get(key) === request) {
        inFlight.delete(key);
      }
    });

  inFlight.set(key, request);
  return request;
}

export function invalidateReadCache(prefixes?: string | string[]): void {
  if (!prefixes) {
    store.clear();
    inFlight.clear();
    return;
  }
  const list = Array.isArray(prefixes) ? prefixes : [prefixes];
  for (const key of store.keys()) {
    if (list.some((prefix) => key.startsWith(prefix))) {
      store.delete(key);
    }
  }
  for (const key of inFlight.keys()) {
    if (list.some((prefix) => key.startsWith(prefix))) {
      inFlight.delete(key);
    }
  }
}
