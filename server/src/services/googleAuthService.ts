import { randomBytes } from "node:crypto";
import { prisma } from "../config/database";
import { AUTH_TRANSACTION_OPTIONS, SESSION_AGE_MS } from "../config/authConfig";
import { getWhitelistedUser, googleClientId, normalizeEmail } from "../config/whitelistConfig";
import { hashSessionToken } from "../utils/sessionCookie";
import { cacheAdminSession, hashPassword, invalidateSessionCacheByToken } from "./authService";
import { HttpError } from "../utils/errors";

type GoogleTokenInfo = {
  aud?: string;
  iss?: string;
  email?: string;
  email_verified?: string | boolean;
  exp?: string;
  name?: string;
};

export async function verifyGoogleIdToken(idToken: string): Promise<{
  email: string;
  name?: string;
}> {
  const expectedAud = googleClientId();
  if (!expectedAud) {
    throw new HttpError("Google Sign-In is not configured on the server.", 503);
  }
  if (!idToken || idToken.length > 4096) {
    throw new HttpError("Invalid Google credential.", 400);
  }

  const response = await fetch(
    `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`,
    { signal: AbortSignal.timeout(10000) },
  );
  if (!response.ok) {
    throw new HttpError("Google sign-in verification failed. Please try again.", 401);
  }

  const payload = (await response.json()) as GoogleTokenInfo;
  const validIssuer =
    payload.iss === "accounts.google.com" || payload.iss === "https://accounts.google.com";
  const emailVerified = payload.email_verified === true || payload.email_verified === "true";
  const expSeconds = Number(payload.exp ?? 0);

  if (
    !validIssuer ||
    payload.aud !== expectedAud ||
    !emailVerified ||
    !payload.email ||
    !Number.isFinite(expSeconds) ||
    expSeconds * 1000 <= Date.now()
  ) {
    throw new HttpError("Google credential could not be verified.", 401);
  }

  return { email: normalizeEmail(payload.email), name: payload.name };
}

/**
 * Primary Seamless Google OAuth Login:
 * - Verifies Google ID token cryptographically.
 * - Rejects any non-whitelisted email with 403 Access Denied and ZERO DB writes.
 * - Grants immediate session (no password & no 2FA required) for the 3 whitelisted users.
 */
export async function loginWithGoogle(idToken: string, previousToken?: string) {
  const verified = await verifyGoogleIdToken(idToken);
  const allowed = getWhitelistedUser(verified.email);

  if (!allowed) {
    throw new HttpError(
      "Access Denied: This Google account is not authorized to access Harshu Opticals CRM.",
      403,
    );
  }

  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_AGE_MS);
  const randomPlaceholderPassword = await hashPassword(randomBytes(24).toString("hex"));

  const account = await prisma.$transaction(async (tx) => {
    let existing = await tx.admin.findUnique({
      where: { email: allowed.email },
      select: { id: true, username: true, name: true, email: true, role: true, isActive: true },
    });

    if (!existing) {
      // Check if an existing admin exists by username or single legacy admin for SUPER_ADMIN
      existing = await tx.admin.findUnique({
        where: { username: allowed.username },
        select: { id: true, username: true, name: true, email: true, role: true, isActive: true },
      });
    }

    if (!existing) {
      existing = await tx.admin.create({
        data: {
          username: allowed.username,
          email: allowed.email,
          name: verified.name?.trim() || allowed.name,
          role: allowed.role,
          isActive: true,
          passwordHash: randomPlaceholderPassword,
        },
        select: { id: true, username: true, name: true, email: true, role: true, isActive: true },
      });
    } else {
      if (existing.isActive === false) {
        throw new HttpError("This account is deactivated. Contact the Super Admin.", 403);
      }
      if (existing.email !== allowed.email || existing.role !== allowed.role) {
        existing = await tx.admin.update({
          where: { id: existing.id },
          data: { email: allowed.email, role: allowed.role },
          select: { id: true, username: true, name: true, email: true, role: true, isActive: true },
        });
      }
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
      data: { adminId: existing.id, tokenHash: hashSessionToken(token), expiresAt },
    });

    return existing;
  }, AUTH_TRANSACTION_OPTIONS);

  const resolvedName = account.name?.trim() || verified.name?.trim() || allowed.name;
  invalidateSessionCacheByToken(previousToken);
  cacheAdminSession(token, {
    id: account.id,
    username: account.username,
    name: resolvedName,
    email: account.email,
    role: allowed.role,
    accessLevel: allowed.accessLevel,
    expiresAt,
  });

  return {
    token,
    id: account.id,
    username: account.username,
    name: resolvedName,
    email: account.email,
    role: account.role,
    accessLevel: allowed.accessLevel,
    expiresAt,
  };
}
