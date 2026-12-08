import { normalizeWhatsAppNumber } from "../services/reminderUtils";

export interface MetaWhatsAppConfig {
  accessToken: string | undefined;
  phoneNumberId: string | undefined;
  businessAccountId: string | undefined;
  apiVersion: string;
  defaultTemplateName: string | undefined;
  envMode: "TEST" | "LIVE";
  testRecipients: string[];
  verifyToken: string | undefined;
  appSecret: string | undefined;
  isConfigured: boolean;
}

function parseRecipientList(raw: string): string[] {
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const norm = normalizeWhatsAppNumber(s);
      return norm.isValid && norm.normalized ? norm.normalized : s.replace(/\D/g, "");
    })
    .filter(Boolean);
}

/**
 * Reads Meta WhatsApp Cloud API configuration from environment variables.
 * Prefers META_WA_* names and falls back to legacy META_WHATSAPP_* names.
 */
export function getMetaWhatsAppConfig(): MetaWhatsAppConfig {
  const accessToken =
    process.env.META_WA_ACCESS_TOKEN?.trim() ||
    process.env.META_WHATSAPP_ACCESS_TOKEN?.trim() ||
    undefined;

  const phoneNumberId =
    process.env.META_WA_PHONE_NUMBER_ID?.trim() ||
    process.env.META_WHATSAPP_PHONE_NUMBER_ID?.trim() ||
    undefined;

  const businessAccountId = process.env.META_WA_BUSINESS_ACCOUNT_ID?.trim() || undefined;

  const rawVersion = process.env.META_WA_API_VERSION?.trim() || "v26.0";
  const apiVersion = rawVersion.startsWith("v") ? rawVersion : `v${rawVersion}`;

  const defaultTemplateName = process.env.META_WA_TEMPLATE_NAME?.trim() || undefined;

  const rawMode = (process.env.META_WA_MODE || "TEST").trim().toUpperCase();
  const envMode: "TEST" | "LIVE" = rawMode === "LIVE" ? "LIVE" : "TEST";

  const rawRecipients =
    process.env.META_WA_TEST_RECIPIENT?.trim() ||
    process.env.META_WHATSAPP_TEST_RECIPIENTS?.trim() ||
    "";
  const testRecipients = parseRecipientList(rawRecipients);

  const verifyToken =
    process.env.META_WA_VERIFY_TOKEN?.trim() ||
    process.env.META_WHATSAPP_VERIFY_TOKEN?.trim() ||
    undefined;

  const appSecret =
    process.env.META_WA_APP_SECRET?.trim() ||
    process.env.META_WHATSAPP_APP_SECRET?.trim() ||
    undefined;

  return {
    accessToken,
    phoneNumberId,
    businessAccountId,
    apiVersion,
    defaultTemplateName,
    envMode,
    testRecipients,
    verifyToken,
    appSecret,
    isConfigured: Boolean(accessToken && phoneNumberId),
  };
}
