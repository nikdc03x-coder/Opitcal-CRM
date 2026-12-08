import assert from "node:assert/strict";
import test from "node:test";
import {
  getWhitelistedUser,
  isWhitelistedEmail,
  WHITELISTED_USERS,
} from "../src/config/whitelistConfig";
import { maskEmail } from "../src/services/twoFactorService";
import {
  parseAnalyticsQuery,
  reportingPeriod,
  precedingPeriod,
} from "../src/validators/analyticsValidator";

test("strict 3-user whitelist authorizes only the 3 specified Gmail accounts with exact roles", () => {
  assert.equal(WHITELISTED_USERS.length, 3);

  const superAdmin = getWhitelistedUser("NIKDC03X@gmail.com ");
  assert.ok(superAdmin);
  assert.equal(superAdmin.role, "ADMIN");
  assert.equal(superAdmin.accessLevel, "SUPER_ADMIN");

  const manager1 = getWhitelistedUser("chavandinesh56@gmail.com");
  assert.ok(manager1);
  assert.equal(manager1.role, "USER");
  assert.equal(manager1.accessLevel, "MANAGER");

  const manager2 = getWhitelistedUser("mohit13chavan@gmail.com");
  assert.ok(manager2);
  assert.equal(manager2.role, "USER");
  assert.equal(manager2.accessLevel, "MANAGER");

  assert.equal(isWhitelistedEmail("unauthorized@gmail.com"), false);
  assert.equal(isWhitelistedEmail(""), false);
  assert.equal(isWhitelistedEmail(null), false);
});

test("maskEmail hides local part safely for 2FA prompts", () => {
  assert.equal(maskEmail("nikdc03x@gmail.com"), "ni***@gmail.com");
  assert.equal(maskEmail("ab@gmail.com"), "***@gmail.com");
});

test("analytics validator supports top=8, Daily/Weekly/Monthly trendGrain, Quarterly, and Indian FY", () => {
  const q1 = parseAnalyticsQuery({
    period: "selectedQuarter",
    quarter: "2025-Q2",
    top: "8",
    trendGrain: "weekly",
  });
  assert.equal(q1.top, 8);
  assert.equal(q1.trendGrain, "weekly");
  const pQ2 = reportingPeriod(q1);
  assert.equal(pQ2.from, "2025-04-01");
  assert.equal(pQ2.to, "2025-06-30");
  const prevQ = precedingPeriod(pQ2);
  assert.equal(prevQ?.from, "2025-01-01");
  assert.equal(prevQ?.to, "2025-03-31");

  const fy = parseAnalyticsQuery({
    period: "selectedFinancialYear",
    financialYear: "FY2025-26",
    trendGrain: "daily",
  });
  assert.equal(fy.trendGrain, "daily");
  const pFy = reportingPeriod(fy);
  assert.equal(pFy.from, "2025-04-01");
  assert.equal(pFy.to, "2026-03-31");
  const prevFy = precedingPeriod(pFy);
  assert.equal(prevFy?.from, "2024-04-01");
  assert.equal(prevFy?.to, "2025-03-31");

  // Tuesday 2026-12-08 IST -> Mon 2026-12-07 .. Sun 2026-12-13
  const weekPeriod = reportingPeriod({ period: "week" }, new Date("2026-12-08T06:00:00.000Z"));
  assert.equal(weekPeriod.from, "2026-12-07");
  assert.equal(weekPeriod.to, "2026-12-13");
});
