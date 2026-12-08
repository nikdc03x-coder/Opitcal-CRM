import { z } from "zod";
import { shopToday } from "../utils/date";
import type { AnalyticsPeriod } from "../models/analytics";
import { HttpError } from "../utils/errors";

export const analyticsPresets = [
  "today",
  "yesterday",
  "last7",
  "week",
  "month",
  "lastMonth",
  "quarter",
  "selectedQuarter",
  "year",
  "financialYear",
  "selectedFinancialYear",
  "all",
  "date",
  "custom",
  "selectedMonth",
  "selectedYear",
] as const;
const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a calendar date in YYYY-MM-DD format.")
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  }, "Choose a valid calendar date.");
const scalar = z.string().trim().max(150).optional();
const integer = (max: number) =>
  z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(1).max(max));
const fields = {
  period: z.enum(analyticsPresets).default("month"),
  date: date.optional(),
  from: date.optional(),
  to: date.optional(),
  month: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .optional(),
  quarter: z
    .string()
    .regex(/^\d{4}-Q[1-4]$/, "Use a quarter in YYYY-Q1..YYYY-Q4 format.")
    .optional(),
  financialYear: z
    .string()
    .regex(/^FY\d{4}-\d{2}$/, "Use an Indian Financial Year like FY2025-26.")
    .refine((value) => {
      const startYear = Number(value.slice(2, 6));
      const endSuffix = Number(value.slice(7, 9));
      return (startYear + 1) % 100 === endSuffix;
    }, "Choose a valid Indian Financial Year (e.g., FY2025-26).")
    .optional(),
  year: integer(9999).optional(),
};
export const analyticsQuerySchema = z
  .object({
    ...fields,
    search: z.string().trim().max(150).default(""),
    page: integer(1000000).default(1),
    pageSize: integer(100).default(25),
    sort: z.enum(["date", "customer", "amount"]).default("date"),
    direction: z.enum(["asc", "desc"]).default("desc"),
    brand: scalar,
    style: scalar,
    model: scalar,
    company: scalar,
    vision: scalar,
    lensName: scalar,
    // nik - Saved descriptions and catalog coatings may be longer than a brand/model name.
    coating: z.string().trim().max(200).optional(),
    frame: z.string().trim().max(1000).optional(),
    lens: z.string().trim().max(1000).optional(),
    mix: z.enum(["Frame Only", "Lens Only", "Frame + Lens", "Unclassified"]).optional(),
    top: z.enum(["5", "8", "10"]).transform(Number).default(5),
    trendGrain: z.enum(["auto", "daily", "weekly", "monthly", "yearly"]).default("auto"),
    comparePeriod: z.enum([...analyticsPresets, "previous"]).default("previous"),
    compareDate: date.optional(),
    compareFrom: date.optional(),
    compareTo: date.optional(),
    compareMonth: fields.month,
    compareQuarter: fields.quarter,
    compareFinancialYear: fields.financialYear,
    compareYear: fields.year,
  })
  .strict();
export type AnalyticsQuery = z.infer<typeof analyticsQuerySchema>;

const day = (value: Date) => value.toISOString().slice(0, 10);
const shifted = (value: string, days: number) => {
  const result = new Date(`${value}T00:00:00Z`);
  result.setUTCDate(result.getUTCDate() + days);
  return day(result);
};
const monthEnd = (value: string) => {
  const result = new Date(`${value}-01T00:00:00Z`);
  result.setUTCMonth(result.getUTCMonth() + 1, 0);
  return day(result);
};

// nik - Calendar ranges use India for today's date and UTC midnight only as a DATE representation.
export function reportingPeriod(
  input: Pick<
    AnalyticsQuery,
    "period" | "date" | "from" | "to" | "month" | "quarter" | "financialYear" | "year"
  >,
  now = new Date(),
): AnalyticsPeriod {
  const today = day(shopToday(now));
  const todayYear = Number(today.slice(0, 4));
  const todayMonth = Number(today.slice(5, 7));
  let from: string | null = today,
    to: string | null = today;
  switch (input.period) {
    case "all":
      return { from: null, to: null, label: "All Time (includes undated purchases)" };
    case "yesterday":
      from = to = shifted(today, -1);
      break;
    case "last7":
      from = shifted(today, -6);
      break;
    case "week": {
      // Current IST calendar week: Monday -> Sunday
      const dow = new Date(`${today}T00:00:00Z`).getUTCDay(); // 0=Sun, 1=Mon..6=Sat
      const daysSinceMonday = dow === 0 ? 6 : dow - 1;
      from = shifted(today, -daysSinceMonday);
      to = shifted(from, 6);
      break;
    }
    case "month":
      from = `${today.slice(0, 7)}-01`;
      break;
    case "lastMonth":
      to = shifted(`${today.slice(0, 7)}-01`, -1);
      from = `${to.slice(0, 7)}-01`;
      break;
    case "quarter": {
      const qStartMonth = Math.floor((todayMonth - 1) / 3) * 3 + 1;
      from = `${todayYear}-${String(qStartMonth).padStart(2, "0")}-01`;
      break;
    }
    case "selectedQuarter": {
      if (!input.quarter) throw new HttpError("Choose a quarter (e.g., 2026-Q1).");
      const qYear = Number(input.quarter.slice(0, 4));
      const qNum = Number(input.quarter.slice(6, 7));
      const startMonth = (qNum - 1) * 3 + 1;
      const endMonth = startMonth + 2;
      from = `${String(qYear).padStart(4, "0")}-${String(startMonth).padStart(2, "0")}-01`;
      to = monthEnd(`${String(qYear).padStart(4, "0")}-${String(endMonth).padStart(2, "0")}`);
      break;
    }
    case "year":
      from = `${today.slice(0, 4)}-01-01`;
      break;
    case "financialYear": {
      // Indian Financial Year: April 1 – March 31
      const fyStartYear = todayMonth >= 4 ? todayYear : todayYear - 1;
      from = `${fyStartYear}-04-01`;
      break;
    }
    case "selectedFinancialYear": {
      if (!input.financialYear) throw new HttpError("Choose a financial year (e.g., FY2025-26).");
      const fyStartYear = Number(input.financialYear.slice(2, 6));
      from = `${String(fyStartYear).padStart(4, "0")}-04-01`;
      to = `${String(fyStartYear + 1).padStart(4, "0")}-03-31`;
      break;
    }
    case "date":
      if (!input.date) throw new HttpError("Choose a specific date.");
      from = to = input.date;
      break;
    case "custom":
      if (!input.from || !input.to) throw new HttpError("Choose both range dates.");
      from = input.from;
      to = input.to;
      break;
    case "selectedMonth":
      if (!input.month) throw new HttpError("Choose a month.");
      from = `${input.month}-01`;
      to = monthEnd(input.month);
      break;
    case "selectedYear":
      if (!input.year) throw new HttpError("Choose a year.");
      from = `${String(input.year).padStart(4, "0")}-01-01`;
      to = `${String(input.year).padStart(4, "0")}-12-31`;
      break;
  }
  if (from > to || from.startsWith("0000") || to.startsWith("0000"))
    throw new HttpError("Choose a valid range with the start date on or before the end date.");
  return { from, to, label: from === to ? from : `${from} to ${to}` };
}

export function precedingPeriod(period: AnalyticsPeriod): AnalyticsPeriod | null {
  if (!period.from || !period.to) return null;

  // Full Indian Financial Year (Apr 1 -> Mar 31): compare against previous full Indian FY.
  if (period.from.endsWith("-04-01") && period.to.endsWith("-03-31")) {
    const startYear = Number(period.from.slice(0, 4));
    const endYear = Number(period.to.slice(0, 4));
    if (endYear === startYear + 1 && startYear > 1) {
      const prevFrom = `${String(startYear - 1).padStart(4, "0")}-04-01`;
      const prevTo = `${String(startYear).padStart(4, "0")}-03-31`;
      return { from: prevFrom, to: prevTo, label: `${prevFrom} to ${prevTo}` };
    }
  }

  // Exact calendar quarter: compare against previous full calendar quarter.
  const quarterMatches: Array<[string, string]> = [
    ["-01-01", "-03-31"],
    ["-04-01", "-06-30"],
    ["-07-01", "-09-30"],
    ["-10-01", "-12-31"],
  ];
  const fromYear = Number(period.from.slice(0, 4));
  const toYear = Number(period.to.slice(0, 4));
  if (fromYear === toYear) {
    const qIdx = quarterMatches.findIndex(
      ([s, e]) => period.from!.endsWith(s) && period.to!.endsWith(e),
    );
    if (qIdx !== -1) {
      const prevYear = qIdx === 0 ? fromYear - 1 : fromYear;
      const prevIdx = qIdx === 0 ? 3 : qIdx - 1;
      if (prevYear > 0) {
        const prevFrom = `${String(prevYear).padStart(4, "0")}${quarterMatches[prevIdx][0]}`;
        const prevTo = `${String(prevYear).padStart(4, "0")}${quarterMatches[prevIdx][1]}`;
        return { from: prevFrom, to: prevTo, label: `${prevFrom} to ${prevTo}` };
      }
    }
  }

  const length = Math.round((Date.parse(period.to) - Date.parse(period.from)) / 86400000) + 1;
  const to = shifted(period.from, -1),
    from = shifted(to, 1 - length);
  if (!/^\d{4}-/.test(from) || from.startsWith("0000")) return null;
  return { from, to, label: `${from} to ${to}` };
}

export function comparisonPeriod(query: AnalyticsQuery, period: AnalyticsPeriod) {
  if (query.comparePeriod === "previous") {
    const previous = precedingPeriod(period);
    if (!previous) throw new HttpError("Choose dated periods for a period comparison.");
    return previous;
  }
  return reportingPeriod({
    period: query.comparePeriod,
    date: query.compareDate,
    from: query.compareFrom,
    to: query.compareTo,
    month: query.compareMonth,
    quarter: query.compareQuarter,
    financialYear: query.compareFinancialYear,
    year: query.compareYear,
  });
}

export function parseAnalyticsQuery(value: unknown): AnalyticsQuery {
  const result = analyticsQuerySchema.safeParse(value);
  if (!result.success)
    throw new HttpError(result.error.issues[0]?.message ?? "Check the report filters.");
  reportingPeriod(result.data);
  return result.data;
}
