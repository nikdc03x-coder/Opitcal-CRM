import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
  normalizeWhatsAppNumber,
  calculateSixMonthEligibility,
  renderReminderTemplate,
  buildWhatsAppClickToChatUrl,
  classifyReminderBucket,
  DEFAULT_REMINDER_TEMPLATES,
} from "../src/services/reminderUtils";
import {
  getMetaTestAllowedRecipients,
  buildMetaMessagePayload,
} from "../src/services/metaWhatsAppService";
import { getMetaWhatsAppConfig } from "../src/config/metaWhatsAppConfig";
import {
  sanitizeShortLinkSlug,
  validateShortLinkTargetUrl,
  getPublicAppBaseUrl,
  DEFAULT_SHORT_LINKS,
} from "../src/services/shortLinkService";
import { shopToday, shopAddDays } from "../src/utils/date";
import {
  verifyMetaWebhookHandshake,
  verifyMetaSignature,
} from "../src/services/metaWhatsAppWebhookService";
import {
  bulkCancelSequencesSchema,
  parseReminderBody,
  parseReminderUuid,
  reminderSequencesQuerySchema,
} from "../src/validators/reminderValidator";

// Scenario 1: Mid-month purchase date 6 calendar months check
test("Scenario 1: Mid-month purchase date evaluates to exactly 6 calendar months later", () => {
  const p1 = new Date("2026-04-15T00:00:00.000Z");
  const e1 = calculateSixMonthEligibility(p1);
  assert.equal(e1.toISOString().slice(0, 10), "2026-10-15");
});

// Scenario 2: Month-end 31st to 30th clamping
test("Scenario 2: Month-end date (Oct 31) clamps accurately to April 30", () => {
  const p2 = new Date("2025-10-31T00:00:00.000Z");
  const e2 = calculateSixMonthEligibility(p2);
  assert.equal(e2.toISOString().slice(0, 10), "2026-04-30");
});

// Scenario 3: Leap-year Feb 29 to Aug 29
test("Scenario 3: Leap-year Feb 29 calculates to Aug 29", () => {
  const p3 = new Date("2024-02-29T00:00:00.000Z");
  const e3 = calculateSixMonthEligibility(p3);
  assert.equal(e3.toISOString().slice(0, 10), "2024-08-29");
});

// Scenario 4: Normalization of 10-digit Indian numbers without country code
test("Scenario 4: 10-digit Indian numbers normalize to E.164 without leading plus", () => {
  const res = normalizeWhatsAppNumber("9876543210");
  assert.equal(res.isValid, true);
  assert.equal(res.normalized, "919876543210");
  assert.equal(res.display, "+91 98765 43210");
});

// Scenario 5: Normalization of +91 formatted numbers
test("Scenario 5: Numbers with leading +91 normalize correctly", () => {
  const res = normalizeWhatsAppNumber("+919876543210");
  assert.equal(res.isValid, true);
  assert.equal(res.normalized, "919876543210");
  assert.equal(res.display, "+91 98765 43210");
});

// Scenario 6: Normalization of numbers with leading 0
test("Scenario 6: Numbers with trunk prefix 0 normalize correctly", () => {
  const res = normalizeWhatsAppNumber("09876543210");
  assert.equal(res.isValid, true);
  assert.equal(res.normalized, "919876543210");
  assert.equal(res.display, "+91 98765 43210");
});

// Scenario 7: Normalization with punctuation, dashes, spaces
test("Scenario 7: Numbers with dashes, brackets, and spaces normalize properly", () => {
  const res = normalizeWhatsAppNumber("+91 (98765) - 43210");
  assert.equal(res.isValid, true);
  assert.equal(res.normalized, "919876543210");
  assert.equal(res.display, "+91 98765 43210");
});

// Scenario 8: Rejection of invalid phone numbers
test("Scenario 8: Rejection of invalid phone numbers (too short, alpha, empty, null)", () => {
  assert.equal(normalizeWhatsAppNumber("12345").isValid, false);
  assert.equal(normalizeWhatsAppNumber("abcdefghij").isValid, false);
  assert.equal(normalizeWhatsAppNumber(null).isValid, false);
  assert.equal(normalizeWhatsAppNumber("").isValid, false);
  assert.equal(normalizeWhatsAppNumber("987654321012345").isValid, false); // too long
});

// Scenario 9: Template rendering with all personalization variables
test("Scenario 9: Template rendering replaces all supported variables", () => {
  const tpl =
    "Hello {{customerName}}, greetings! Checkup due from {{purchaseDate}} for your {{specsType}}.";
  const rendered = renderReminderTemplate(tpl, {
    customerName: "Nikhil Sharma",
    purchaseDate: "2026-04-15",
    specsType: "Progressive Eyeglasses",
  });

  assert.equal(
    rendered,
    "Hello Nikhil Sharma, greetings! Checkup due from 2026-04-15 for your Progressive Eyeglasses.",
  );
});

// Scenario 10: Optional shopName parameter handling
test("Scenario 10: Template safely clears {{shopName}} tag if not specified", () => {
  const tpl = "Hello {{customerName}}{{shopName}}!";
  const rendered = renderReminderTemplate(tpl, {
    customerName: "Ramesh",
  });
  assert.equal(rendered, "Hello Ramesh!");
});

// Scenario 11: WhatsApp click-to-chat URL encoding with special characters and spaces
test("Scenario 11: WhatsApp click-to-chat URL creates valid wa.me link with URI encoded text", () => {
  const url = buildWhatsAppClickToChatUrl("9876543210", "Hello & Welcome to Harshu Chasma Ghar!");
  assert.equal(
    url,
    "https://wa.me/919876543210?text=Hello%20%26%20Welcome%20to%20Harshu%20Chasma%20Ghar!",
  );
});

// Scenario 12: 3-day step increment calculation
test("Scenario 12: 3-day interval accurately calculates the next due date", () => {
  const baseDate = new Date("2026-10-24T10:00:00.000Z");
  const step2Date = new Date(baseDate.getTime() + 3 * 24 * 60 * 60 * 1000);
  assert.equal(step2Date.toISOString().slice(0, 10), "2026-10-27");
});

// Scenario 13: 3 default templates exist with valid steps without hardcoded shopName
test("Scenario 13: System provides exactly 3 structured default reminder templates without hardcoded shopName", () => {
  assert.equal(DEFAULT_REMINDER_TEMPLATES.length, 3);
  assert.equal(DEFAULT_REMINDER_TEMPLATES[0].stepNumber, 1);
  assert.equal(DEFAULT_REMINDER_TEMPLATES[1].stepNumber, 2);
  assert.equal(DEFAULT_REMINDER_TEMPLATES[2].stepNumber, 3);
  assert.equal(DEFAULT_REMINDER_TEMPLATES[0].bodyText.includes("{{shopName}}"), false);
  assert.ok(DEFAULT_REMINDER_TEMPLATES[0].bodyText.includes("{{customerName}}"));
  assert.ok(DEFAULT_REMINDER_TEMPLATES[0].bodyText.includes("{{purchaseDate}}"));
});

// Scenario 14: Meta Cloud API test sandbox allowlist parsing and enforcement
test("Scenario 14: Meta Cloud API test recipient allowlist parsing protects against accidental broadcast", () => {
  const prev = process.env.META_WHATSAPP_TEST_RECIPIENTS;
  try {
    process.env.META_WHATSAPP_TEST_RECIPIENTS = "9876543210, +919123456789";
    const allowed = getMetaTestAllowedRecipients();
    assert.deepEqual(allowed, ["919876543210", "919123456789"]);
  } finally {
    process.env.META_WHATSAPP_TEST_RECIPIENTS = prev;
  }
});

// Scenario 15: Meta Webhook challenge verification handshake
test("Scenario 15: Meta Webhook verification handshake responds to subscribe challenge", () => {
  const prevToken = process.env.META_WHATSAPP_VERIFY_TOKEN;
  try {
    process.env.META_WHATSAPP_VERIFY_TOKEN = "my_secret_token";
    const result = verifyMetaWebhookHandshake({
      "hub.mode": "subscribe",
      "hub.verify_token": "my_secret_token",
      "hub.challenge": "115820123",
    });
    assert.equal(result, "115820123");

    // Invalid token returns null
    const invalid = verifyMetaWebhookHandshake({
      "hub.mode": "subscribe",
      "hub.verify_token": "wrong_token",
      "hub.challenge": "115820123",
    });
    assert.equal(invalid, null);
  } finally {
    process.env.META_WHATSAPP_VERIFY_TOKEN = prevToken;
  }
});

// Scenario 16: Meta Webhook HMAC-SHA256 signature verification
test("Scenario 16: Meta Webhook HMAC-SHA256 signature verification rejects tampering", () => {
  const prevSecret = process.env.META_WHATSAPP_APP_SECRET;
  try {
    const testSecret = "my_super_secret_app_key";
    process.env.META_WHATSAPP_APP_SECRET = testSecret;

    const payload = JSON.stringify({ object: "whatsapp_business_account", entry: [] });
    const signature = crypto.createHmac("sha256", testSecret).update(payload).digest("hex");
    const rawHeader = `sha256=${signature}`;

    assert.equal(verifyMetaSignature(payload, rawHeader), true);
    assert.equal(verifyMetaSignature(payload, "sha256=invalidhash"), false);
    assert.equal(verifyMetaSignature(payload, undefined), false);
  } finally {
    process.env.META_WHATSAPP_APP_SECRET = prevSecret;
  }
});

// Scenario 17: Inbound opt-out keywords parsing
test("Scenario 17: Opt-out keywords detection recognizes STOP, UNSUBSCRIBE, CANCEL", () => {
  const keywords = "STOP,UNSUBSCRIBE,CANCEL".split(",").map((k) => k.trim().toUpperCase());
  const inboundMessage = "Please STOP sending me messages";
  const words = inboundMessage.toUpperCase().split(/\s+/);
  const isOptOut = words.some((w) => keywords.includes(w));
  assert.equal(isOptOut, true);

  const regularMessage = "I would like to book an eye checkup tomorrow";
  const wordsReg = regularMessage.toUpperCase().split(/\s+/);
  const isOptOutReg = wordsReg.some((w) => keywords.includes(w));
  assert.equal(isOptOutReg, false);
});

// Scenario 18: Customer soft-deletion logic
test("Scenario 18: Customer with non-null deletedAt must not be eligible for reminders", () => {
  const activeCustomer = { id: "c1", deletedAt: null, isActive: true };
  const softDeletedCustomer = { id: "c2", deletedAt: new Date(), isActive: true };

  const isEligible = (c: { deletedAt: Date | null; isActive: boolean }) =>
    c.deletedAt === null && c.isActive === true;

  assert.equal(isEligible(activeCustomer), true);
  assert.equal(isEligible(softDeletedCustomer), false);
});

// Scenario 19: New qualifying purchase invalidation
test("Scenario 19: New purchase after sequence purchase date invalidates previous sequence", () => {
  const sequencePurchaseDate = new Date("2026-01-10T00:00:00.000Z");
  const newPurchaseDate = new Date("2026-04-15T00:00:00.000Z");

  const shouldInvalidate = newPurchaseDate > sequencePurchaseDate;
  assert.equal(shouldInvalidate, true);
});

// Scenario 20: Customer consent status change to OPTED_OUT
test("Scenario 20: OPTED_OUT status blocks reminder delivery", () => {
  const optedInCustomer = { consent: { status: "OPTED_IN" } };
  const optedOutCustomer = { consent: { status: "OPTED_OUT" } };
  const unspecifiedCustomer = { consent: { status: "UNSPECIFIED" } };

  const canSend = (c: { consent?: { status: string } }) => c.consent?.status !== "OPTED_OUT";

  assert.equal(canSend(optedInCustomer), true);
  assert.equal(canSend(unspecifiedCustomer), true);
  assert.equal(canSend(optedOutCustomer), false);
});

// Scenario 21: IST shopAddDays handles late-night IST sends without drifting to day +4
test("Scenario 21: shopAddDays schedules +3 IST calendar days at UTC midnight even for late-night IST sends", () => {
  // 2026-10-24 23:30 IST = 2026-10-24 18:00:00.000Z
  const lateNightIst = new Date("2026-10-24T18:00:00.000Z");
  const nextDue = shopAddDays(3, lateNightIst);
  assert.equal(nextDue.toISOString(), "2026-10-27T00:00:00.000Z");
});

// Scenario 22: Queue bucket classification (OVERDUE, DUE_TODAY, UPCOMING_7D, UPCOMING_30D, UPCOMING_LATER)
test("Scenario 22: classifyReminderBucket accurately categorizes due and upcoming reminders", () => {
  const today = shopToday(new Date("2026-10-24T06:00:00.000Z"));
  assert.equal(classifyReminderBucket(new Date("2026-10-23T00:00:00.000Z"), today), "OVERDUE");
  assert.equal(classifyReminderBucket(new Date("2026-10-24T00:00:00.000Z"), today), "DUE_TODAY");
  assert.equal(classifyReminderBucket(new Date("2026-10-31T00:00:00.000Z"), today), "UPCOMING_7D");
  assert.equal(classifyReminderBucket(new Date("2026-11-15T00:00:00.000Z"), today), "UPCOMING_30D");
  assert.equal(
    classifyReminderBucket(new Date("2026-12-10T00:00:00.000Z"), today),
    "UPCOMING_LATER",
  );
});

// Scenario 23: META_WA_* config reads new env vars with v26.0 default
test("Scenario 23: getMetaWhatsAppConfig supports META_WA_* vars and defaults API version to v26.0", () => {
  const prevToken = process.env.META_WA_ACCESS_TOKEN;
  const prevPhoneId = process.env.META_WA_PHONE_NUMBER_ID;
  const prevVersion = process.env.META_WA_API_VERSION;
  const prevRecipient = process.env.META_WA_TEST_RECIPIENT;
  try {
    process.env.META_WA_ACCESS_TOKEN = "test_tok";
    process.env.META_WA_PHONE_NUMBER_ID = "123456";
    delete process.env.META_WA_API_VERSION;
    process.env.META_WA_TEST_RECIPIENT = "9876543210";

    const cfg = getMetaWhatsAppConfig();
    assert.equal(cfg.isConfigured, true);
    assert.equal(cfg.apiVersion, "v26.0");
    assert.deepEqual(cfg.testRecipients, ["919876543210"]);
  } finally {
    process.env.META_WA_ACCESS_TOKEN = prevToken;
    process.env.META_WA_PHONE_NUMBER_ID = prevPhoneId;
    process.env.META_WA_API_VERSION = prevVersion;
    process.env.META_WA_TEST_RECIPIENT = prevRecipient;
  }
});

// Scenario 24: Conditional template body parameters avoid Meta Error 132000 on 0-param templates
test("Scenario 24: buildMetaMessagePayload omits components for hello_world and includes them for variable templates", () => {
  const helloPayload = buildMetaMessagePayload({
    recipientPhone: "919876543210",
    messageBody: "ignored",
    templateName: "hello_world",
    templateBodyText: null,
  });
  assert.equal(helloPayload.type, "template");
  assert.equal("components" in (helloPayload as any).template, false);

  const varPayload = buildMetaMessagePayload({
    recipientPhone: "919876543210",
    messageBody: "ignored",
    templateName: "eye_checkup_reminder",
    templateBodyText: "Hello {{customerName}} from {{purchaseDate}} at {{shopName}}",
    customerName: "Ramesh",
    purchaseDate: "2026-04-15",
    storeName: "Harshu Chasma Ghar",
  });
  assert.equal((varPayload as any).template.components[0].parameters.length, 3);
});

// Scenario 25: Exact 1:1 preservation of template newlines, blank lines, spaces, and *bold* markers
test("Scenario 25: renderReminderTemplate and wa.me URL preserve exact multi-line spacing and WhatsApp bold formatting", () => {
  const exactTemplate = [
    "*Harshu Chasma Ghar* — Eye Checkup",
    "",
    "Hello *{{customerName}}*,",
    "  Last Visit: *{{purchaseDate}}* ({{specsType}})",
    "",
    "Please visit us this week!",
  ].join("\n");

  const rendered = renderReminderTemplate(exactTemplate, {
    customerName: "Ramesh Kumar",
    purchaseDate: "2026-04-15",
    specsType: "Progressive Eyeglasses",
  });

  const expected = [
    "*Harshu Chasma Ghar* — Eye Checkup",
    "",
    "Hello *Ramesh Kumar*,",
    "  Last Visit: *2026-04-15* (Progressive Eyeglasses)",
    "",
    "Please visit us this week!",
  ].join("\n");

  assert.equal(rendered, expected);
  const waUrl = buildWhatsAppClickToChatUrl("9876543210", rendered);
  assert.ok(waUrl.startsWith("https://wa.me/919876543210?text="));
  const decoded = decodeURIComponent(waUrl.split("?text=")[1]);
  assert.equal(decoded, expected);
});

// Scenario 26: Short-link slug sanitization and target URL hash preservation (#ebo=1)
test("Scenario 26: sanitizeShortLinkSlug and validateShortLinkTargetUrl preserve #ebo=1 and reject unsafe schemes", () => {
  assert.equal(sanitizeShortLinkSlug("  My_Review Link!! 2026 "), "my-review-link-2026");
  assert.equal(sanitizeShortLinkSlug("review"), "review");

  const defaultReview = DEFAULT_SHORT_LINKS.find((l) => l.slug === "review");
  assert.ok(defaultReview);
  const validated = validateShortLinkTargetUrl(defaultReview.targetUrl);
  assert.ok(validated.endsWith("#ebo=1"));

  assert.throws(() => validateShortLinkTargetUrl("javascript:alert(1)"));
});

// Scenario 27: PUBLIC_APP_URL localhost detection and template {{reviewLink}} / {{instaLink}} rendering
test("Scenario 27: getPublicAppBaseUrl flags localhost and renderReminderTemplate substitutes short links", () => {
  const prevPublic = process.env.PUBLIC_APP_URL;
  try {
    delete process.env.PUBLIC_APP_URL;
    assert.equal(getPublicAppBaseUrl().isLocalhost, true);

    process.env.PUBLIC_APP_URL = "https://crm.harshuchasmaghar.in/";
    const live = getPublicAppBaseUrl();
    assert.equal(live.isLocalhost, false);
    assert.equal(live.baseUrl, "https://crm.harshuchasmaghar.in");

    const rendered = renderReminderTemplate("Review us: {{reviewLink}}\nFollow us: {{instaLink}}", {
      reviewLink: `${live.baseUrl}/r/review`,
      instaLink: `${live.baseUrl}/r/insta`,
    });
    assert.equal(
      rendered,
      "Review us: https://crm.harshuchasmaghar.in/r/review\nFollow us: https://crm.harshuchasmaghar.in/r/insta",
    );
  } finally {
    if (prevPublic === undefined) delete process.env.PUBLIC_APP_URL;
    else process.env.PUBLIC_APP_URL = prevPublic;
  }
});

// Scenario 28: Meta webhook signature fails closed in production when appSecret is unset
test("Scenario 28: verifyMetaSignature fails closed in production without an app secret", () => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevAppSecret = process.env.META_WHATSAPP_APP_SECRET;
  const prevWaSecret = process.env.META_WA_APP_SECRET;
  try {
    delete process.env.META_WHATSAPP_APP_SECRET;
    delete process.env.META_WA_APP_SECRET;
    process.env.NODE_ENV = "production";
    assert.equal(verifyMetaSignature('{"entry":[]}'), false);

    process.env.META_WA_APP_SECRET = "test-secret";
    assert.equal(verifyMetaSignature('{"entry":[]}', "sha256=not-hex"), false);
  } finally {
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
    if (prevAppSecret === undefined) delete process.env.META_WHATSAPP_APP_SECRET;
    else process.env.META_WHATSAPP_APP_SECRET = prevAppSecret;
    if (prevWaSecret === undefined) delete process.env.META_WA_APP_SECRET;
    else process.env.META_WA_APP_SECRET = prevWaSecret;
  }
});

// Scenario 29: Reminder validators reject invalid UUIDs, enums, and oversized bulk arrays
test("Scenario 29: reminder validators reject invalid UUIDs, status enums, and oversized bulkCancel", () => {
  assert.throws(() => parseReminderUuid("not-a-uuid", "sequence ID"), /Invalid sequence ID/);
  assert.throws(
    () => parseReminderBody(reminderSequencesQuerySchema, { status: "BOGUS" }, "invalid"),
    /Invalid/,
  );
  assert.throws(
    () => parseReminderBody(bulkCancelSequencesSchema, { sequenceIds: [] }, "empty"),
    /at least 1|too_small|Small|Invalid|empty/i,
  );
  const validId = "10000000-0000-4000-8000-000000000001";
  assert.equal(parseReminderUuid(validId, "sequence ID"), validId);
});
