/**
 * Phone number normalization and validation for WhatsApp in India.
 * Normalizes numbers like "9876543210", "+919876543210", "09876543210", "91 98765 43210"
 * into E.164 without leading plus for WhatsApp click-to-chat / Meta Cloud API (e.g. "919876543210").
 */
export function normalizeWhatsAppNumber(rawPhone: string | null | undefined): {
  isValid: boolean;
  normalized?: string;
  display?: string;
  error?: string;
} {
  if (!rawPhone || typeof rawPhone !== "string") {
    return { isValid: false, error: "Phone number is empty or missing" };
  }

  // Strip spaces, dashes, parentheses, dots
  let cleaned = rawPhone.replace(/[\s\-\(\)\.]/g, "");

  // Remove leading '+'
  if (cleaned.startsWith("+")) {
    cleaned = cleaned.substring(1);
  }

  // Handle leading 0 (common local format in India: 09876543210)
  if (cleaned.startsWith("0") && cleaned.length === 11) {
    cleaned = cleaned.substring(1);
  }

  // If 10 digits starting with 6, 7, 8, or 9 (valid Indian mobile)
  if (/^[6-9]\d{9}$/.test(cleaned)) {
    return {
      isValid: true,
      normalized: `91${cleaned}`,
      display: `+91 ${cleaned.slice(0, 5)} ${cleaned.slice(5)}`,
    };
  }

  // If already 12 digits starting with 91 followed by 6-9
  if (/^91[6-9]\d{9}$/.test(cleaned)) {
    const local = cleaned.slice(2);
    return {
      isValid: true,
      normalized: cleaned,
      display: `+91 ${local.slice(0, 5)} ${local.slice(5)}`,
    };
  }

  return {
    isValid: false,
    error: `Invalid Indian mobile number format: "${rawPhone}"`,
  };
}

/**
 * Calculates the exact 6 calendar months eligibility date after a purchase date.
 * If purchase is 2026-04-15, eligibility is 2026-10-15.
 * Handles month-end pinning (e.g. Oct 31 + 6 months -> April 30).
 */
export function calculateSixMonthEligibility(purchaseDate: Date): Date {
  const d = new Date(purchaseDate);
  const originalDay = d.getUTCDate();

  // Set to 1st of month to avoid overflow skips
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + 6);

  // Check how many days are in target month
  const daysInTargetMonth = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0),
  ).getUTCDate();
  d.setUTCDate(Math.min(originalDay, daysInTargetMonth));
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

/**
 * Generates an official WhatsApp click-to-chat URL:
 * https://wa.me/<number>?text=<encoded_text>
 */
export function buildWhatsAppClickToChatUrl(phone: string, text: string): string {
  const norm = normalizeWhatsAppNumber(phone);
  const targetNumber = norm.isValid && norm.normalized ? norm.normalized : phone.replace(/\D/g, "");
  return `https://wa.me/${targetNumber}?text=${encodeURIComponent(text)}`;
}

export type ReminderBucket =
  "OVERDUE" | "DUE_TODAY" | "UPCOMING_7D" | "UPCOMING_30D" | "UPCOMING_LATER";

/**
 * Classifies a scheduledFor date relative to shopToday() (both UTC midnight).
 */
export function classifyReminderBucket(scheduledFor: Date, today: Date): ReminderBucket {
  const schedDay = Date.UTC(
    scheduledFor.getUTCFullYear(),
    scheduledFor.getUTCMonth(),
    scheduledFor.getUTCDate(),
  );
  const todayDay = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const diffDays = Math.round((schedDay - todayDay) / (24 * 60 * 60 * 1000));

  if (diffDays < 0) return "OVERDUE";
  if (diffDays === 0) return "DUE_TODAY";
  if (diffDays <= 7) return "UPCOMING_7D";
  if (diffDays <= 30) return "UPCOMING_30D";
  return "UPCOMING_LATER";
}

/**
 * Checks whether a template body contains variable placeholders like {{customerName}} or {{1}}.
 */
export function templateUsesVariables(bodyText?: string | null): boolean {
  if (!bodyText) return false;
  return /\{\{\s*(customerName|purchaseDate|specsType|shopName|\d+)\s*\}\}/.test(bodyText);
}

/**
 * Fills variable placeholders in template text.
 * e.g. {{customerName}}, {{purchaseDate}}, {{specsType}}
 */
export function renderReminderTemplate(
  bodyTemplate: string,
  variables: {
    customerName?: string;
    purchaseDate?: string;
    specsType?: string;
    stepNumber?: number;
    shopName?: string;
    reviewLink?: string;
    instaLink?: string;
  },
): string {
  let result = bodyTemplate;
  result = result.replace(
    /\{\{\s*customerName\s*\}\}/g,
    variables.customerName || "Valued Customer",
  );
  result = result.replace(/\{\{\s*shopName\s*\}\}/g, variables.shopName || "");
  result = result.replace(/\{\{\s*purchaseDate\s*\}\}/g, variables.purchaseDate || "6 months ago");
  result = result.replace(/\{\{\s*specsType\s*\}\}/g, variables.specsType || "spectacles");
  if (variables.reviewLink !== undefined) {
    result = result.replace(/\{\{\s*reviewLink\s*\}\}/g, variables.reviewLink);
  }
  if (variables.instaLink !== undefined) {
    result = result.replace(/\{\{\s*instaLink\s*\}\}/g, variables.instaLink);
  }
  return result;
}

/**
 * Standard default templates for eye checkup reminders
 */
export const DEFAULT_REMINDER_TEMPLATES = [
  {
    stepNumber: 1,
    title: "Initial 6-Month Reminder",
    bodyText:
      "Hello {{customerName}}, greetings! It has been 6 months since your last eye checkup on {{purchaseDate}}. We recommend an eye-checkup to ensure your vision and spectacles remain comfortable and clear. Visit us this week for a complimentary vision check!",
  },
  {
    stepNumber: 2,
    title: "Second Follow-Up (Day 3)",
    bodyText:
      "Hi {{customerName}}, gentle follow-up regarding your eye checkup. Regular eye checkups help maintain healthy eyes and optimal comfort with your glasses. You can drop by at your convenience for a quick prescription check.",
  },
  {
    stepNumber: 3,
    title: "Final Checkup Notice (Day 6)",
    bodyText:
      "Dear {{customerName}}, this is our final reminder regarding your recommended 6-month eye evaluation. Let us know if you'd like to schedule an appointment or stop by our store. Thank you!",
  },
];
