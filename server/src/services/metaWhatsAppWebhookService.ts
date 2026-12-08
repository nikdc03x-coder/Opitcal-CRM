import crypto from "node:crypto";
import { prisma } from "../config/database";
import { getMetaWhatsAppConfig } from "../config/metaWhatsAppConfig";

export interface WebhookVerificationQuery {
  "hub.mode"?: string;
  "hub.verify_token"?: string;
  "hub.challenge"?: string;
}

/**
 * Validates Meta Webhook handshake challenge.
 */
export function verifyMetaWebhookHandshake(query: WebhookVerificationQuery): string | null {
  const mode = query["hub.mode"];
  const token = query["hub.verify_token"];
  const challenge = query["hub.challenge"];

  const expectedToken = getMetaWhatsAppConfig().verifyToken;
  if (!expectedToken) {
    return null;
  }

  if (mode === "subscribe" && token === expectedToken && challenge) {
    return challenge;
  }
  return null;
}

/**
 * Validates Meta HMAC SHA256 signature if app secret is set.
 */
export function verifyMetaSignature(rawBody: string, signatureHeader?: string): boolean {
  const appSecret = getMetaWhatsAppConfig().appSecret;
  if (!appSecret) {
    // Fail closed in production; allow unsigned payloads only in local dev/test without a secret.
    return process.env.NODE_ENV !== "production";
  }
  if (!signatureHeader || !signatureHeader.startsWith("sha256=")) {
    return false;
  }
  const signature = signatureHeader.substring(7);
  if (!/^[a-f0-9]{64}$/i.test(signature)) {
    return false;
  }
  const hmac = crypto.createHmac("sha256", appSecret).update(rawBody).digest("hex");
  const sigBuf = Buffer.from(signature, "hex");
  const hmacBuf = Buffer.from(hmac, "hex");
  if (sigBuf.length !== hmacBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(sigBuf, hmacBuf);
}

/**
 * Processes delivery status updates from Meta WhatsApp Cloud API webhooks.
 * Updates message status to DELIVERED, SENT, or FAILED.
 * Also checks for inbound opt-out keyword messages (e.g. STOP, UNSUBSCRIBE).
 */
export async function processMetaWebhookEvent(
  payload: any,
): Promise<{ handled: boolean; detail?: string }> {
  if (!payload || typeof payload !== "object" || payload.object !== "whatsapp_business_account") {
    return { handled: false, detail: "Not a whatsapp_business_account payload" };
  }

  const entries = payload.entry || [];
  for (const entry of entries) {
    const changes = entry.changes || [];
    for (const change of changes) {
      const value = change.value;
      if (!value) continue;

      // 1. Handle message statuses (delivered, read, failed, sent)
      const statuses = value.statuses || [];
      for (const st of statuses) {
        const metaId = st.id;
        const statusString = (st.status || "").toLowerCase();

        if (metaId) {
          const attempt = await prisma.reminderAttempt.findUnique({
            where: { metaMessageId: metaId },
          });

          if (attempt) {
            if (statusString === "delivered" || statusString === "read") {
              await prisma.reminderAttempt.update({
                where: { id: attempt.id },
                data: {
                  status: "DELIVERED",
                  deliveredAt: new Date(Number(st.timestamp) * 1000 || Date.now()),
                },
              });
            } else if (statusString === "failed") {
              const errMsg =
                st.errors?.[0]?.message ||
                st.errors?.[0]?.title ||
                "Meta reported delivery failure";
              await prisma.reminderAttempt.update({
                where: { id: attempt.id },
                data: {
                  status: "FAILED",
                  failedAt: new Date(Number(st.timestamp) * 1000 || Date.now()),
                  failureReason: errMsg,
                },
              });
            }
          }
        }
      }

      // 2. Handle inbound messages for dynamic opt-out keywords (e.g. STOP, UNSUBSCRIBE, CANCEL)
      const messages = value.messages || [];
      if (messages.length > 0) {
        const setting = await prisma.shopReminderSetting.findFirst({
          select: { optOutKeywords: true },
        });
        const keywords = (setting?.optOutKeywords || "STOP,UNSUBSCRIBE,CANCEL")
          .split(",")
          .map((k) => k.trim().toUpperCase())
          .filter(Boolean);

        for (const msg of messages) {
          const fromNumber = typeof msg?.from === "string" ? msg.from.trim() : "";
          if (!fromNumber) continue;
          const textBody = (typeof msg.text?.body === "string" ? msg.text.body : "")
            .trim()
            .toUpperCase();
          const words = textBody.split(/\s+/);

          if (keywords.some((kw) => textBody === kw || words.includes(kw))) {
            // Opt out every active customer profile sharing this WhatsApp mobile number.
            const cleanPhone = fromNumber.replace(/^91/, "");
            const matchingCustomers = await prisma.customer.findMany({
              where: {
                isActive: true,
                deletedAt: null,
                OR: [
                  { mobNumber: fromNumber },
                  { mobNumber: cleanPhone },
                  { mobNumber: `+${fromNumber}` },
                  { mobNumber: `+91${cleanPhone}` },
                ],
              },
              select: { id: true },
            });

            if (matchingCustomers.length > 0) {
              const customerIds = matchingCustomers.map((c) => c.id);
              const now = new Date();
              for (const customer of matchingCustomers) {
                await prisma.customerCommunicationConsent.upsert({
                  where: { customerId: customer.id },
                  create: {
                    customerId: customer.id,
                    status: "OPTED_OUT",
                    source: "WHATSAPP_INBOUND_STOP",
                    notes: `Customer sent '${textBody}' via WhatsApp`,
                    optedOutAt: now,
                  },
                  update: {
                    status: "OPTED_OUT",
                    source: "WHATSAPP_INBOUND_STOP",
                    notes: `Customer sent '${textBody}' via WhatsApp`,
                    optedOutAt: now,
                  },
                });
              }

              await prisma.reminderSequence.updateMany({
                where: {
                  customerId: { in: customerIds },
                  status: { in: ["SCHEDULED", "IN_PROGRESS", "PAUSED"] },
                },
                data: {
                  status: "CANCELLED",
                  cancelledAt: now,
                  cancellationReason: "CUSTOMER_OPT_OUT",
                },
              });

              await prisma.reminderAttempt.updateMany({
                where: {
                  sequence: { customerId: { in: customerIds } },
                  status: "PENDING",
                },
                data: { status: "CANCELLED" },
              });
            }
          }
        }
      }
    }
  }

  return { handled: true };
}
