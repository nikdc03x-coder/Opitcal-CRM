import { Request, Response, NextFunction } from "express";
import { hasValidJobSecret } from "../config/authConfig";
import { prisma } from "../config/database";
import { syncReminderEligibility } from "../services/reminderEligibilityService";
import {
  confirmManualReminderSend,
  advanceSequenceAfterMetaApiSend,
} from "../services/reminderSequenceService";
import {
  sendMetaCloudApiReminder,
  sendDirectMetaTestReminder,
  getMetaTestAllowedRecipients,
} from "../services/metaWhatsAppService";
import { getMetaWhatsAppConfig } from "../config/metaWhatsAppConfig";
import { getShopId } from "../services/shopService";
import {
  ensureDefaultShortLinks,
  getPublicAppBaseUrl,
  getShopShortLinkVariables,
  invalidateShortLinkVariablesCache,
  sanitizeShortLinkSlug,
  validateShortLinkTargetUrl,
} from "../services/shortLinkService";
import { cachedRead } from "../utils/readCache";
import {
  verifyMetaWebhookHandshake,
  verifyMetaSignature,
  processMetaWebhookEvent,
} from "../services/metaWhatsAppWebhookService";
import {
  buildWhatsAppClickToChatUrl,
  renderReminderTemplate,
  normalizeWhatsAppNumber,
  classifyReminderBucket,
  DEFAULT_REMINDER_TEMPLATES,
} from "../services/reminderUtils";
import { HttpError } from "../utils/errors";
import { shopToday, shopAddDays, formatShopDate } from "../utils/date";
import {
  bulkCancelSequencesSchema,
  confirmManualSchema,
  parseReminderBody,
  parseReminderUuid,
  reminderConsentSchema,
  reminderHistoryQuerySchema,
  reminderSequencesQuerySchema,
  reminderSettingsSchema,
  reminderTemplateUpdateSchema,
  rescheduleAttemptSchema,
  sendDirectMetaTestSchema,
  sendEarlyReminderSchema,
  sendMetaTestSchema,
} from "../validators/reminderValidator";

/**
 * Helper to get active shop for request.
 */
async function getShopIdForRequest(_req: Request): Promise<string> {
  return getShopId();
}

/**
 * GET /api/reminders/dashboard
 * Returns summary stats, current mode, and counts for Harshu Chasma Ghar dashboard.
 */
export async function getReminderDashboardHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const shopId = await getShopIdForRequest(req);
    const data = await cachedRead(`reminders:dashboard:${shopId}`, 15_000, async () => {
      const today = shopToday();
      const tomorrow = shopAddDays(1);
      const plus7End = shopAddDays(8);
      const plus30End = shopAddDays(31);

      type AttemptStatsRow = {
        overdue: bigint;
        due_today: bigint;
        upcoming_7d: bigint;
        upcoming_30d: bigint;
        upcoming_total: bigint;
        confirmed_sent: bigint;
        failed_count: bigint;
        step1_due: bigint;
        step2_due: bigint;
        step3_due: bigint;
      };

      const [setting, templates, sequenceGroups, attemptStatsRows, shortLinksInfo] =
        await Promise.all([
          prisma.shopReminderSetting.findUnique({ where: { shopId } }),
          prisma.reminderTemplate.findMany({ where: { shopId }, orderBy: { stepNumber: "asc" } }),
          prisma.reminderSequence.groupBy({
            by: ["status"],
            where: { shopId },
            _count: { _all: true },
          }),
          prisma.$queryRaw<AttemptStatsRow[]>`
            SELECT
              COUNT(*) FILTER (
                WHERE ra.status = 'PENDING'
                  AND rs.status IN ('SCHEDULED', 'IN_PROGRESS')
                  AND ra."scheduledFor" < ${today}
              ) AS overdue,
              COUNT(*) FILTER (
                WHERE ra.status = 'PENDING'
                  AND rs.status IN ('SCHEDULED', 'IN_PROGRESS')
                  AND ra."scheduledFor" >= ${today}
                  AND ra."scheduledFor" < ${tomorrow}
              ) AS due_today,
              COUNT(*) FILTER (
                WHERE ra.status = 'PENDING'
                  AND rs.status IN ('SCHEDULED', 'IN_PROGRESS')
                  AND ra."scheduledFor" >= ${tomorrow}
                  AND ra."scheduledFor" < ${plus7End}
              ) AS upcoming_7d,
              COUNT(*) FILTER (
                WHERE ra.status = 'PENDING'
                  AND rs.status IN ('SCHEDULED', 'IN_PROGRESS')
                  AND ra."scheduledFor" >= ${tomorrow}
                  AND ra."scheduledFor" < ${plus30End}
              ) AS upcoming_30d,
              COUNT(*) FILTER (
                WHERE ra.status = 'PENDING'
                  AND rs.status IN ('SCHEDULED', 'IN_PROGRESS')
                  AND ra."scheduledFor" >= ${tomorrow}
              ) AS upcoming_total,
              COUNT(*) FILTER (
                WHERE ra.status IN ('ACCEPTED', 'SENT', 'DELIVERED')
              ) AS confirmed_sent,
              COUNT(*) FILTER (
                WHERE ra.status = 'FAILED'
              ) AS failed_count,
              COUNT(*) FILTER (
                WHERE ra.status = 'PENDING'
                  AND rs.status IN ('SCHEDULED', 'IN_PROGRESS')
                  AND ra."scheduledFor" < ${tomorrow}
                  AND ra."stepNumber" = 1
              ) AS step1_due,
              COUNT(*) FILTER (
                WHERE ra.status = 'PENDING'
                  AND rs.status IN ('SCHEDULED', 'IN_PROGRESS')
                  AND ra."scheduledFor" < ${tomorrow}
                  AND ra."stepNumber" = 2
              ) AS step2_due,
              COUNT(*) FILTER (
                WHERE ra.status = 'PENDING'
                  AND rs.status IN ('SCHEDULED', 'IN_PROGRESS')
                  AND ra."scheduledFor" < ${tomorrow}
                  AND ra."stepNumber" = 3
              ) AS step3_due
            FROM "ReminderAttempt" ra
            INNER JOIN "ReminderSequence" rs ON rs.id = ra."sequenceId"
            WHERE rs."shopId" = ${shopId}
          `,
          getShopShortLinkVariables(shopId),
        ]);

      const seqCountByStatus = new Map<string, number>();
      for (const row of sequenceGroups) {
        seqCountByStatus.set(row.status, row._count._all);
      }

      const completedCount = seqCountByStatus.get("COMPLETED") ?? 0;
      const pausedCount = seqCountByStatus.get("PAUSED") ?? 0;
      const cancelledCount = seqCountByStatus.get("CANCELLED") ?? 0;
      const totalEligibleCount =
        (seqCountByStatus.get("SCHEDULED") ?? 0) +
        (seqCountByStatus.get("IN_PROGRESS") ?? 0) +
        pausedCount;

      const agg = attemptStatsRows[0];
      const overdueCount = Number(agg?.overdue ?? 0);
      const dueTodayCount = Number(agg?.due_today ?? 0);
      const dueCount = overdueCount + dueTodayCount;
      const upcoming7dCount = Number(agg?.upcoming_7d ?? 0);
      const upcoming30dCount = Number(agg?.upcoming_30d ?? 0);
      const upcomingCount = Number(agg?.upcoming_total ?? 0);
      const confirmedSentCount = Number(agg?.confirmed_sent ?? 0);
      const failedCount = Number(agg?.failed_count ?? 0);

      const allowedTestRecipients = getMetaTestAllowedRecipients();
      const metaCfg = getMetaWhatsAppConfig();

      return {
        mode: setting?.mode || "MANUAL_FREE",
        optOutKeywords: setting?.optOutKeywords || "STOP,UNSUBSCRIBE,CANCEL",
        templates,
        allowedTestRecipients,
        shortLinksConfig: {
          baseUrl: shortLinksInfo.baseUrl,
          isLocalhost: shortLinksInfo.isLocalhost,
          reviewLink: shortLinksInfo.reviewLink,
          instaLink: shortLinksInfo.instaLink,
        },
        metaConfig: {
          isConfigured: metaCfg.isConfigured,
          apiVersion: metaCfg.apiVersion,
          envMode: metaCfg.envMode,
          defaultTemplateName: metaCfg.defaultTemplateName || null,
        },
        stats: {
          totalEligible: totalEligibleCount,
          due: dueCount,
          overdue: overdueCount,
          dueToday: dueTodayCount,
          upcoming: upcomingCount,
          upcoming7d: upcoming7dCount,
          upcoming30d: upcoming30dCount,
          confirmedSent: confirmedSentCount,
          paused: pausedCount,
          cancelled: cancelledCount,
          completed: completedCount,
          failedOrUnresolved: failedCount,
          stepCounts: {
            step1: Number(agg?.step1_due ?? 0),
            step2: Number(agg?.step2_due ?? 0),
            step3: Number(agg?.step3_due ?? 0),
          },
        },
        syncedAt: new Date().toISOString(),
      };
    });

    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/reminders/due
 * Retrieves paginated due reminder attempts ready to be sent (due <= today).
 */
export async function getDueRemindersHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const shopId = await getShopIdForRequest(req);
    const search = (req.query.search as string | undefined)?.trim();
    const rawPage = Number(req.query.page);
    const rawLimit = Number(req.query.limit);
    const page = Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1;
    const limit = Number.isInteger(rawLimit) && rawLimit >= 1 ? Math.min(rawLimit, 200) : 100;
    const skip = (page - 1) * limit;

    const loadDuePage = async () => {
      const today = shopToday();
      const tomorrow = shopAddDays(1);

      const where: any = {
        sequence: { shopId, status: { in: ["SCHEDULED", "IN_PROGRESS"] } },
        status: "PENDING",
        scheduledFor: { lt: tomorrow },
      };

      if (search) {
        where.sequence.customer = {
          OR: [
            { name: { contains: search, mode: "insensitive" } },
            { mobNumber: { contains: search } },
          ],
        };
      }

      const [dueAttempts, totalCount, shortVars] = await Promise.all([
        prisma.reminderAttempt.findMany({
          where,
          select: {
            id: true,
            sequenceId: true,
            stepNumber: true,
            scheduledFor: true,
            recipientPhone: true,
            messageContent: true,
            template: { select: { bodyText: true } },
            sequence: {
              select: {
                shop: { select: { name: true } },
                customer: {
                  select: {
                    id: true,
                    name: true,
                    mobNumber: true,
                    consent: { select: { status: true } },
                  },
                },
                purchaseRecord: {
                  select: { purchaseDate: true, specsType: true },
                },
              },
            },
          },
          orderBy: [{ scheduledFor: "asc" }, { stepNumber: "asc" }],
          skip,
          take: limit,
        }),
        prisma.reminderAttempt.count({ where }),
        getShopShortLinkVariables(shopId),
      ]);

      const data = dueAttempts.map((att) => {
        const cust = att.sequence.customer;
        const purchase = att.sequence.purchaseRecord;
        const storeName =
          att.sequence.shop?.name && !att.sequence.shop.name.includes("Demo")
            ? att.sequence.shop.name
            : "Harshu Chasma Ghar";
        const bodyTemplate = att.template?.bodyText || att.messageContent;
        const rendered = renderReminderTemplate(bodyTemplate, {
          customerName: cust.name,
          purchaseDate: purchase?.purchaseDate ? formatShopDate(purchase.purchaseDate) : undefined,
          specsType: purchase?.specsType || undefined,
          stepNumber: att.stepNumber,
          shopName: storeName,
          reviewLink: shortVars.reviewLink,
          instaLink: shortVars.instaLink,
        });

        const clickToChatUrl = buildWhatsAppClickToChatUrl(att.recipientPhone, rendered);
        const phoneNorm = normalizeWhatsAppNumber(att.recipientPhone);

        return {
          attemptId: att.id,
          sequenceId: att.sequenceId,
          stepNumber: att.stepNumber,
          scheduledFor: att.scheduledFor,
          bucket: classifyReminderBucket(att.scheduledFor, today),
          customerId: cust.id,
          customerName: cust.name,
          mobNumber: cust.mobNumber,
          normalizedPhone: phoneNorm.normalized,
          isValidPhone: phoneNorm.isValid,
          phoneError: phoneNorm.error,
          consentStatus: cust.consent?.status || "UNSPECIFIED",
          purchaseDate: purchase?.purchaseDate ?? null,
          renderedMessage: rendered,
          clickToChatUrl,
        };
      });

      return {
        data,
        totalCount,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(totalCount / limit)),
      };
    };

    const payload =
      !search && page === 1
        ? await cachedRead(`reminders:due:${shopId}:p1:${limit}`, 15_000, loadDuePage)
        : await loadDuePage();

    res.json({ success: true, ...payload });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/reminders/upcoming
 * Retrieves upcoming reminder attempts ready in future (scheduledFor > today).
 */
export async function getUpcomingRemindersHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const shopId = await getShopIdForRequest(req);
    const today = shopToday();
    const tomorrow = shopAddDays(1);
    const search = req.query.search as string | undefined;

    const where: any = {
      sequence: { shopId, status: { in: ["SCHEDULED", "IN_PROGRESS"] } },
      status: "PENDING",
      scheduledFor: { gte: tomorrow },
    };

    if (search && search.trim()) {
      where.sequence.customer = {
        OR: [
          { name: { contains: search.trim(), mode: "insensitive" } },
          { mobNumber: { contains: search.trim() } },
        ],
      };
    }

    const [upcomingAttempts, shortVars] = await Promise.all([
      prisma.reminderAttempt.findMany({
        where,
        select: {
          id: true,
          sequenceId: true,
          stepNumber: true,
          scheduledFor: true,
          recipientPhone: true,
          messageContent: true,
          template: { select: { bodyText: true } },
          sequence: {
            select: {
              shop: { select: { name: true } },
              customer: {
                select: {
                  id: true,
                  name: true,
                  mobNumber: true,
                  consent: { select: { status: true } },
                },
              },
              purchaseRecord: {
                select: { purchaseDate: true, specsType: true },
              },
            },
          },
        },
        orderBy: { scheduledFor: "asc" },
        take: 100,
      }),
      getShopShortLinkVariables(shopId),
    ]);

    const items = upcomingAttempts.map((att) => {
      const cust = att.sequence.customer;
      const purchase = att.sequence.purchaseRecord;
      const storeName =
        att.sequence.shop?.name && !att.sequence.shop.name.includes("Demo")
          ? att.sequence.shop.name
          : "Harshu Chasma Ghar";
      const bodyTemplate = att.template?.bodyText || att.messageContent;
      const rendered = renderReminderTemplate(bodyTemplate, {
        customerName: cust.name,
        purchaseDate: purchase?.purchaseDate ? formatShopDate(purchase.purchaseDate) : undefined,
        specsType: purchase?.specsType || undefined,
        stepNumber: att.stepNumber,
        shopName: storeName,
        reviewLink: shortVars.reviewLink,
        instaLink: shortVars.instaLink,
      });

      const clickToChatUrl = buildWhatsAppClickToChatUrl(att.recipientPhone, rendered);
      const phoneNorm = normalizeWhatsAppNumber(att.recipientPhone);

      return {
        attemptId: att.id,
        sequenceId: att.sequenceId,
        stepNumber: att.stepNumber,
        scheduledFor: att.scheduledFor,
        bucket: classifyReminderBucket(att.scheduledFor, today),
        customerId: cust.id,
        customerName: cust.name,
        mobNumber: cust.mobNumber,
        normalizedPhone: phoneNorm.normalized,
        isValidPhone: phoneNorm.isValid,
        phoneError: phoneNorm.error,
        consentStatus: cust.consent?.status || "UNSPECIFIED",
        purchaseDate: purchase?.purchaseDate ?? null,
        renderedMessage: rendered,
        clickToChatUrl,
      };
    });

    res.json({ success: true, data: items });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/reminders/sequences
 * List all sequences with filters and pagination.
 */
export async function getReminderSequencesHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const shopId = await getShopIdForRequest(req);
    const parsed = parseReminderBody(
      reminderSequencesQuerySchema,
      req.query,
      "Invalid reminder sequence query.",
    );
    const status = parsed.status;
    const search = parsed.search;
    const limit = parsed.limit ?? 50;

    const where: any = { shopId };
    if (status) {
      where.status = status;
    }
    if (search) {
      where.customer = {
        OR: [
          { name: { contains: search, mode: "insensitive" } },
          { mobNumber: { contains: search } },
        ],
      };
    }

    const sequences = await prisma.reminderSequence.findMany({
      where,
      select: {
        id: true,
        status: true,
        currentStep: true,
        eligibilityDate: true,
        cancellationReason: true,
        createdAt: true,
        customer: {
          select: {
            id: true,
            name: true,
            mobNumber: true,
            consent: { select: { status: true } },
          },
        },
        purchaseRecord: {
          select: {
            id: true,
            purchaseDate: true,
            specsType: true,
          },
        },
        attempts: {
          select: {
            id: true,
            stepNumber: true,
            status: true,
            channel: true,
            scheduledFor: true,
            sentAt: true,
            deliveredAt: true,
            failureReason: true,
            messageContent: true,
            manualConfirmedBy: true,
          },
          orderBy: { stepNumber: "asc" },
        },
      },
      orderBy: { createdAt: "desc" },
      take: limit,
    });

    res.json({ success: true, data: sequences });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/reminders/history
 * Retrieves sent, delivered, failed, or cancelled attempts.
 */
export async function getReminderHistoryHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const shopId = await getShopIdForRequest(req);
    const { search, status } = parseReminderBody(
      reminderHistoryQuerySchema,
      req.query,
      "Invalid reminder history query.",
    );

    const where: any = {
      sequence: { shopId },
      status: status ? status : { in: ["ACCEPTED", "SENT", "DELIVERED", "FAILED", "CANCELLED"] },
    };

    if (search && search.trim()) {
      where.sequence.customer = {
        OR: [
          { name: { contains: search.trim(), mode: "insensitive" } },
          { mobNumber: { contains: search.trim() } },
        ],
      };
    }

    const attempts = await prisma.reminderAttempt.findMany({
      where,
      select: {
        id: true,
        sequenceId: true,
        stepNumber: true,
        status: true,
        channel: true,
        scheduledFor: true,
        sentAt: true,
        deliveredAt: true,
        failedAt: true,
        failureReason: true,
        metaErrorCode: true,
        nextCheckupDate: true,
        recipientPhone: true,
        messageContent: true,
        manualConfirmedBy: true,
        sequence: {
          select: {
            customer: {
              select: { id: true, name: true, mobNumber: true },
            },
            purchaseRecord: {
              select: { purchaseDate: true, specsType: true },
            },
          },
        },
      },
      orderBy: [{ updatedAt: "desc" }],
      take: 100,
    });

    const items = attempts.map((att) => ({
      id: att.id,
      sequenceId: att.sequenceId,
      stepNumber: att.stepNumber,
      status: att.status,
      channel: att.channel,
      mode:
        att.channel === "META_CLOUD_API_LIVE"
          ? "META_LIVE"
          : att.channel === "META_CLOUD_API_TEST"
            ? "META_TEST"
            : "MANUAL",
      scheduledFor: att.scheduledFor,
      sentAt: att.sentAt,
      deliveredAt: att.deliveredAt,
      failedAt: att.failedAt,
      failureReason: att.failureReason,
      metaErrorCode: att.metaErrorCode,
      nextCheckupDate: att.nextCheckupDate,
      recipientPhone: att.recipientPhone,
      messageContent: att.messageContent,
      manualConfirmedBy: att.manualConfirmedBy,
      customer: {
        id: att.sequence.customer.id,
        name: att.sequence.customer.name,
        mobNumber: att.sequence.customer.mobNumber,
      },
      purchaseDate: att.sequence.purchaseRecord?.purchaseDate ?? null,
      specsType: att.sequence.purchaseRecord?.specsType ?? null,
    }));

    res.json({ success: true, data: items });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/reminders/sync
 * Manually or crontab-triggered eligibility sync.
 */
export async function syncRemindersHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const shopId = await getShopIdForRequest(req);
    const result = await syncReminderEligibility({ shopId });
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/reminders/confirm-manual
 * Mark a manual click-to-chat attempt as sent.
 */
export async function confirmManualSendHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const { attemptId, customMessage, nextCheckupDate } = parseReminderBody(
      confirmManualSchema,
      req.body,
      "Valid attemptId is required",
    );
    const adminUser =
      (typeof res.locals.adminUsername === "string" && res.locals.adminUsername) || "staff";
    const result = await confirmManualReminderSend({
      attemptId,
      adminUsername: adminUser,
      customMessage,
      nextCheckupDate,
    });
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/reminders/send-test
 * Sends via Meta Cloud API in META_TEST (allowlist) or META_LIVE mode.
 */
export async function sendTestMetaApiHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const { attemptId, customMessage } = parseReminderBody(
      sendMetaTestSchema,
      req.body,
      "Valid attemptId is required",
    );
    const adminUser =
      (typeof res.locals.adminUsername === "string" && res.locals.adminUsername) || "staff";
    const result = await sendMetaCloudApiReminder({
      attemptId,
      adminUsername: adminUser,
      customMessage,
    });

    if (result.success) {
      await advanceSequenceAfterMetaApiSend(attemptId);
    }

    res.json({ success: result.success, data: result });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/reminders/send-test-direct
 * Sends a direct diagnostic test message to META_WA_TEST_RECIPIENT.
 */
export async function sendDirectMetaTestHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const { recipientPhone, templateName } = parseReminderBody(
      sendDirectMetaTestSchema,
      req.body || {},
      "Invalid test recipient details.",
    );
    const result = await sendDirectMetaTestReminder(recipientPhone, templateName);
    res.json({ success: result.success, data: result });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/reminders/sequences/:id/pause
 */
export async function pauseSequenceHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const shopId = await getShopIdForRequest(req);
    const id = parseReminderUuid(req.params.id, "sequence ID");
    const existing = await prisma.reminderSequence.findFirst({ where: { id, shopId } });
    if (!existing) throw new HttpError("Reminder sequence not found", 404);
    const seq = await prisma.reminderSequence.update({
      where: { id: existing.id },
      data: {
        status: "PAUSED",
        pausedAt: new Date(),
      },
    });
    res.json({ success: true, data: seq });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/reminders/sequences/:id/resume
 */
export async function resumeSequenceHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const shopId = await getShopIdForRequest(req);
    const id = parseReminderUuid(req.params.id, "sequence ID");
    const existing = await prisma.reminderSequence.findFirst({ where: { id, shopId } });
    if (!existing) throw new HttpError("Reminder sequence not found", 404);
    const seq = await prisma.reminderSequence.update({
      where: { id: existing.id },
      data: {
        status: "SCHEDULED",
        pausedAt: null,
      },
    });
    res.json({ success: true, data: seq });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/reminders/sequences/:id/cancel
 */
export async function cancelSequenceHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const shopId = await getShopIdForRequest(req);
    const id = parseReminderUuid(req.params.id, "sequence ID");
    const existing = await prisma.reminderSequence.findFirst({ where: { id, shopId } });
    if (!existing) throw new HttpError("Reminder sequence not found", 404);
    const seq = await prisma.reminderSequence.update({
      where: { id: existing.id },
      data: {
        status: "CANCELLED",
        cancelledAt: new Date(),
        cancellationReason: "MANUALLY_CANCELLED",
      },
    });
    await prisma.reminderAttempt.updateMany({
      where: { sequenceId: existing.id, status: "PENDING" },
      data: { status: "CANCELLED" },
    });
    res.json({ success: true, data: seq });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/reminders/sequences/:id/complete
 * 1-tap "Customer Visited / Complete Sequence" to stop further follow-up reminders.
 */
export async function completeSequenceHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const shopId = await getShopIdForRequest(req);
    const id = parseReminderUuid(req.params.id, "sequence ID");
    const existing = await prisma.reminderSequence.findFirst({ where: { id, shopId } });
    if (!existing) throw new HttpError("Reminder sequence not found", 404);
    const seq = await prisma.reminderSequence.update({
      where: { id: existing.id },
      data: {
        status: "COMPLETED",
        completedAt: new Date(),
      },
    });
    await prisma.reminderAttempt.updateMany({
      where: { sequenceId: existing.id, status: "PENDING" },
      data: { status: "CANCELLED" },
    });
    res.json({ success: true, data: seq });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/reminders/short-links
 */
export async function getShortLinksHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const shopId = await getShopIdForRequest(req);
    await ensureDefaultShortLinks(shopId);
    const { baseUrl, isLocalhost } = getPublicAppBaseUrl();
    const links = await prisma.shortLink.findMany({
      where: { shopId },
      orderBy: { createdAt: "asc" },
    });
    res.json({
      success: true,
      data: {
        baseUrl,
        isLocalhost,
        links: links.map((l) => ({
          ...l,
          shortUrl: `${baseUrl}/r/${l.slug}`,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/reminders/short-links
 */
export async function createShortLinkHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const shopId = await getShopIdForRequest(req);
    const { slug: rawSlug, title, targetUrl, isActive } = req.body || {};
    const slug = sanitizeShortLinkSlug(String(rawSlug || ""));
    if (!slug) {
      throw new HttpError("Valid slug (lowercase letters, numbers, hyphens) is required", 400);
    }
    const cleanUrl = validateShortLinkTargetUrl(String(targetUrl || ""));
    const cleanTitle = String(title || slug).trim();

    const created = await prisma.shortLink.create({
      data: {
        shopId,
        slug,
        title: cleanTitle,
        targetUrl: cleanUrl,
        isActive: isActive !== undefined ? Boolean(isActive) : true,
      },
    });
    invalidateShortLinkVariablesCache(shopId);
    const { baseUrl } = getPublicAppBaseUrl();
    res.status(201).json({
      success: true,
      data: { ...created, shortUrl: `${baseUrl}/r/${created.slug}` },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * PUT /api/reminders/short-links/:id
 */
export async function updateShortLinkHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const shopId = await getShopIdForRequest(req);
    const id = parseReminderUuid(req.params.id, "short link ID");

    const existing = await prisma.shortLink.findFirst({ where: { id, shopId } });
    if (!existing) {
      throw new HttpError("Short link not found", 404);
    }

    const { slug: rawSlug, title, targetUrl, isActive } = req.body || {};
    const data: { slug?: string; title?: string; targetUrl?: string; isActive?: boolean } = {};
    if (rawSlug !== undefined) {
      const cleanSlug = sanitizeShortLinkSlug(String(rawSlug));
      if (!cleanSlug) {
        throw new HttpError("Valid slug (lowercase letters, numbers, hyphens) is required", 400);
      }
      data.slug = cleanSlug;
    }
    if (title !== undefined) {
      data.title = String(title).trim() || existing.title;
    }
    if (targetUrl !== undefined) {
      data.targetUrl = validateShortLinkTargetUrl(String(targetUrl));
    }
    if (isActive !== undefined) {
      data.isActive = Boolean(isActive);
    }

    const updated = await prisma.shortLink.update({
      where: { id },
      data,
    });
    invalidateShortLinkVariablesCache(shopId);
    const { baseUrl } = getPublicAppBaseUrl();
    res.json({
      success: true,
      data: { ...updated, shortUrl: `${baseUrl}/r/${updated.slug}` },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/reminders/sequences/bulk-cancel
 * Bulk cancel multiple sequences and their pending attempts.
 */
export async function bulkCancelSequencesHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const shopId = await getShopIdForRequest(req);
    const { sequenceIds } = parseReminderBody(
      bulkCancelSequencesSchema,
      req.body,
      "sequenceIds array is required and must not be empty",
    );

    const cancelledCount = await prisma.reminderSequence.updateMany({
      where: {
        id: { in: sequenceIds },
        shopId,
        status: { in: ["SCHEDULED", "IN_PROGRESS", "PAUSED"] },
      },
      data: {
        status: "CANCELLED",
        cancelledAt: new Date(),
        cancellationReason: "MANUALLY_CANCELLED",
      },
    });

    await prisma.reminderAttempt.updateMany({
      where: {
        sequenceId: { in: sequenceIds },
        sequence: { shopId },
        status: "PENDING",
      },
      data: {
        status: "CANCELLED",
      },
    });

    res.json({ success: true, data: { cancelled: cancelledCount.count } });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/reminders/attempts/:id/reschedule
 * Reschedule an attempt for a specific customer.
 */
export async function rescheduleAttemptHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const id = parseReminderUuid(req.params.id, "attempt ID");
    const { newDate } = parseReminderBody(rescheduleAttemptSchema, req.body, "newDate is required");

    const parsedDate = new Date(newDate);
    if (isNaN(parsedDate.getTime())) {
      throw new HttpError("Invalid date provided", 400);
    }

    const shopId = await getShopIdForRequest(req);
    const attempt = await prisma.reminderAttempt.findFirst({
      where: { id, sequence: { shopId } },
      include: { sequence: true },
    });

    if (!attempt) {
      throw new HttpError("Reminder attempt not found", 404);
    }

    const updated = await prisma.reminderAttempt.update({
      where: { id },
      data: {
        scheduledFor: parsedDate,
        status: "PENDING",
      },
    });

    // If sequence was paused, reactivate to SCHEDULED
    if (attempt.sequence.status === "PAUSED") {
      await prisma.reminderSequence.update({
        where: { id: attempt.sequenceId },
        data: { status: "SCHEDULED", pausedAt: null },
      });
    }

    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

/**
 * PUT /api/reminders/settings
 * Updates sending mode and opt-out keywords.
 */
export async function updateReminderSettingsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const shopId = await getShopIdForRequest(req);
    const { mode, optOutKeywords } = parseReminderBody(
      reminderSettingsSchema,
      req.body,
      "Invalid WhatsApp settings. Allowed modes: DISABLED, MANUAL_FREE, META_TEST, META_LIVE",
    );

    const updated = await prisma.shopReminderSetting.upsert({
      where: { shopId },
      create: {
        shopId,
        mode: mode || "MANUAL_FREE",
        optOutKeywords: optOutKeywords || "STOP,UNSUBSCRIBE,CANCEL",
      },
      update: {
        ...(mode ? { mode } : {}),
        ...(optOutKeywords ? { optOutKeywords } : {}),
      },
    });

    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

/**
 * PUT /api/reminders/templates/:id
 */
export async function updateReminderTemplateHandler(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const shopId = await getShopIdForRequest(req);
    const id = parseReminderUuid(req.params.id, "template ID");
    const { title, bodyText, metaTemplateName, isActive } = parseReminderBody(
      reminderTemplateUpdateSchema,
      req.body,
      "Invalid template update payload.",
    );

    const existing = await prisma.reminderTemplate.findFirst({ where: { id, shopId } });
    if (!existing) throw new HttpError("Template not found", 404);

    const updated = await prisma.reminderTemplate.update({
      where: { id: existing.id },
      data: {
        ...(title ? { title } : {}),
        ...(bodyText ? { bodyText } : {}),
        ...(metaTemplateName !== undefined ? { metaTemplateName } : {}),
        ...(isActive !== undefined ? { isActive } : {}),
      },
    });

    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/reminders/templates/:id/restore-default
 * Restores a template to its default title and text.
 */
export async function restoreDefaultTemplateHandler(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const shopId = await getShopIdForRequest(req);
    const id = parseReminderUuid(req.params.id, "template ID");

    const template = await prisma.reminderTemplate.findFirst({ where: { id, shopId } });
    if (!template) {
      throw new HttpError("Template not found", 404);
    }

    const defaultTpl = DEFAULT_REMINDER_TEMPLATES.find((t) => t.stepNumber === template.stepNumber);
    if (!defaultTpl) {
      throw new HttpError("No default template for step " + template.stepNumber, 404);
    }

    const updated = await prisma.reminderTemplate.update({
      where: { id: template.id },
      data: {
        title: defaultTpl.title,
        bodyText: defaultTpl.bodyText,
      },
    });

    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/reminders/consent
 * Set consent status for a customer.
 */
export async function updateCustomerConsentHandler(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const shopId = await getShopIdForRequest(req);
    const { customerId, status, notes } = parseReminderBody(
      reminderConsentSchema,
      req.body,
      "customerId and valid status (OPTED_IN, OPTED_OUT, UNSPECIFIED) are required",
    );

    const customer = await prisma.customer.findFirst({
      where: { id: customerId, shopId, deletedAt: null },
      select: { id: true },
    });
    if (!customer) {
      throw new HttpError("Customer not found", 404);
    }

    const consent = await prisma.customerCommunicationConsent.upsert({
      where: { customerId },
      create: {
        customerId,
        status,
        notes,
        source: "STAFF_DASHBOARD",
        optedInAt: status === "OPTED_IN" ? new Date() : undefined,
        optedOutAt: status === "OPTED_OUT" ? new Date() : undefined,
      },
      update: {
        status,
        notes,
        source: "STAFF_DASHBOARD",
        optedInAt: status === "OPTED_IN" ? new Date() : undefined,
        optedOutAt: status === "OPTED_OUT" ? new Date() : undefined,
      },
    });

    if (status === "OPTED_OUT") {
      // Cancel active sequences
      await prisma.reminderSequence.updateMany({
        where: {
          customerId,
          status: { in: ["SCHEDULED", "IN_PROGRESS", "PAUSED"] },
        },
        data: {
          status: "CANCELLED",
          cancelledAt: new Date(),
          cancellationReason: "CUSTOMER_OPT_OUT",
        },
      });
      await prisma.reminderAttempt.updateMany({
        where: { sequence: { customerId }, status: "PENDING" },
        data: { status: "CANCELLED" },
      });
    }

    res.json({ success: true, data: consent });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/reminders/webhook (Meta verification challenge)
 */
export function getMetaWebhookHandler(req: Request, res: Response) {
  const challenge = verifyMetaWebhookHandshake(req.query as any);
  if (challenge) {
    res.status(200).send(challenge);
  } else {
    res.status(403).send("Forbidden");
  }
}

/**
 * POST /api/reminders/webhook (Meta events: delivery status, inbound STOP)
 */
export async function postMetaWebhookHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const rawSignature = req.headers["x-hub-signature-256"] as string | undefined;
    const rawBody = (req as Request & { rawBody?: string }).rawBody;
    const bodyString =
      rawBody ?? (typeof req.body === "string" ? req.body : JSON.stringify(req.body));

    if (!verifyMetaSignature(bodyString, rawSignature)) {
      res.status(401).send("Invalid signature");
      return;
    }

    const result = await processMetaWebhookEvent(req.body);
    res.status(200).json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/reminders/send-early
 * Allows staff to send a reminder immediately to ANY customer (even if 6 months hasn't elapsed yet).
 * Prepares or retrieves the active sequence/attempt, marks it due immediately, and generates the click-to-chat URL.
 */
export async function sendEarlyReminderHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const shopId = await getShopIdForRequest(req);
    const { customerId } = parseReminderBody(
      sendEarlyReminderSchema,
      req.body,
      "Valid customerId is required",
    );

    const customer = await prisma.customer.findFirst({
      where: { id: customerId, shopId, deletedAt: null, isActive: true },
      include: {
        consent: true,
        records: {
          where: { deletedAt: null },
          orderBy: [{ purchaseDate: "desc" }, { createdAt: "desc" }],
          take: 1,
        },
        reminderSequences: {
          where: { status: { in: ["SCHEDULED", "IN_PROGRESS", "PAUSED"] } },
          orderBy: { createdAt: "desc" },
          take: 1,
          include: {
            shop: true,
            attempts: {
              where: { status: "PENDING" },
              orderBy: { stepNumber: "asc" },
              take: 1,
              include: { template: true },
            },
          },
        },
      },
    });

    if (!customer) {
      throw new HttpError("Active customer not found in this shop", 404);
    }

    if (customer.consent?.status === "OPTED_OUT") {
      throw new HttpError("Customer has opted out of WhatsApp messages", 400);
    }

    const latestPurchase = customer.records[0];
    const today = shopToday();

    let sequence = customer.reminderSequences[0];
    let pendingAttempt = sequence?.attempts[0];

    // If no active sequence or attempt exists, create one immediately
    if (!sequence) {
      sequence = await prisma.reminderSequence.create({
        data: {
          shopId,
          customerId: customer.id,
          purchaseRecordId: latestPurchase?.id ?? null,
          status: "IN_PROGRESS",
          currentStep: 1,
          eligibilityDate: today,
        },
        include: {
          shop: true,
          attempts: {
            include: { template: true },
          },
        },
      });
    }

    const shortVars = await getShopShortLinkVariables(shopId);
    const storeName =
      sequence.shop?.name && !sequence.shop.name.includes("Demo")
        ? sequence.shop.name
        : "Harshu Chasma Ghar";

    if (!pendingAttempt) {
      const stepNumber = sequence.currentStep || 1;
      const template = await prisma.reminderTemplate.findUnique({
        where: { shopId_stepNumber: { shopId, stepNumber } },
      });

      const message = renderReminderTemplate(
        template?.bodyText || DEFAULT_REMINDER_TEMPLATES[0].bodyText,
        {
          customerName: customer.name,
          purchaseDate: latestPurchase?.purchaseDate
            ? formatShopDate(latestPurchase.purchaseDate)
            : undefined,
          specsType: latestPurchase?.specsType || undefined,
          shopName: storeName,
          reviewLink: shortVars.reviewLink,
          instaLink: shortVars.instaLink,
          stepNumber,
        },
      );

      pendingAttempt = await prisma.reminderAttempt.create({
        data: {
          sequenceId: sequence.id,
          stepNumber,
          templateId: template?.id,
          status: "PENDING",
          scheduledFor: today, // Due immediately!
          recipientPhone: customer.mobNumber || "",
          messageContent: message,
        },
        include: { template: true },
      });
    } else {
      // Make scheduled date today so it appears in Due table
      pendingAttempt = await prisma.reminderAttempt.update({
        where: { id: pendingAttempt.id },
        data: { scheduledFor: today },
        include: { template: true },
      });
    }

    const bodyTemplate =
      (pendingAttempt as { template?: { bodyText?: string } | null }).template?.bodyText ||
      pendingAttempt.messageContent;
    const rendered = renderReminderTemplate(bodyTemplate, {
      customerName: customer.name,
      purchaseDate: latestPurchase?.purchaseDate
        ? formatShopDate(latestPurchase.purchaseDate)
        : undefined,
      specsType: latestPurchase?.specsType || undefined,
      shopName: storeName,
      reviewLink: shortVars.reviewLink,
      instaLink: shortVars.instaLink,
      stepNumber: pendingAttempt.stepNumber,
    });

    const clickToChatUrl = buildWhatsAppClickToChatUrl(customer.mobNumber || "", rendered);
    const phoneNorm = normalizeWhatsAppNumber(customer.mobNumber || "");

    res.json({
      success: true,
      data: {
        attemptId: pendingAttempt.id,
        sequenceId: sequence.id,
        stepNumber: pendingAttempt.stepNumber,
        scheduledFor: pendingAttempt.scheduledFor,
        customerId: customer.id,
        customerName: customer.name,
        mobNumber: customer.mobNumber,
        normalizedPhone: phoneNorm.normalized,
        isValidPhone: phoneNorm.isValid,
        phoneError: phoneNorm.error,
        consentStatus: customer.consent?.status || "UNSPECIFIED",
        purchaseDate: latestPurchase?.purchaseDate,
        renderedMessage: rendered,
        clickToChatUrl,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/reminders/search-customers
 * Search any customer in the shop by name or mobile number to allow immediate sending.
 */
export async function searchCustomersForReminderHandler(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const shopId = await getShopIdForRequest(req);
    const q = (req.query.q as string | undefined)?.trim();

    if (!q) {
      res.json({ success: true, data: [] });
      return;
    }

    const customers = await prisma.customer.findMany({
      where: {
        shopId,
        deletedAt: null,
        isActive: true,
        OR: [{ name: { contains: q, mode: "insensitive" } }, { mobNumber: { contains: q } }],
      },
      include: {
        consent: true,
        records: {
          where: { deletedAt: null },
          orderBy: [{ purchaseDate: "desc" }, { createdAt: "desc" }],
          take: 1,
        },
      },
      take: 20,
    });

    const results = customers.map((c) => {
      const phoneNorm = normalizeWhatsAppNumber(c.mobNumber || "");
      const latest = c.records[0];
      return {
        id: c.id,
        name: c.name,
        mobNumber: c.mobNumber,
        normalizedPhone: phoneNorm.normalized,
        isValidPhone: phoneNorm.isValid,
        phoneError: phoneNorm.error,
        consentStatus: c.consent?.status || "UNSPECIFIED",
        latestPurchaseDate: latest?.purchaseDate,
        specsType: latest?.specsType,
      };
    });

    res.json({ success: true, data: results });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/reminders/cron
 * Secured scheduled endpoint intended for GitHub Actions or Render Cron.
 * Protected by Bearer REMINDER_JOB_SECRET.
 */
export async function scheduledCronHandler(req: Request, res: Response, next: NextFunction) {
  try {
    if (!hasValidJobSecret(req.headers.authorization)) {
      res.status(401).json({ success: false, message: "Unauthorized cron execution" });
      return;
    }

    const shopId = await getShopIdForRequest(req);
    const result = await syncReminderEligibility({ shopId });
    res.json({
      success: true,
      message: "Scheduled reminder eligibility sync executed successfully",
      data: result,
    });
  } catch (err) {
    next(err);
  }
}
