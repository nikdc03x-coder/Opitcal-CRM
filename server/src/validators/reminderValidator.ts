import { z } from "zod";
import { HttpError } from "../utils/errors";

export const reminderUuidSchema = z.string().uuid();

export const reminderSequencesQuerySchema = z.object({
  status: z.enum(["SCHEDULED", "IN_PROGRESS", "COMPLETED", "CANCELLED", "PAUSED"]).optional(),
  search: z.string().trim().max(150).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const reminderHistoryQuerySchema = z.object({
  status: z.enum(["ACCEPTED", "SENT", "DELIVERED", "FAILED", "CANCELLED"]).optional(),
  search: z.string().trim().max(150).optional(),
});

export const confirmManualSchema = z.object({
  attemptId: reminderUuidSchema,
  customMessage: z.string().max(4096).optional(),
  nextCheckupDate: z.string().trim().max(40).optional(),
});

export const sendMetaTestSchema = z.object({
  attemptId: reminderUuidSchema,
  customMessage: z.string().max(4096).optional(),
});

export const sendDirectMetaTestSchema = z.object({
  recipientPhone: z.string().trim().max(30).optional(),
  templateName: z.string().trim().max(150).optional(),
});

export const sendEarlyReminderSchema = z.object({
  customerId: reminderUuidSchema,
});

export const bulkCancelSequencesSchema = z.object({
  sequenceIds: z.array(reminderUuidSchema).min(1).max(100),
});

export const rescheduleAttemptSchema = z.object({
  newDate: z.string().trim().min(1).max(40),
});

export const reminderSettingsSchema = z.object({
  mode: z.enum(["DISABLED", "MANUAL_FREE", "META_TEST", "META_LIVE"]).optional(),
  optOutKeywords: z.string().trim().min(1).max(500).optional(),
});

export const reminderTemplateUpdateSchema = z.object({
  title: z.string().trim().min(1).max(150).optional(),
  bodyText: z.string().trim().min(1).max(4096).optional(),
  metaTemplateName: z.string().trim().max(150).nullable().optional(),
  isActive: z.boolean().optional(),
});

export const reminderConsentSchema = z.object({
  customerId: reminderUuidSchema,
  status: z.enum(["OPTED_IN", "OPTED_OUT", "UNSPECIFIED"]),
  notes: z.string().trim().max(500).nullable().optional(),
});

export function parseReminderBody<T>(schema: z.ZodType<T>, raw: unknown, fallback: string): T {
  const result = schema.safeParse(raw);
  if (!result.success) {
    throw new HttpError(result.error.issues[0]?.message || fallback, 400);
  }
  return result.data;
}

export function parseReminderUuid(raw: unknown, label = "ID"): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const result = reminderUuidSchema.safeParse(value);
  if (!result.success) {
    throw new HttpError(`Invalid ${label}.`, 400);
  }
  return result.data;
}
