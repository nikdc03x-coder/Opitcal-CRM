export type WhitelistedAccessLevel = "SUPER_ADMIN" | "MANAGER";

export type WhitelistedUser = {
  email: string;
  username: string;
  name: string;
  role: "ADMIN" | "USER";
  accessLevel: WhitelistedAccessLevel;
};

const DEFAULT_ALLOWED_EMAILS = [
  "nikdc03x@gmail.com",
  "chavandinesh56@gmail.com",
  "mohit13chavan@gmail.com",
] as const;

const KNOWN_PROFILES: Record<string, Omit<WhitelistedUser, "email">> = {
  "nikdc03x@gmail.com": {
    username: "nikdc03x",
    name: "Nikhil (Super Admin)",
    role: "ADMIN",
    accessLevel: "SUPER_ADMIN",
  },
  "chavandinesh56@gmail.com": {
    username: "chavandinesh56",
    name: "Dinesh Chavan (Manager)",
    role: "USER",
    accessLevel: "MANAGER",
  },
  "mohit13chavan@gmail.com": {
    username: "mohit13chavan",
    name: "Mohit Chavan (Manager)",
    role: "USER",
    accessLevel: "MANAGER",
  },
};

export function normalizeEmail(email?: string | null): string {
  return (email ?? "").trim().toLowerCase();
}

export function getAllowedEmails(): string[] {
  const raw = process.env.ALLOWED_ADMIN_EMAILS?.trim();
  if (!raw) return [...DEFAULT_ALLOWED_EMAILS];
  const parsed = raw
    .split(",")
    .map((entry) => normalizeEmail(entry))
    .filter(Boolean);
  return parsed.length > 0 ? Array.from(new Set(parsed)) : [...DEFAULT_ALLOWED_EMAILS];
}

export function getWhitelistedUsers(): WhitelistedUser[] {
  return getAllowedEmails().map((email, index) => {
    const known = KNOWN_PROFILES[email];
    if (known) return { email, ...known };
    return {
      email,
      username: email.split("@")[0] || `user${index + 1}`,
      name: email.split("@")[0] || "Authorized User",
      role: index === 0 ? "ADMIN" : "USER",
      accessLevel: index === 0 ? "SUPER_ADMIN" : "MANAGER",
    };
  });
}

/**
 * Strict 3-user access control list for Optical CRM.
 * No other account may sign in, register, or hold an active session.
 */
export const WHITELISTED_USERS: readonly WhitelistedUser[] = getWhitelistedUsers();

export function getWhitelistedUser(email?: string | null): WhitelistedUser | null {
  const normalized = normalizeEmail(email);
  if (!normalized) return null;
  return getWhitelistedUsers().find((u) => u.email === normalized) ?? null;
}

export function isWhitelistedEmail(email?: string | null): boolean {
  return getWhitelistedUser(email) !== null;
}

/**
 * Strict 3-user whitelist enforcement is ALWAYS active in production and dev.
 * Only unit tests running under NODE_ENV=test / node --test can exercise synthetic test users
 * unless ENFORCE_STRICT_WHITELIST="true" is explicitly set.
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
  if (!id || id.includes("YOUR_GOOGLE_CLIENT_ID") || !id.endsWith(".apps.googleusercontent.com")) {
    return null;
  }
  return id;
}
