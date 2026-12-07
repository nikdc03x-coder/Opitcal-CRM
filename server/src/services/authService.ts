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
      select: { id: true, username: true, email: true, role: true, isActive: true },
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

  return {
    token,
    id: account.id,
    username: account.username,
    email: account.email,
    role: account.role,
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
  return { token, id: admin.id, username: admin.username, email: admin.email, role: admin.role, expiresAt };
}

// Verify a login session using PostgreSQL, with throttled sliding renewal for active mobile/PWA sessions.
export async function getAdminSession(token?: string) {
  if (!token || !/^[0-9a-f]{64}$/.test(token)) {
    return null;
  }

  const tokenHash = hashSessionToken(token);
  const session = await prisma.adminSession.findUnique({
    where: { tokenHash },
    select: {
      expiresAt: true,
      admin: { select: { id: true, username: true, email: true, isActive: true, role: true } },
    },
  });

  const now = Date.now();
  if (!session || session.admin.isActive === false || session.expiresAt.getTime() <= now) {
    return null;
  }

  // Enforce strict 3-user email whitelist on every session restoration.
  if (isStrictWhitelistEnforced() && !getWhitelistedUser(session.admin.email)) {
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

  return {
    id: session.admin.id,
    username: session.admin.username,
    email: session.admin.email,
    role: whitelisted ? whitelisted.role : session.admin.role,
    accessLevel: whitelisted?.accessLevel ?? (session.admin.role === "ADMIN" ? "SUPER_ADMIN" : "MANAGER"),
    expiresAt,
    renewed,
  };
}

// Remove the session when the Admin logs out.
export async function logoutAdmin(token?: string) {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return;

  await prisma.adminSession.deleteMany({
    where: { tokenHash: hashSessionToken(token) },
  });
}

export async function resetAdminPassword(adminId: number, passwordHash: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.admin.update({ where: { id: adminId }, data: { passwordHash } });
    await tx.adminSession.deleteMany({ where: { adminId } });
    await tx.passwordResetToken.deleteMany({ where: { adminId } });
  });
}
