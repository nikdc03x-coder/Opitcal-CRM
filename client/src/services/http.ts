export const SESSION_EXPIRED_EVENT = "crm:session-expired";
export const DATA_MUTATED_EVENT = "crm:data-mutated";

export class ApiError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

const GET_RETRY_DELAYS_MS = [500, 1200, 2000];
const RETRYABLE_GET_STATUSES = new Set([502, 503, 504]);

function wait(ms: number, signal?: AbortSignal | null): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal?.reason ?? new DOMException("Aborted", "AbortError"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

let inMemoryBearerToken: string | null = null;

export function setBearerToken(token: string | null): void {
  inMemoryBearerToken = token && /^[a-f0-9]{64}$/i.test(token.trim()) ? token.trim() : null;
}

export function getBearerToken(): string | null {
  return inMemoryBearerToken;
}

// All application requests use the same origin and the browser's HttpOnly cookie,
// with an in-memory Authorization: Bearer fallback for embedded iframe previews where
// third-party cookies are blocked. Tokens are never persisted in localStorage/sessionStorage.
// Idempotent GET/HEAD requests retry briefly on transient network drops and HTTP 502/503/504
// (e.g. dev backend booting or NeonDB cold-start) without ever triggering a logout.
export async function apiFetch(path: string, options: RequestInit = {}): Promise<Response> {
  const method = (options.method ?? "GET").toUpperCase();
  const canRetry = method === "GET" || method === "HEAD";
  const maxAttempts = canRetry ? GET_RETRY_DELAYS_MS.length + 1 : 1;

  let lastError: unknown;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const headers = new Headers(options.headers);
      if (inMemoryBearerToken && !headers.has("Authorization")) {
        headers.set("Authorization", `Bearer ${inMemoryBearerToken}`);
      }
      const response = await fetch(path, {
        ...options,
        headers: options.headers || inMemoryBearerToken ? headers : options.headers,
        credentials: "include",
        cache: "no-store",
      });
      if (RETRYABLE_GET_STATUSES.has(response.status) && canRetry && attempt < maxAttempts - 1) {
        await wait(GET_RETRY_DELAYS_MS[attempt], options.signal);
        continue;
      }
      if (response.status === 401) {
        inMemoryBearerToken = null;
        if (typeof window !== "undefined") {
          window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
        }
      } else if (
        response.ok &&
        !canRetry &&
        typeof window !== "undefined" &&
        /^\/api\/(customers|orders|catalog|reminders)\b/.test(path)
      ) {
        window.dispatchEvent(new Event(DATA_MUTATED_EVENT));
      }
      return response;
    } catch (error) {
      if (options.signal?.aborted) {
        throw error;
      }
      lastError = error;
      if (attempt < maxAttempts - 1) {
        await wait(GET_RETRY_DELAYS_MS[attempt], options.signal);
      }
    }
  }

  throw lastError;
}
