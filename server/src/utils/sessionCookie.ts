import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { CookieOptions, Request, Response } from "express";
import { READ_PROOF_AGE_MS, SESSION_AGE_MS, sessionSecret } from "../config/authConfig";

export const SESSION_COOKIE = "optical_crm_session";
export const READ_PROOF_COOKIE = "optical_crm_read_proof";

export function isSecureRequest(req?: Request): boolean {
  if (req) {
    const forwardedProto = (req.headers["x-forwarded-proto"] as string | undefined)
      ?.split(",")[0]
      ?.trim()
      .toLowerCase();
    if (forwardedProto === "https" || req.secure) return true;
    const origin = req.headers.origin;
    if (typeof origin === "string" && origin.startsWith("https://")) return true;
    // Allow plain HTTP cookies when explicitly running on localhost/LAN HTTP
    if (forwardedProto === "http") return false;
  }
  return process.env.NODE_ENV === "production";
}

export function cookieOptions(req?: Request): CookieOptions {
  const secure = isSecureRequest(req);
  return {
    httpOnly: true,
    secure,
    // HTTPS (production, tunnels, preview iframes) uses SameSite=None + Partitioned (CHIPS);
    // plain HTTP localhost uses SameSite=Lax so browsers accept non-Secure cookies.
    // All mutating endpoints remain protected by validOrigin() CSRF checks.
    sameSite: secure ? "none" : "lax",
    ...(secure ? { partitioned: true } : {}),
    path: "/",
  };
}

function readCookie(req: Request, name: string): string | undefined {
  const matches = (req.headers.cookie ?? "")
    .split(";")
    .map((entry) => entry.trim())
    .filter((entry) => entry.startsWith(`${name}=`));
  return matches.length === 1 ? matches[0].slice(name.length + 1) : undefined;
}

export function readRawSessionCookie(req: Request): string | undefined {
  return readCookie(req, SESSION_COOKIE);
}

export function readBearerToken(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (typeof header !== "string") return undefined;
  const match = /^Bearer\s+([a-f0-9]{64})$/i.exec(header.trim());
  return match ? match[1].toLowerCase() : undefined;
}

export function readSessionCookie(req: Request): string | undefined {
  return readRawSessionCookie(req) ?? readBearerToken(req);
}

export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function signature(token: string, expiry: string): Buffer {
  return createHmac("sha256", sessionSecret())
    .update(`optical-crm:read:v1:${hashSessionToken(token)}:${expiry}`)
    .digest();
}

// Only an expiry and signature are stored in this proof, never application data.
// It expires within 30 seconds and is never accepted for writes.
export function setReadProof(
  res: Response,
  token: string,
  sessionExpiresAt: Date,
  now = Date.now(),
  req?: Request,
): void {
  const expiresAt = Math.min(sessionExpiresAt.getTime(), now + READ_PROOF_AGE_MS);
  if (expiresAt <= now) return;
  const expiry = String(expiresAt);
  res.cookie(READ_PROOF_COOKIE, `${expiry}.${signature(token, expiry).toString("hex")}`, {
    ...cookieOptions(req),
    maxAge: expiresAt - now,
  });
}

export function validReadProof(req: Request, token: string | undefined, now = Date.now()): boolean {
  if (!["GET", "HEAD"].includes(req.method) || !token || !/^[a-f0-9]{64}$/.test(token))
    return false;
  const proof = readCookie(req, READ_PROOF_COOKIE);
  if (!proof) return false;
  const [expiry, mac, extra] = proof.split(".");
  if (extra !== undefined || !/^\d{13}$/.test(expiry ?? "") || !/^[a-f0-9]{64}$/.test(mac ?? ""))
    return false;
  const expiresAt = Number(expiry);
  if (expiresAt <= now || expiresAt > now + READ_PROOF_AGE_MS) return false;
  return timingSafeEqual(Buffer.from(mac, "hex"), signature(token, expiry));
}

export function setSessionCookies(
  res: Response,
  token: string,
  expiresAt: Date,
  req?: Request,
): void {
  res.cookie(SESSION_COOKIE, token, {
    ...cookieOptions(req),
    maxAge: Math.min(SESSION_AGE_MS, expiresAt.getTime() - Date.now()),
  });
  setReadProof(res, token, expiresAt, Date.now(), req);
}

export function clearSessionCookies(res: Response, req?: Request): void {
  res.clearCookie(SESSION_COOKIE, cookieOptions(req));
  res.clearCookie(READ_PROOF_COOKIE, cookieOptions(req));
}
