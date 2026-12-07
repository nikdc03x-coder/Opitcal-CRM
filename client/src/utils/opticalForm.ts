import type { CustomerPayload, EyeValues } from "../models/customer";
import type { FrameProduct, LensProduct } from "../models/catalog";

// Shared with Add Customer: keep names, order, dropdowns and parsing identical.
export const eyes = [
  { prefix: "re_dist", label: "RE DIST", description: "Right Eye · Distance" },
  { prefix: "re_near", label: "RE NEAR", description: "Right Eye · Near" },
  { prefix: "le_dist", label: "LE DIST", description: "Left Eye · Distance" },
  { prefix: "le_near", label: "LE NEAR", description: "Left Eye · Near" },
] as const;
export type EyePrefix = (typeof eyes)[number]["prefix"];
export type EyeMeasure = "sph" | "cyl" | "axis";
export type EyeFieldName = `${EyePrefix}_${EyeMeasure}`;
export type PrescriptionDraft = Record<EyeFieldName, string>;

function createPowerOptions(min: number, max: number): string[] {
  return Array.from({ length: (max - min) * 4 + 1 }, (_, index) => {
    const value = min + index / 4;
    return `${value > 0 ? "+" : ""}${value.toFixed(2)}`;
  });
}
export const sphOptions = createPowerOptions(-30, 30);
export const cylOptions = createPowerOptions(-15, 15);
export const axisOptions: string[] = [
  "180",
  "90",
  "0",
  ...Array.from({ length: 181 }, (_, i) => String(i)).filter(
    (v) => v !== "180" && v !== "90" && v !== "0",
  ),
];

const commonPowerDefaults = [
  "0.00",
  "-0.25",
  "+0.25",
  "-0.50",
  "+0.50",
  "-0.75",
  "+0.75",
  "-1.00",
  "+1.00",
  "-1.25",
  "+1.25",
  "-1.50",
  "+1.50",
  "-1.75",
  "+1.75",
  "-2.00",
  "+2.00",
  "-2.25",
  "+2.25",
  "-2.50",
  "+2.50",
  "-2.75",
  "+2.75",
  "-3.00",
  "+3.00",
];

const commonAxisDefaults = [
  "180",
  "90",
  "0",
  "10",
  "20",
  "30",
  "45",
  "60",
  "70",
  "80",
  "85",
  "95",
  "100",
  "110",
  "120",
  "135",
  "150",
  "160",
  "170",
  "175",
];

export function isZeroOrEmptyCyl(value?: string | null): boolean {
  const trimmed = (value ?? "").trim();
  if (!trimmed) return true;
  const num = Number(trimmed);
  return Number.isFinite(num) && num === 0;
}

/**
 * Smart sign-aware optical combobox matcher:
 * - Empty input: shows most common clinical values at the top.
 * - Unsigned input (e.g. "1.25" or "1"): ranks matching +/- pairs (e.g. -1.25, +1.25, -1.00, +1.00).
 * - Signed input (e.g. "-1" or "+2"): prioritizes that exact sign.
 * - AXIS input: prioritizes exact & prefix matches across 0..180.
 */
export function filterOpticalOptions(
  options: string[],
  rawInput: string,
  measure: EyeMeasure,
): string[] {
  const q = rawInput.trim();

  if (measure === "axis") {
    if (!q) return commonAxisDefaults;
    const digits = q.replace(/\D/g, "");
    if (!digits) return commonAxisDefaults;
    const exact = options.filter((o) => o === digits);
    const starts = options.filter((o) => o !== digits && o.startsWith(digits));
    const contains = options.filter((o) => !o.startsWith(digits) && o.includes(digits));
    return [...exact, ...starts, ...contains].slice(0, 24);
  }

  if (!q) {
    return commonPowerDefaults.filter((v) => options.includes(v));
  }

  const hasSign = q.startsWith("+") || q.startsWith("-");
  const unsigned = hasSign ? q.slice(1) : q;
  const parsedNum = Number(q);
  const validNum = Number.isFinite(parsedNum);

  const scored = options
    .map((opt) => {
      const optUnsigned = opt.startsWith("+") || opt.startsWith("-") ? opt.slice(1) : opt;
      const optNum = Number(opt);

      if (hasSign) {
        if (opt === q) return { opt, score: 0 };
        if (validNum && optNum === parsedNum) return { opt, score: 1 };
        if (opt.startsWith(q)) return { opt, score: 2 };
        if (opt.includes(q)) return { opt, score: 4 };
        return null;
      }

      // Unsigned query (e.g. "1.25" or "1") matches both - and + symmetrically
      if (validNum && Math.abs(optNum) === Math.abs(parsedNum)) {
        return { opt, score: opt.startsWith("-") ? 0 : 1 };
      }
      if (optUnsigned.startsWith(unsigned)) {
        return { opt, score: opt.startsWith("-") ? 2 : 3 };
      }
      if (optUnsigned.includes(unsigned)) {
        return { opt, score: 5 };
      }
      return null;
    })
    .filter((item): item is { opt: string; score: number } => item !== null)
    .sort((a, b) => a.score - b.score || Math.abs(Number(a.opt)) - Math.abs(Number(b.opt)));

  return scored.slice(0, 24).map((item) => item.opt);
}

export function opticalValueError(text: string, measure: EyeMeasure): string | undefined {
  const value = text.trim();
  if (!value) return undefined;
  const number = Number(value);
  const limit = measure === "sph" ? 30 : 15;
  const valid =
    measure === "axis"
      ? /^\d+$/.test(value) && number <= 180
      : /^[+-]?\d+(\.\d+)?$/.test(value) && Number.isFinite(number) && Math.abs(number) <= limit;
  return valid
    ? undefined
    : measure === "axis"
      ? "AXIS must be between 0 and 180."
      : `${measure.toUpperCase()} must be between -${limit} and +${limit}.`;
}

export function emptyPrescriptionDraft(): PrescriptionDraft {
  return Object.fromEntries(
    eyes.flatMap(({ prefix }) =>
      (["sph", "cyl", "axis"] as const).map((measure) => [`${prefix}_${measure}`, ""]),
    ),
  ) as PrescriptionDraft;
}

export function readEye(values: PrescriptionDraft, prefix: EyePrefix): EyeValues | undefined {
  const eye: EyeValues = {};
  for (const measure of ["sph", "cyl", "axis"] as const) {
    const text = values[`${prefix}_${measure}`].trim();
    if (text) eye[measure] = Number(text);
  }
  return Object.keys(eye).length ? eye : undefined;
}

export function readPrescriptionDraft(values: PrescriptionDraft): CustomerPayload["prescription"] {
  const result: NonNullable<CustomerPayload["prescription"]> = {};
  for (const { prefix } of eyes) {
    const eye = readEye(values, prefix);
    if (eye) result[prefix] = eye;
  }
  return Object.keys(result).length ? result : undefined;
}

export function validDate(value: string): boolean {
  if (!value) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function validMoney(value: string): boolean {
  return /^\d+(\.\d{1,2})?$/.test(value) && Number(value) <= 9999999999.99;
}

export function frameLabel(frame: FrameProduct): string {
  return `${frame.brand} - ${frame.model}`;
}
export function lensLabel(lens: LensProduct): string {
  return [lens.company, lens.lensName, lens.visionType, lens.coating].filter(Boolean).join(" - ");
}
export function frameSearchText(frame: FrameProduct): string {
  return [frame.brand, frame.model, frame.frameCode, frame.frameStyle].filter(Boolean).join(" ");
}
export function lensSearchText(lens: LensProduct): string {
  return [lens.company, lens.lensName, lens.visionType, lens.coating, lens.lensCode]
    .filter(Boolean)
    .join(" ");
}
export function productSelection<T extends { id: string }>(
  selected: T | string | null,
  label: (product: T) => string,
) {
  return typeof selected === "string"
    ? { text: selected, catalogId: "" }
    : { text: selected ? label(selected) : "", catalogId: selected?.id ?? "" };
}
