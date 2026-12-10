import { DATA_MUTATED_EVENT, SESSION_EXPIRED_EVENT } from "./http";

const MAX_ENTRIES = 80;
const DEFAULT_TTL_MS = 30_000;

type SwrEntry = {
  data: unknown;
  updatedAt: number;
  ttlMs: number;
};

const cache = new Map<string, SwrEntry>();
const inFlight = new Map<string, Promise<unknown>>();

if (typeof window !== "undefined") {
  window.addEventListener(SESSION_EXPIRED_EVENT, () => {
    clearSwrCache();
  });
  window.addEventListener(DATA_MUTATED_EVENT, () => {
    clearSwrCache();
  });
}

export function getSwrData<T>(key: string): { data: T; fresh: boolean; updatedAt: number } | null {
  const entry = cache.get(key);
  if (!entry) return null;
  const fresh = Date.now() - entry.updatedAt < entry.ttlMs;
  return { data: entry.data as T, fresh, updatedAt: entry.updatedAt };
}

export function setSwrData<T>(key: string, data: T, ttlMs = DEFAULT_TTL_MS): void {
  if (cache.size >= MAX_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  cache.set(key, { data, updatedAt: Date.now(), ttlMs });
}

export function fetchSwr<T>(
  key: string,
  loader: () => Promise<T>,
  options?: { ttlMs?: number; force?: boolean },
): Promise<T> {
  const ttlMs = options?.ttlMs ?? DEFAULT_TTL_MS;
  if (!options?.force) {
    const existing = inFlight.get(key);
    if (existing) {
      return existing as Promise<T>;
    }
  }

  const request = loader()
    .then((data) => {
      setSwrData(key, data, ttlMs);
      return data;
    })
    .finally(() => {
      if (inFlight.get(key) === request) {
        inFlight.delete(key);
      }
    });

  inFlight.set(key, request);
  return request;
}

export function invalidateSwrCache(prefixes?: string | string[]): void {
  if (!prefixes) {
    cache.clear();
    inFlight.clear();
    return;
  }
  const list = Array.isArray(prefixes) ? prefixes : [prefixes];
  for (const key of cache.keys()) {
    if (list.some((prefix) => key.startsWith(prefix))) {
      cache.delete(key);
    }
  }
  for (const key of inFlight.keys()) {
    if (list.some((prefix) => key.startsWith(prefix))) {
      inFlight.delete(key);
    }
  }
}

export function clearSwrCache(): void {
  cache.clear();
  inFlight.clear();
}
