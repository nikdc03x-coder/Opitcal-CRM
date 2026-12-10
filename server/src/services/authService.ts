import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";

import { promisify } from "node:util";
import { prisma } from "../config/database";
import {
  AUTH_TRANSACTION_OPTIONS,
  SESSION_AGE_MS,
  SESSION_RENEW_THRESHOLD_MS,
} from "../config/authConfig";
import {
  getWhitelistedUser,
  isStrictWhitelistEnforced,
  normalizeEmail,
} from "../config/whitelistConfig";
import { hashSessionToken } from "../utils/sessionCookie";

const scrypt = promisify(scryptCallback);

// Short in-memory TTL cache for validated sessions to prevent connection stampedes
// when 6–10 dashboard/reminder requests arrive simultaneously on a cold NeonDB pool.
const SESSION_CACHE_TTL_MS = 15_000;
const SESSION_CACHE_MAX_ENTRIES = 50;

type CachedAdminSession = {
  id: number;
  username: string;
  name?: string;
  email: string | null;
  role: "ADMIN" | "USER";
  accessLevel: "SUPER_ADMIN" | "MANAGER";
  expiresAt: Date;
  cachedUntil: number;
};

const sessionCache = new Map<string, CachedAdminSession>();

export function invalidateSessionCacheByToken(token?: string): void {
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return;
  sessionCache.delete(hashSessionToken(token));
}

export function invalidateSessionCacheByAdminId(adminId: number): void {
  for (const [key, entry] of sessionCache.entries()) {
    if (entry.id === adminId) {
      sessionCache.delete(key);
    }
  }
}

export function cacheAdminSession(
  token: string,
  entry: Omit<CachedAdminSession, "cachedUntil">,
): void {
  if (!/^[0-9a-f]{64}$/.test(token)) return;
  writeSessionCache(hashSessionToken(token), {
    ...entry,
    cachedUntil: Math.min(entry.expiresAt.getTime(), Date.now() + SESSION_CACHE_TTL_MS),
  });
}

function writeSessionCache(tokenHash: string, entry: CachedAdminSession): void {
  if (sessionCache.size >= SESSION_CACHE_MAX_ENTRIES) {
    const oldestKey = sessionCache.keys().next().value;
    if (oldestKey) sessionCache.delete(oldestKey);
  }
  sessionCache.set(tokenHash, entry);
}

// Existing password hashes remain compatible; raw passwords are never persisted.
export async function hashPassword(password: string) {
  if (password.length < 12 || password.length > 1024) {
    throw new Error("Password must contain between 12 and 1024 characters.");
  }

  const salt = randomBytes(16).toString("hex");
  const key = (await scrypt(password, salt, 64)) as Buffer;

  return `${salt}:${key.toString("hex")}`;
}

// Check a password against its saved hash.
export async function verifyPassword(password: string, savedHash: string) {
  if (password.length > 1024 || !/^[0-9a-f]{32}:[0-9a-f]{128}$/i.test(savedHash)) {
    return false;
  }
  const [salt, savedKey] = savedHash.split(":");

  const key = (await scrypt(password, salt, 64)) as Buffer;
  const saved = Buffer.from(savedKey, "hex");

  return timingSafeEqual(key, saved);
}

// Verify credentials by username OR whitelisted email.
export async function verifyAdminCredentials(identifier: string, password: string) {
  const trimmed = identifier.trim();
  const normalizedEmail = normalizeEmail(trimmed);

  const admin = trimmed.includes("@")
    ? await prisma.admin.findUnique({
        where: { email: normalizedEmail },
        select: {
          id: true,
          username: true,
          name: true,
          email: true,
          role: true,
          passwordHash: true,
          isActive: true,
        },
      })
    : await prisma.admin.findUnique({
        where: { username: trimmed },
        select: {
          id: true,
          username: true,
          name: true,
          email: true,
          role: true,
          passwordHash: true,
          isActive: true,
        },
      });

  if (!admin || admin.isActive === false || !(await verifyPassword(password, admin.passwordHash))) {
    return null;
  }

  return admin;
}

export async function createSessionForAdmin(adminId: number, previousToken?: string) {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_AGE_MS);

  const account = await prisma.$transaction(async (tx) => {
    const current = await tx.admin.findUnique({
      where: { id: adminId },
      select: { id: true, username: true, name: true, email: true, role: true, isActive: true },
    });
    if (!current || current.isActive === false) {
      throw new Error("Account is inactive. Please contact the Super Admin.");
    }
    await tx.adminSession.deleteMany({
      where: {
        OR: [
          { expiresAt: { lte: new Date() } },
          ...(previousToken && /^[a-f0-9]{64}$/.test(previousToken)
            ? [{ tokenHash: hashSessionToken(previousToken) }]
            : []),
        ],
      },
    });
    await tx.adminSession.create({
      data: { adminId: current.id, tokenHash: hashSessionToken(token), expiresAt },
    });
    return current;
  }, AUTH_TRANSACTION_OPTIONS);

  invalidateSessionCacheByToken(previousToken);
  const whitelisted = getWhitelistedUser(account.email);
  const resolvedRole = whitelisted ? whitelisted.role : account.role;
  const resolvedAccessLevel =
    whitelisted?.accessLevel ?? (account.role === "ADMIN" ? "SUPER_ADMIN" : "MANAGER");
  const resolvedName = account.name?.trim() || whitelisted?.name || "";
  cacheAdminSession(token, {
    id: account.id,
    username: account.username,
    name: resolvedName,
    email: account.email,
    role: resolvedRole,
    accessLevel: resolvedAccessLevel,
    expiresAt,
  });
  return {
    token,
    id: account.id,
    username: account.username,
    name: resolvedName,
    email: account.email,
    role: resolvedRole,
    expiresAt,
  };
}

// Log in with the existing Admin account.
export async function loginAdmin(username: string, password: string, previousToken?: string) {
  const admin = await verifyAdminCredentials(username, password);
  if (!admin) return null;

  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_AGE_MS);
  // Rotate this browser's previous session and remove expired sessions on login,
  // rather than adding cleanup writes to every authenticated request.
  await prisma.$transaction(async (tx) => {
    const current = await tx.admin.findUnique({
      where: { id: admin.id },
      select: { passwordHash: true, isActive: true },
    });
    if (!current || current.isActive === false || current.passwordHash !== admin.passwordHash)
      throw new Error("Credentials changed. Please sign in again.");
    await tx.adminSession.deleteMany({
      where: {
        OR: [
          { expiresAt: { lte: new Date() } },
          ...(previousToken && /^[a-f0-9]{64}$/.test(previousToken)
            ? [{ tokenHash: hashSessionToken(previousToken) }]
            : []),
        ],
      },
    });
    await tx.adminSession.create({
      data: { adminId: admin.id, tokenHash: hashSessionToken(token), expiresAt },
    });
  }, AUTH_TRANSACTION_OPTIONS);
  invalidateSessionCacheByToken(previousToken);
  const whitelisted = getWhitelistedUser(admin.email);
  const resolvedRole = whitelisted ? whitelisted.role : admin.role;
  const resolvedAccessLevel =
    whitelisted?.accessLevel ?? (admin.role === "ADMIN" ? "SUPER_ADMIN" : "MANAGER");
  const resolvedName = admin.name?.trim() || whitelisted?.name || "";
  cacheAdminSession(token, {
    id: admin.id,
    username: admin.username,
    name: resolvedName,
    email: admin.email,
    role: resolvedRole,
    accessLevel: resolvedAccessLevel,
    expiresAt,
  });
  return {
    token,
    id: admin.id,
    username: admin.username,
    name: resolvedName,
    email: admin.email,
    role: resolvedRole,
    expiresAt,
  };
}

// Verify a login session using PostgreSQL, with throttled sliding renewal for active mobile/PWA sessions.
export function getCachedAdminSession(token?: string) {
  if (!token || !/^[0-9a-f]{64}$/.test(token)) {
    return null;
  }
  const tokenHash = hashSessionToken(token);
  const now = Date.now();
  const cached = sessionCache.get(tokenHash);
  if (cached && cached.cachedUntil > now && cached.expiresAt.getTime() > now) {
    return {
      id: cached.id,
      username: cached.username,
      name: cached.name,
      email: cached.email,
      role: cached.role,
      accessLevel: cached.accessLevel,
      expiresAt: cached.expiresAt,
      renewed: false,
    };
  }
  return null;
}

export async function getAdminSession(token?: string, options: { bypassCache?: boolean } = {}) {
  if (!token || !/^[0-9a-f]{64}$/.test(token)) {
    return null;
  }

  const tokenHash = hashSessionToken(token);
  const now = Date.now();

  if (!options.bypassCache) {
    const cached = sessionCache.get(tokenHash);
    if (cached) {
      if (cached.cachedUntil > now && cached.expiresAt.getTime() > now) {
        return {
          id: cached.id,
          username: cached.username,
          name: cached.name,
          email: cached.email,
          role: cached.role,
          accessLevel: cached.accessLevel,
          expiresAt: cached.expiresAt,
          renewed: false,
        };
      }
      sessionCache.delete(tokenHash);
    }
  }

  const session = await prisma.adminSession.findUnique({
    where: { tokenHash },
    select: {
      expiresAt: true,
      admin: {
        select: { id: true, username: true, name: true, email: true, isActive: true, role: true },
      },
    },
  });

  const checkNow = Date.now();
  if (!session || session.admin.isActive === false || session.expiresAt.getTime() <= checkNow) {
    sessionCache.delete(tokenHash);
    return null;
  }

  // Enforce strict 3-user email whitelist on every session restoration.
  if (isStrictWhitelistEnforced() && !getWhitelistedUser(session.admin.email)) {
    sessionCache.delete(tokenHash);
    return null;
  }

  let expiresAt = session.expiresAt;
  let renewed = false;

  if (session.expiresAt.getTime() - now < SESSION_RENEW_THRESHOLD_MS) {
    const nextExpiry = new Date(now + SESSION_AGE_MS);
    try {
      await prisma.adminSession.update({
        where: { tokenHash },
        data: { expiresAt: nextExpiry },
      });
      expiresAt = nextExpiry;
      renewed = true;
    } catch {
      // Non-fatal: keep current valid session if concurrent update/delete occurs.
    }
  }

  const whitelisted = getWhitelistedUser(session.admin.email);
  const resolvedRole = whitelisted ? whitelisted.role : session.admin.role;
  const resolvedAccessLevel =
    whitelisted?.accessLevel ?? (session.admin.role === "ADMIN" ? "SUPER_ADMIN" : "MANAGER");
  const resolvedName = session.admin.name?.trim() || whitelisted?.name || "";

  writeSessionCache(tokenHash, {
    id: session.admin.id,
    username: session.admin.username,
    name: resolvedName,
    email: session.admin.email,
    role: resolvedRole,
    accessLevel: resolvedAccessLevel,
    expiresAt,
    cachedUntil: Math.min(expiresAt.getTime(), now + SESSION_CACHE_TTL_MS),
  });

  return {
    id: session.admin.id,
    username: session.admin.username,
    name: resolvedName,
    email: session.admin.email,
    role: resolvedRole,
    accessLevel: resolvedAccessLevel,
    expiresAt,
    renewed,
  };
}

// Remove the session when the Admin logs out.
export async function logoutAdmin(token?: string) {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return;
  invalidateSessionCacheByToken(token);

  await prisma.adminSession.deleteMany({
    where: { tokenHash: hashSessionToken(token) },
  });
}

export async function resetAdminPassword(adminId: number, passwordHash: string): Promise<void> {
  invalidateSessionCacheByAdminId(adminId);
  await prisma.$transaction(async (tx) => {
    await tx.admin.update({ where: { id: adminId }, data: { passwordHash } });
    await tx.adminSession.deleteMany({ where: { adminId } });
    await tx.passwordResetToken.deleteMany({ where: { adminId } });
  });
}
