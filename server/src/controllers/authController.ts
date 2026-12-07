import type { Request, Response } from "express";
import { z } from "zod";
import {
  createSessionForAdmin,
  getAdminSession,
  loginAdmin,
  logoutAdmin,
  verifyAdminCredentials,
} from "../services/authService";
import { loginWithGoogle } from "../services/googleAuthService";
import { createTwoFactorChallenge, verifyTwoFactorChallenge } from "../services/twoFactorService";
import {
  getWhitelistedUser,
  googleClientId,
  isStrictWhitelistEnforced,
} from "../config/whitelistConfig";
import { loginSchema } from "../validators/authValidator";
import { HttpError } from "../utils/errors";
import {
  readSessionCookie,
  setSessionCookies,
  clearSessionCookies,
  setReadProof,
} from "../utils/sessionCookie";

const googleLoginSchema = z.object({
  credential: z.string().min(20).max(4096),
});

const verifyTwoFactorSchema = z.object({
  challengeId: z.string().min(16).max(128),
  code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit verification code."),
});

export function authConfig(_req: Request, res: Response): void {
  const clientId = googleClientId();
  res.json({
    success: true,
    googleClientId: clientId,
    googleEnabled: Boolean(clientId),
    whitelistEnforced: isStrictWhitelistEnforced(),
  });
}

export async function googleLogin(req: Request, res: Response): Promise<void> {
  const parsed = googleLoginSchema.safeParse(req.body);
  if (!parsed.success) throw new HttpError("A valid Google credential is required.", 400);

  const session = await loginWithGoogle(parsed.data.credential, readSessionCookie(req));
  setSessionCookies(res, session.token, session.expiresAt);
  res.json({
    success: true,
    admin: {
      id: session.id,
      username: session.username,
      email: session.email,
      role: session.role,
      accessLevel: session.accessLevel,
    },
  });
}

export async function login(req: Request, res: Response): Promise<void> {
  const credentials = loginSchema.safeParse(req.body);
  if (!credentials.success) throw new HttpError("A valid username and password are required.");
  const { username, password } = credentials.data;

  // Under strict 3-user lockdown, fallback password login requires whitelisted email + Email 2FA OTP.
  if (isStrictWhitelistEnforced()) {
    const account = await verifyAdminCredentials(username, password);
    if (!account) throw new HttpError("Invalid username or password.", 401);

    const whitelisted = getWhitelistedUser(account.email);
    if (!whitelisted) {
      throw new HttpError(
        "Access Denied: This account is not on the authorized 3-user CRM whitelist.",
        403,
      );
    }

    const challenge = await createTwoFactorChallenge(account.id, whitelisted.email);
    res.json({
      success: true,
      requiresTwoFactor: true,
      challengeId: challenge.challengeId,
      maskedEmail: challenge.maskedEmail,
      message: `A 6-digit verification code has been sent to ${challenge.maskedEmail}.`,
    });
    return;
  }

  const session = await loginAdmin(username, password, readSessionCookie(req));
  if (!session) throw new HttpError("Invalid username or password.", 401);
  setSessionCookies(res, session.token, session.expiresAt);
  res.json({ success: true, admin: { id: session.id, username: session.username } });
}

export async function verifyTwoFactor(req: Request, res: Response): Promise<void> {
  const parsed = verifyTwoFactorSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new HttpError(parsed.error.issues[0]?.message || "Invalid 2FA verification payload.", 400);
  }

  const verified = verifyTwoFactorChallenge(parsed.data.challengeId, parsed.data.code);
  const whitelisted = getWhitelistedUser(verified.email);
  if (!whitelisted) {
    throw new HttpError("Access Denied: Account is not authorized.", 403);
  }

  const session = await createSessionForAdmin(verified.adminId, readSessionCookie(req));
  setSessionCookies(res, session.token, session.expiresAt);
  res.json({
    success: true,
    admin: {
      id: session.id,
      username: session.username,
      email: session.email,
      role: whitelisted.role,
      accessLevel: whitelisted.accessLevel,
    },
  });
}

// Identity restoration always consults Neon. The client calls it once per layout mount.
export async function currentAdmin(req: Request, res: Response): Promise<void> {
  const token = readSessionCookie(req);
  const admin = await getAdminSession(token);
  if (!admin || !token) {
    clearSessionCookies(res);
    throw new HttpError("Not logged in.", 401);
  }
  if (admin.renewed) {
    setSessionCookies(res, token, admin.expiresAt);
  } else {
    setReadProof(res, token, admin.expiresAt);
  }
  res.json({
    success: true,
    admin: {
      id: admin.id,
      username: admin.username,
      email: admin.email,
      role: admin.role,
      accessLevel: admin.accessLevel,
    },
  });
}

export async function logout(req: Request, res: Response): Promise<void> {
  await logoutAdmin(readSessionCookie(req));
  clearSessionCookies(res);
  res.json({ success: true, message: "Logged out successfully." });
}
