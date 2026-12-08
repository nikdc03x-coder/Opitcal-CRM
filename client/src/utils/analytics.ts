import type { AnalyticsFilters, AnalyticsHistorical, ExplorerSettings } from "../models/analytics";
import { todayInIndia } from "./dates";

export function currentQuarter(today: string): string {
  const year = today.slice(0, 4);
  const month = Number(today.slice(5, 7));
  const q = Math.floor((month - 1) / 3) + 1;
  return `${year}-Q${q}`;
}

export function currentFinancialYear(today: string): string {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const startYear = month >= 4 ? year : year - 1;
  const endSuffix = String((startYear + 1) % 100).padStart(2, "0");
  return `FY${startYear}-${endSuffix}`;
}

export function defaultAnalyticsFilters(): AnalyticsFilters {
  const today = todayInIndia();
  return {
    period: "month",
    date: today,
    from: `${today.slice(0, 7)}-01`,
    to: today,
    month: today.slice(0, 7),
    quarter: currentQuarter(today),
    financialYear: currentFinancialYear(today),
    year: today.slice(0, 4),
    top: "5",
  };
}
export const defaultExplorer: ExplorerSettings = {
  mode: "monthly",
  chart: "bar",
  year: null,
  compare: false,
  comparison: null,
  range: "last3",
  first: null,
  last: null,
};
export const analyticsColors = [
  "#2563eb",
  "#0f766e",
  "#b45309",
  "#7c3aed",
  "#be185d",
  "#0369a1",
  "#64748b",
];
// nik - Category colors stay stable when ranking order changes or staff move between charts.
export function categoryColor(name: string) {
  const known: Record<string, number> = {
    "Frame Only": 0,
    "Lens Only": 1,
    "Frame + Lens": 2,
    Unclassified: 6,
    "Not Specified": 6,
    Unknown: 6,
    Male: 0,
    Female: 1,
    Other: 2,
  };
  return analyticsColors[
    known[name] ??
      [...name].reduce((hash, letter) => hash + letter.charCodeAt(0), 0) % analyticsColors.length
  ];
}
export const yearColor = (year: number) => `hsl(${(Math.abs(year) * 137.508) % 360} 68% 35%)`;
export const defaultSalesTable = {
  search: "",
  sort: "date" as const,
  direction: "desc" as const,
  page: 0,
  pageSize: 25,
};

// nik - Format exact decimal strings without converting large monetary totals through floating point.
export function analyticsMoney(value: string | number | null | undefined): string {
  const text = String(value ?? "0");
  if (!/^-?\d+(\.\d+)?$/.test(text)) return "₹0.00";
  const [whole, fraction = ""] = text.replace(/^-/, "").split(".");
  return `${text.startsWith("-") ? "−" : ""}₹${new Intl.NumberFormat("en-IN").format(BigInt(whole))}.${fraction.padEnd(2, "0").slice(0, 2)}`;
}
export const analyticsCount = (value: number) => value.toLocaleString("en-IN");

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const FULL_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export function formatShortDate(ymd: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!m) return ymd;
  const monthIdx = Number(m[2]) - 1;
  const day = Number(m[3]);
  return `${day} ${SHORT_MONTHS[monthIdx] ?? m[2]} ${m[1]}`;
}

export function formatPeriodLabel(label: string): string {
  const range = /^(\d{4}-\d{2}-\d{2})\s+to\s+(\d{4}-\d{2}-\d{2})$/.exec(label.trim());
  if (range) {
    return `${formatShortDate(range[1])} – ${formatShortDate(range[2])}`;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(label.trim())) {
    return formatShortDate(label.trim());
  }
  return label;
}

/**
 * Converts backend bucket keys into clear, unambiguous human-readable labels:
 * - "2025-11-W1" -> "Nov Week 1" (compact) / "November 2025 · Week 1" (full)
 * - "2025-11"    -> "Nov 25" (compact)     / "November 2025" (full)
 * - "2025-11-14" -> "14 Nov" (compact)     / "14 Nov 2025" (full)
 * - "2025"       -> "2025"
 */
export function formatTrendLabel(label: string, compact = false): string {
  const text = label.trim();

  // Month-based week: YYYY-MM-W1..W5
  const weekMatch = /^(\d{4})-(\d{2})-W([1-5])$/.exec(text);
  if (weekMatch) {
    const year = weekMatch[1];
    const mIdx = Number(weekMatch[2]) - 1;
    const wk = weekMatch[3];
    const shortM = SHORT_MONTHS[mIdx] ?? weekMatch[2];
    const fullM = FULL_MONTHS[mIdx] ?? weekMatch[2];
    return compact ? `${shortM} Wk ${wk}` : `${fullM} ${year} — Week ${wk}`;
  }

  // Monthly: YYYY-MM
  const monthMatch = /^(\d{4})-(\d{2})$/.exec(text);
  if (monthMatch) {
    const year = monthMatch[1];
    const mIdx = Number(monthMatch[2]) - 1;
    const shortM = SHORT_MONTHS[mIdx] ?? monthMatch[2];
    const fullM = FULL_MONTHS[mIdx] ?? monthMatch[2];
    return compact ? `${shortM} '${year.slice(2)}` : `${fullM} ${year}`;
  }

  // Daily: YYYY-MM-DD
  const dayMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (dayMatch) {
    const year = dayMatch[1];
    const mIdx = Number(dayMatch[2]) - 1;
    const day = Number(dayMatch[3]);
    const shortM = SHORT_MONTHS[mIdx] ?? dayMatch[2];
    return compact ? `${day} ${shortM}` : `${day} ${shortM} ${year}`;
  }

  // Yearly: YYYY
  if (/^\d{4}$/.test(text)) {
    return text;
  }

  return text;
}

export function compactRupee(value: number): string {
  if (Math.abs(value) >= 100000) return `₹${(value / 100000).toFixed(1)}L`;
  if (Math.abs(value) >= 1000) return `₹${(value / 1000).toFixed(1)}k`;
  return `₹${Math.round(value)}`;
}

export function sliceColor(index: number, name?: string): string {
  if (name) {
    const known = ["Frame Only", "Lens Only", "Frame + Lens", "Male", "Female", "Other", "Unknown"];
    if (known.includes(name)) return categoryColor(name);
  }
  return analyticsColors[index % analyticsColors.length];
}
export function reportParams(
  filters: AnalyticsFilters,
  extra: Record<string, string | number | undefined> = {},
) {
  const params: Record<string, string | number | undefined> = { period: filters.period, ...extra };
  if (filters.period === "date") params.date = filters.date;
  if (filters.period === "custom") {
    params.from = filters.from;
    params.to = filters.to;
  }
  if (filters.period === "selectedMonth") params.month = filters.month;
  if (filters.period === "selectedQuarter") params.quarter = filters.quarter;
  if (filters.period === "selectedFinancialYear") params.financialYear = filters.financialYear;
  if (filters.period === "selectedYear") params.year = filters.year;
  for (const key of [
    "brand",
    "style",
    "model",
    "company",
    "vision",
    "lensName",
    "coating",
    "frame",
    "lens",
    "mix",
    "top",
    "trendGrain",
  ] as const)
    if (filters[key]) params[key] = filters[key];
  return params;
}

// nik - The historical KPI remains previous-year based, independent of the optional chart comparison year.
export function historicalChange(data: AnalyticsHistorical, year: number): number | null {
  return data.years.find((item) => item.year === year)?.yearOnYear ?? null;
}
