import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { sendTwoFactorCodeEmail } from "./resetEmailService";
import { HttpError } from "../utils/errors";

const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_ATTEMPTS = 5;

type Challenge = {
  adminId: number;
  email: string;
  codeHash: string;
  attempts: number;
  expiresAt: number;
};

const challenges = new Map<string, Challenge>();

function hashCode(challengeId: string, code: string): string {
  return createHash("sha256").update(`2fa:v1:${challengeId}:${code}`).digest("hex");
}

function pruneExpired() {
  const now = Date.now();
  for (const [id, entry] of challenges.entries()) {
    if (entry.expiresAt <= now) challenges.delete(id);
  }
}

export function maskEmail(email: string): string {
  const [local, domain = ""] = email.split("@");
  if (!local || local.length <= 2) return `***@${domain}`;
  return `${local.slice(0, 2)}***@${domain}`;
}

export async function createTwoFactorChallenge(adminId: number, email: string) {
  pruneExpired();
  const challengeId = randomBytes(24).toString("hex");
  const code = String(randomInt(100000, 1000000));
  const codeHash = hashCode(challengeId, code);

  await sendTwoFactorCodeEmail(email, code);

  challenges.set(challengeId, {
    adminId,
    email,
    codeHash,
    attempts: 0,
    expiresAt: Date.now() + OTP_TTL_MS,
  });

  return {
    challengeId,
    maskedEmail: maskEmail(email),
    expiresInSeconds: Math.round(OTP_TTL_MS / 1000),
  };
}

export function verifyTwoFactorChallenge(
  challengeId: string,
  code: string,
): {
  adminId: number;
  email: string;
} {
  pruneExpired();
  const entry = challenges.get(challengeId);
  if (!entry || entry.expiresAt <= Date.now()) {
    challenges.delete(challengeId);
    throw new HttpError("Verification code expired. Please sign in again.", 401);
  }

  const cleanCode = code.trim();
  if (!/^\d{6}$/.test(cleanCode)) {
    throw new HttpError("Enter the 6-digit verification code sent to your email.", 400);
  }

  entry.attempts += 1;
  const candidate = Buffer.from(hashCode(challengeId, cleanCode), "hex");
  const expected = Buffer.from(entry.codeHash, "hex");
  const matched = candidate.length === expected.length && timingSafeEqual(candidate, expected);

  if (!matched) {
    if (entry.attempts >= MAX_ATTEMPTS) {
      challenges.delete(challengeId);
      throw new HttpError("Too many invalid verification attempts. Please sign in again.", 429);
    }
    throw new HttpError("Invalid verification code. Please check your email and try again.", 401);
  }

  challenges.delete(challengeId);
  return { adminId: entry.adminId, email: entry.email };
}
