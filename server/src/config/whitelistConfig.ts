export type WhitelistedAccessLevel = "SUPER_ADMIN" | "MANAGER";

export type WhitelistedUser = {
  email: string;
  username: string;
  name: string;
  role: "ADMIN" | "USER";
  accessLevel: WhitelistedAccessLevel;
};

/**
 * Strict 3-user access control list for Optical CRM.
 * No other account may sign in, register, or hold an active session.
 */
export const WHITELISTED_USERS: readonly WhitelistedUser[] = [
  {
    email: "nikdc03x@gmail.com",
    username: "nikdc03x",
    name: "Nikhil (Super Admin)",
    role: "ADMIN",
    accessLevel: "SUPER_ADMIN",
  },
  {
    email: "chavandinesh56@gmail.com",
    username: "chavandinesh56",
    name: "Dinesh Chavan (Manager)",
    role: "USER",
    accessLevel: "MANAGER",
  },
  {
    email: "mohit13chavan@gmail.com",
    username: "mohit13chavan",
    name: "Mohit Chavan (Manager)",
    role: "USER",
    accessLevel: "MANAGER",
  },
] as const;

export function normalizeEmail(email?: string | null): string {
  return (email ?? "").trim().toLowerCase();
}

export function getWhitelistedUser(email?: string | null): WhitelistedUser | null {
  const normalized = normalizeEmail(email);
  if (!normalized) return null;
  return WHITELISTED_USERS.find((u) => u.email === normalized) ?? null;
}

export function isWhitelistedEmail(email?: string | null): boolean {
  return getWhitelistedUser(email) !== null;
}

/**
 * Strict 3-user whitelist & 2FA fallback enforcement is ALWAYS active in production and dev.
 * Only unit tests running under NODE_ENV=test can exercise legacy synthetic test users unless
 * ENFORCE_STRICT_WHITELIST="true" is explicitly set.
 */
export function isStrictWhitelistEnforced(): boolean {
  if (process.env.ENFORCE_STRICT_WHITELIST === "true") return true;
  if (
    process.env.NODE_ENV === "test" ||
    process.argv.includes("--test") ||
    Boolean(process.env.NODE_TEST_CONTEXT)
  ) {
    return false;
  }
  return true;
}

export function googleClientId(): string | null {
  const id = process.env.GOOGLE_CLIENT_ID?.trim();
  return id ? id : null;
}
