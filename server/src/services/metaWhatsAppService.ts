import { prisma } from "../config/database";
import { getMetaWhatsAppConfig } from "../config/metaWhatsAppConfig";
import { normalizeWhatsAppNumber, templateUsesVariables } from "./reminderUtils";
import { formatShopDate } from "../utils/date";
import { HttpError } from "../utils/errors";

export interface MetaSendOptions {
  attemptId: string;
  adminUsername: string;
  customMessage?: string;
}

export interface MetaSendResult {
  success: boolean;
  messageId?: string;
  recipientPhone: string;
  status: "ACCEPTED" | "FAILED";
  mode: "META_TEST" | "META_LIVE";
  errorCode?: number;
  error?: string;
}

export interface DirectTestSendResult {
  success: boolean;
  httpStatus?: number;
  messageId?: string;
  recipientPhone: string;
  templateUsed: string;
  errorCode?: number;
  error?: string;
}

/**
 * Returns allowed test recipient phone numbers configured in backend environment.
 * Parsed from META_WA_TEST_RECIPIENT or META_WHATSAPP_TEST_RECIPIENTS.
 */
export function getMetaTestAllowedRecipients(): string[] {
  return getMetaWhatsAppConfig().testRecipients;
}

export function buildMetaMessagePayload(params: {
  recipientPhone: string;
  messageBody: string;
  templateName?: string | null;
  languageCode?: string | null;
  templateBodyText?: string | null;
  customerName?: string;
  purchaseDate?: string;
  storeName?: string;
}) {
  const { recipientPhone, messageBody, templateName, languageCode, templateBodyText } = params;

  if (templateName && templateName.trim()) {
    const cleanName = templateName.trim();
    const useVars = cleanName !== "hello_world" && templateUsesVariables(templateBodyText);
    const resolvedLang = languageCode?.trim() || (cleanName === "hello_world" ? "en_US" : "en");

    return {
      messaging_product: "whatsapp",
      to: recipientPhone,
      type: "template",
      template: {
        name: cleanName,
        language: { code: resolvedLang },
        ...(useVars
          ? {
              components: [
                {
                  type: "body",
                  parameters: [
                    { type: "text", text: params.customerName || "Valued Customer" },
                    { type: "text", text: params.purchaseDate || "6 months ago" },
                    { type: "text", text: params.storeName || "Harshu Chasma Ghar" },
                  ],
                },
              ],
            }
          : {}),
      },
    };
  }

  return {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: recipientPhone,
    type: "text",
    text: {
      preview_url: false,
      body: messageBody,
    },
  };
}

/**
 * Sends a reminder via Meta WhatsApp Cloud API (server-side only).
 * Supports both META_TEST (enforces test recipient allowlist) and META_LIVE.
 */
export async function sendMetaCloudApiReminder(options: MetaSendOptions): Promise<MetaSendResult> {
  const { attemptId, adminUsername } = options;

  const attempt = await prisma.reminderAttempt.findUnique({
    where: { id: attemptId },
    include: {
      sequence: {
        include: {
          customer: { include: { consent: true } },
          purchaseRecord: true,
          shop: { include: { reminderSetting: true } },
        },
      },
      template: true,
    },
  });

  if (!attempt) {
    throw new HttpError("Reminder attempt not found", 404);
  }

  const shopMode = attempt.sequence.shop.reminderSetting?.mode || "DISABLED";
  if (shopMode !== "META_TEST" && shopMode !== "META_LIVE") {
    throw new HttpError(
      `Sending via Meta Cloud API is blocked because shop mode is ${shopMode}. Switch to META_TEST or META_LIVE.`,
      403,
    );
  }

  const isLiveMode = shopMode === "META_LIVE";
  const sendingChannel = isLiveMode ? "META_CLOUD_API_LIVE" : "META_CLOUD_API_TEST";

  if (attempt.sequence.customer.consent?.status === "OPTED_OUT") {
    throw new HttpError(
      "Cannot send reminder: Customer has opted out of WhatsApp communications.",
      400,
    );
  }

  const norm = normalizeWhatsAppNumber(attempt.recipientPhone);
  if (!norm.isValid || !norm.normalized) {
    await prisma.reminderAttempt.update({
      where: { id: attemptId },
      data: {
        status: "FAILED",
        failedAt: new Date(),
        failureReason: norm.error || "Invalid phone number",
        channel: sendingChannel,
      },
    });
    return {
      success: false,
      recipientPhone: attempt.recipientPhone,
      status: "FAILED",
      mode: shopMode,
      error: norm.error || "Invalid phone number",
    };
  }

  const config = getMetaWhatsAppConfig();

  if (!isLiveMode && !config.testRecipients.includes(norm.normalized)) {
    const errorMsg = `Test sandbox block: Recipient ${norm.normalized} is not in META_WA_TEST_RECIPIENT. Add this number in Meta for Developers & .env, or use Manual Mode.`;
    await prisma.reminderAttempt.update({
      where: { id: attemptId },
      data: {
        status: "FAILED",
        failedAt: new Date(),
        failureReason: errorMsg,
        channel: sendingChannel,
      },
    });
    return {
      success: false,
      recipientPhone: norm.normalized,
      status: "FAILED",
      mode: shopMode,
      error: errorMsg,
    };
  }

  if (!config.accessToken || !config.phoneNumberId) {
    const errorMsg =
      "Meta WhatsApp Cloud API credentials (META_WA_ACCESS_TOKEN, META_WA_PHONE_NUMBER_ID) are not configured in server/.env.";
    await prisma.reminderAttempt.update({
      where: { id: attemptId },
      data: {
        status: "FAILED",
        failedAt: new Date(),
        failureReason: errorMsg,
        channel: sendingChannel,
      },
    });
    return {
      success: false,
      recipientPhone: norm.normalized,
      status: "FAILED",
      mode: shopMode,
      error: errorMsg,
    };
  }

  const claimed = await prisma.reminderAttempt.updateMany({
    where: {
      id: attemptId,
      status: { in: ["PENDING", "FAILED"] },
    },
    data: {
      status: "ACCEPTED",
      channel: sendingChannel,
      failureReason: null,
      metaErrorCode: null,
    },
  });

  if (claimed.count === 0) {
    throw new HttpError("Attempt has already been sent or is currently sending.", 409);
  }

  const messageToSend = options.customMessage?.trim() || attempt.messageContent;
  if (options.customMessage?.trim() && options.customMessage.trim() !== attempt.messageContent) {
    await prisma.reminderAttempt.update({
      where: { id: attempt.id },
      data: { messageContent: messageToSend },
    });
  }

  const storeName =
    attempt.sequence.shop?.name && !attempt.sequence.shop.name.includes("Demo")
      ? attempt.sequence.shop.name
      : "Harshu Chasma Ghar";

  const purchaseDateStr = attempt.sequence.purchaseRecord?.purchaseDate
    ? formatShopDate(attempt.sequence.purchaseRecord.purchaseDate)
    : "6 months ago";

  const templateName = attempt.template?.metaTemplateName?.trim() || config.defaultTemplateName;

  const payload = buildMetaMessagePayload({
    recipientPhone: norm.normalized,
    messageBody: messageToSend,
    templateName,
    languageCode: attempt.template?.languageCode,
    templateBodyText: attempt.template?.bodyText,
    customerName: attempt.sequence.customer.name,
    purchaseDate: purchaseDateStr,
    storeName,
  });

  try {
    const url = `https://graph.facebook.com/${config.apiVersion}/${config.phoneNumberId}/messages`;
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    const data = (await response.json()) as {
      messages?: Array<{ id?: string }>;
      error?: { message?: string; code?: number; error_data?: { details?: string } };
    };

    if (!response.ok || data.error) {
      const errCode = data.error?.code;
      const details = data.error?.error_data?.details ? ` (${data.error.error_data.details})` : "";
      const errMsg = `${data.error?.message || `Meta API HTTP ${response.status}`}${details}`;

      await prisma.reminderAttempt.update({
        where: { id: attemptId },
        data: {
          status: "FAILED",
          failedAt: new Date(),
          failureReason: errMsg,
          metaErrorCode: errCode ?? null,
          channel: sendingChannel,
        },
      });
      return {
        success: false,
        recipientPhone: norm.normalized,
        status: "FAILED",
        mode: shopMode,
        errorCode: errCode,
        error: errMsg,
      };
    }

    const messageId = data.messages?.[0]?.id;
    await prisma.reminderAttempt.update({
      where: { id: attemptId },
      data: {
        status: "ACCEPTED",
        sentAt: new Date(),
        metaMessageId: messageId,
        metaErrorCode: null,
        failureReason: null,
        channel: sendingChannel,
        manualConfirmedBy: `${isLiveMode ? "API_LIVE" : "API_TEST"}:${adminUsername}`,
      },
    });

    return {
      success: true,
      messageId,
      recipientPhone: norm.normalized,
      status: "ACCEPTED",
      mode: shopMode,
    };
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : "Network error contacting Meta API";
    await prisma.reminderAttempt.update({
      where: { id: attemptId },
      data: {
        status: "FAILED",
        failedAt: new Date(),
        failureReason: errorMsg,
        channel: sendingChannel,
      },
    });
    return {
      success: false,
      recipientPhone: norm.normalized,
      status: "FAILED",
      mode: shopMode,
      error: errorMsg,
    };
  }
}

/**
 * Sends a direct diagnostic test message to the configured META_WA_TEST_RECIPIENT
 * without requiring an existing ReminderAttempt.
 */
export async function sendDirectMetaTestReminder(
  recipientOverride?: string,
  templateOverride?: string,
): Promise<DirectTestSendResult> {
  const config = getMetaWhatsAppConfig();
  const targetRaw = recipientOverride?.trim() || config.testRecipients[0] || "";
  const norm = normalizeWhatsAppNumber(targetRaw);

  if (!norm.isValid || !norm.normalized) {
    return {
      success: false,
      recipientPhone: targetRaw,
      templateUsed: templateOverride || config.defaultTemplateName || "hello_world",
      error:
        "No valid test recipient configured. Set META_WA_TEST_RECIPIENT in server/.env (e.g. 919876543210).",
    };
  }

  if (config.testRecipients.length > 0 && !config.testRecipients.includes(norm.normalized)) {
    return {
      success: false,
      recipientPhone: norm.normalized,
      templateUsed: templateOverride || config.defaultTemplateName || "hello_world",
      error: `Recipient ${norm.normalized} is not in META_WA_TEST_RECIPIENT allowlist.`,
    };
  }

  if (!config.accessToken || !config.phoneNumberId) {
    return {
      success: false,
      recipientPhone: norm.normalized,
      templateUsed: templateOverride || config.defaultTemplateName || "hello_world",
      error: "META_WA_ACCESS_TOKEN or META_WA_PHONE_NUMBER_ID is missing in server/.env.",
    };
  }

  const templateName = templateOverride?.trim() || config.defaultTemplateName || "hello_world";
  const payload = buildMetaMessagePayload({
    recipientPhone: norm.normalized,
    messageBody: "Test reminder from Optical CRM",
    templateName,
    languageCode: templateName === "hello_world" ? "en_US" : "en",
    templateBodyText:
      templateName === "hello_world" ? null : "{{customerName}} {{purchaseDate}} {{shopName}}",
    customerName: "Test Customer",
    purchaseDate: formatShopDate(new Date()),
    storeName: "Harshu Chasma Ghar",
  });

  try {
    const url = `https://graph.facebook.com/${config.apiVersion}/${config.phoneNumberId}/messages`;
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    const data = (await response.json()) as {
      messages?: Array<{ id?: string }>;
      error?: { message?: string; code?: number; error_data?: { details?: string } };
    };

    if (!response.ok || data.error) {
      const details = data.error?.error_data?.details ? ` (${data.error.error_data.details})` : "";
      return {
        success: false,
        httpStatus: response.status,
        recipientPhone: norm.normalized,
        templateUsed: templateName,
        errorCode: data.error?.code,
        error: `${data.error?.message || `Meta API HTTP ${response.status}`}${details}`,
      };
    }

    return {
      success: true,
      httpStatus: response.status,
      messageId: data.messages?.[0]?.id,
      recipientPhone: norm.normalized,
      templateUsed: templateName,
    };
  } catch (err: unknown) {
    return {
      success: false,
      recipientPhone: norm.normalized,
      templateUsed: templateName,
      error: err instanceof Error ? err.message : "Network error contacting Meta API",
    };
  }
}
