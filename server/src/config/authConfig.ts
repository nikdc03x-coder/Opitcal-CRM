import { timingSafeEqual } from "node:crypto";

export const SESSION_AGE_MS = 30 * 24 * 60 * 60 * 1000;
export const SESSION_RENEW_THRESHOLD_MS = 15 * 24 * 60 * 60 * 1000;
export const READ_PROOF_AGE_MS = 30 * 1000;

// Account writes span several database round trips. Keep a bounded budget for
// Neon connection acquisition and latency instead of Prisma's 2s/5s defaults.
export const AUTH_TRANSACTION_OPTIONS = {
  isolationLevel: "Serializable" as const,
  maxWait: 10000,
  timeout: 20000,
};

export function sessionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || !/^[a-f0-9]{64,}$/i.test(secret)) {
    throw new Error("SESSION_SECRET must contain at least 32 random bytes encoded as hexadecimal.");
  }
  return secret;
}

export function clientOrigin(): string {
  const value = process.env.CLIENT_URL || "http://localhost:5173";
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("CLIENT_URL must be a valid origin.");
  }
  if (
    url.origin !== value ||
    url.username ||
    url.password ||
    !["http:", "https:"].includes(url.protocol) ||
    (process.env.NODE_ENV === "production" && url.protocol !== "https:")
  ) {
    throw new Error("CLIENT_URL must be an exact origin; production requires HTTPS.");
  }
  return value;
}

const DEV_LOCAL_OR_LAN_ORIGIN =
  /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})(:\d{2,5})?$/i;

const DEV_TUNNEL_ORIGIN =
  /^https:\/\/[a-z0-9-]+\.(trycloudflare\.com|ngrok-free\.app|ngrok\.io|loca\.lt)$/i;

export function extraAllowedOrigins(): string[] {
  const raw = [process.env.EXTRA_ALLOWED_ORIGINS, process.env.PUBLIC_APP_URL]
    .filter(Boolean)
    .join(",");
  return raw
    .split(",")
    .map((entry) => entry.trim().replace(/\/+$/, ""))
    .filter(Boolean);
}

export function isAllowedOrigin(
  origin: string | undefined,
  requestHost?: string | undefined,
): boolean {
  if (!origin) return true;

  if (origin === clientOrigin()) return true;

  if (extraAllowedOrigins().includes(origin)) return true;

  // Allow same-host requests (e.g. behind a reverse proxy or HTTPS tunnel serving both SPA and /api).
  if (requestHost) {
    try {
      const parsed = new URL(origin);
      if (parsed.host.toLowerCase() === requestHost.toLowerCase()) {
        return true;
      }
    } catch {
      return false;
    }
  }

  if (process.env.NODE_ENV !== "production") {
    if (DEV_LOCAL_OR_LAN_ORIGIN.test(origin) || DEV_TUNNEL_ORIGIN.test(origin)) {
      return true;
    }
  }

  return false;
}

export function hasValidJobSecret(authHeader: string | undefined): boolean {
  const header = authHeader ?? "";
  const jobSecret = process.env.REMINDER_JOB_SECRET ?? "";
  const expected = `Bearer ${jobSecret}`;
  return (
    jobSecret.length >= 16 &&
    header.length === expected.length &&
    timingSafeEqual(Buffer.from(header), Buffer.from(expected))
  );
}
