import { prisma } from "../config/database";
import { HttpError } from "../utils/errors";
import { renderReminderTemplate, DEFAULT_REMINDER_TEMPLATES } from "./reminderUtils";
import { getShopShortLinkVariables } from "./shortLinkService";
import { shopAddDays, formatShopDate } from "../utils/date";

export interface ConfirmManualSendParams {
  attemptId: string;
  adminUsername: string;
  customMessage?: string;
  nextCheckupDate?: string;
}

function parseCalendarDate(dateStr?: string): Date | undefined {
  if (!dateStr || !dateStr.trim()) return undefined;
  const trimmed = dateStr.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (match) {
    const parsed = new Date(`${trimmed}T00:00:00.000Z`);
    if (!isNaN(parsed.getTime())) return parsed;
  }
  const fallback = new Date(trimmed);
  if (isNaN(fallback.getTime())) {
    throw new HttpError("Invalid nextCheckupDate format. Expected YYYY-MM-DD.", 400);
  }
  return new Date(
    Date.UTC(fallback.getUTCFullYear(), fallback.getUTCMonth(), fallback.getUTCDate()),
  );
}

/**
 * Confirms that a manual WhatsApp message was sent by staff.
 * Uses conditional update to prevent duplicate sends.
 * If `nextCheckupDate` is provided, schedules the next upcoming reminder on that exact date
 * (even if Step 3 is reached, by starting the next scheduled cycle).
 */
export async function confirmManualReminderSend(params: ConfirmManualSendParams) {
  const { attemptId, adminUsername } = params;
  const parsedNextCheckup = parseCalendarDate(params.nextCheckupDate);

  const attempt = await prisma.reminderAttempt.findUnique({
    where: { id: attemptId },
    include: {
      sequence: {
        include: {
          customer: { include: { consent: true } },
          purchaseRecord: true,
          shop: true,
        },
      },
    },
  });

  if (!attempt) {
    throw new HttpError("Reminder attempt not found", 404);
  }

  if (
    attempt.status === "SENT" ||
    attempt.status === "DELIVERED" ||
    attempt.status === "ACCEPTED"
  ) {
    throw new HttpError("Attempt is already marked as sent.", 400);
  }

  const sentTime = new Date();
  const updated = await prisma.reminderAttempt.updateMany({
    where: {
      id: attempt.id,
      status: { in: ["PENDING", "FAILED"] },
    },
    data: {
      status: "SENT",
      sentAt: sentTime,
      channel: "MANUAL_CLICK_TO_CHAT",
      manualConfirmedBy: adminUsername,
      nextCheckupDate: parsedNextCheckup ?? null,
      ...(params.customMessage !== undefined && params.customMessage.trim().length > 0
        ? { messageContent: params.customMessage }
        : {}),
    },
  });

  if (updated.count === 0) {
    throw new HttpError("Attempt is already marked as sent or cancelled.", 409);
  }

  const sequence = attempt.sequence;
  const currentStep = attempt.stepNumber;
  const shopName =
    sequence.shop?.name && !sequence.shop.name.includes("Demo")
      ? sequence.shop.name
      : "Harshu Chasma Ghar";

  let nextStep: number | null = null;
  let scheduledNextDate: Date | null = null;
  const shortVars = await getShopShortLinkVariables(sequence.shopId);

  if (currentStep < 3) {
    nextStep = currentStep + 1;
    scheduledNextDate = parsedNextCheckup ?? shopAddDays(3, sentTime);

    const template = await prisma.reminderTemplate.findUnique({
      where: {
        shopId_stepNumber: {
          shopId: sequence.shopId,
          stepNumber: nextStep,
        },
      },
    });

    const renderedMessage = template
      ? renderReminderTemplate(template.bodyText, {
          customerName: sequence.customer.name,
          purchaseDate: sequence.purchaseRecord?.purchaseDate
            ? formatShopDate(sequence.purchaseRecord.purchaseDate)
            : undefined,
          specsType: sequence.purchaseRecord?.specsType || undefined,
          shopName,
          reviewLink: shortVars.reviewLink,
          instaLink: shortVars.instaLink,
          stepNumber: nextStep,
        })
      : `Eye checkup reminder follow up.`;

    await prisma.reminderAttempt.create({
      data: {
        sequenceId: sequence.id,
        stepNumber: nextStep,
        templateId: template?.id,
        status: "PENDING",
        scheduledFor: scheduledNextDate,
        recipientPhone: sequence.customer.mobNumber || "",
        messageContent: renderedMessage,
      },
    });

    await prisma.reminderSequence.update({
      where: { id: sequence.id },
      data: {
        currentStep: nextStep,
        status: "IN_PROGRESS",
      },
    });
  } else {
    // Step 3 was sent — mark current sequence completed
    await prisma.reminderSequence.update({
      where: { id: sequence.id },
      data: {
        status: "COMPLETED",
        completedAt: sentTime,
      },
    });

    // If staff explicitly set a nextCheckupDate on final step, schedule the next cycle
    if (parsedNextCheckup) {
      nextStep = 1;
      scheduledNextDate = parsedNextCheckup;
      const step1Template = await prisma.reminderTemplate.findUnique({
        where: {
          shopId_stepNumber: {
            shopId: sequence.shopId,
            stepNumber: 1,
          },
        },
      });
      const nextSeq = await prisma.reminderSequence.create({
        data: {
          shopId: sequence.shopId,
          customerId: sequence.customerId,
          purchaseRecordId: sequence.purchaseRecordId,
          status: "SCHEDULED",
          currentStep: 1,
          eligibilityDate: parsedNextCheckup,
        },
      });
      const nextMessage = renderReminderTemplate(
        step1Template?.bodyText || DEFAULT_REMINDER_TEMPLATES[0].bodyText,
        {
          customerName: sequence.customer.name,
          purchaseDate: sequence.purchaseRecord?.purchaseDate
            ? formatShopDate(sequence.purchaseRecord.purchaseDate)
            : undefined,
          specsType: sequence.purchaseRecord?.specsType || undefined,
          shopName,
          reviewLink: shortVars.reviewLink,
          instaLink: shortVars.instaLink,
          stepNumber: 1,
        },
      );
      await prisma.reminderAttempt.create({
        data: {
          sequenceId: nextSeq.id,
          stepNumber: 1,
          templateId: step1Template?.id,
          status: "PENDING",
          scheduledFor: parsedNextCheckup,
          recipientPhone: sequence.customer.mobNumber || "",
          messageContent: nextMessage,
        },
      });
    }
  }

  return {
    success: true,
    attemptId,
    currentStep,
    nextStep,
    nextScheduledFor: scheduledNextDate ? scheduledNextDate.toISOString().slice(0, 10) : null,
    completed: currentStep >= 3 && !parsedNextCheckup,
    nextCheckupDate: parsedNextCheckup ? parsedNextCheckup.toISOString().slice(0, 10) : null,
  };
}

/**
 * Handles confirmation after Meta Cloud API accepted a message.
 * Advances to next step (3 IST calendar days later) or marks complete.
 */
export async function advanceSequenceAfterMetaApiSend(attemptId: string) {
  const attempt = await prisma.reminderAttempt.findUnique({
    where: { id: attemptId },
    include: {
      sequence: {
        include: {
          customer: true,
          purchaseRecord: true,
          shop: true,
        },
      },
    },
  });

  if (
    !attempt ||
    (attempt.status !== "ACCEPTED" && attempt.status !== "SENT" && attempt.status !== "DELIVERED")
  ) {
    return;
  }

  const sequence = attempt.sequence;
  const currentStep = attempt.stepNumber;
  const sentTime = attempt.sentAt || new Date();

  if (currentStep < 3) {
    const nextStep = currentStep + 1;
    const nextScheduledFor = shopAddDays(3, sentTime);

    const existingNext = await prisma.reminderAttempt.findFirst({
      where: {
        sequenceId: sequence.id,
        stepNumber: nextStep,
      },
    });

    if (!existingNext) {
      const template = await prisma.reminderTemplate.findUnique({
        where: {
          shopId_stepNumber: {
            shopId: sequence.shopId,
            stepNumber: nextStep,
          },
        },
      });

      const shopName =
        sequence.shop?.name && !sequence.shop.name.includes("Demo")
          ? sequence.shop.name
          : "Harshu Chasma Ghar";
      const shortVars = await getShopShortLinkVariables(sequence.shopId);
      const renderedMessage = template
        ? renderReminderTemplate(template.bodyText, {
            customerName: sequence.customer.name,
            purchaseDate: sequence.purchaseRecord?.purchaseDate
              ? formatShopDate(sequence.purchaseRecord.purchaseDate)
              : undefined,
            specsType: sequence.purchaseRecord?.specsType || undefined,
            shopName,
            reviewLink: shortVars.reviewLink,
            instaLink: shortVars.instaLink,
            stepNumber: nextStep,
          })
        : `Eye checkup reminder follow up from ${shopName}`;

      await prisma.reminderAttempt.create({
        data: {
          sequenceId: sequence.id,
          stepNumber: nextStep,
          templateId: template?.id,
          status: "PENDING",
          scheduledFor: nextScheduledFor,
          recipientPhone: sequence.customer.mobNumber || "",
          messageContent: renderedMessage,
        },
      });

      await prisma.reminderSequence.update({
        where: { id: sequence.id },
        data: {
          currentStep: nextStep,
          status: "IN_PROGRESS",
        },
      });
    }
  } else {
    await prisma.reminderSequence.update({
      where: { id: sequence.id },
      data: {
        status: "COMPLETED",
        completedAt: sentTime,
      },
    });
  }
}
