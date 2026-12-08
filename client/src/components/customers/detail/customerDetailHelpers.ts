import type { CustomerRecord, Prescription } from "../../../models/customer";
import { measurementDifference, type PurchaseFlag } from "../../../utils/customerHistory";

export function displayValue(value: string | number | null | undefined): string {
  return value === null || value === undefined || value === "" ? "—" : String(value);
}

export function formatMoney(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return "—";
  const num = Number(value);
  if (!Number.isFinite(num)) return "—";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

export function formatCalendarDate(value: string | null | undefined): string {
  if (!value) return "Not recorded";
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return "Unknown date";
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() + 1 !== month ||
    date.getUTCDate() !== day
  ) {
    return "Unknown date";
  }
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function formatPower(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return "—";
  const num = Number(value);
  if (!Number.isFinite(num)) return "—";
  const safe = Object.is(num, -0) ? 0 : num;
  return `${safe > 0 ? "+" : ""}${safe.toFixed(2)}`;
}

export function calculateAdd(
  nearSph: string | number | null | undefined,
  distSph: string | number | null | undefined,
): string | null {
  if (
    nearSph === null ||
    nearSph === undefined ||
    nearSph === "" ||
    distSph === null ||
    distSph === undefined ||
    distSph === ""
  ) {
    return null;
  }
  const near = Number(nearSph);
  const dist = Number(distSph);
  if (!Number.isFinite(near) || !Number.isFinite(dist)) return null;
  const add = measurementDifference(near, dist)!;
  const safe = Object.is(add, -0) ? 0 : add;
  return `${safe > 0 ? "+" : ""}${safe.toFixed(2)} D`;
}

export function classifyRx(prescription: Prescription): {
  label: string;
  color: "primary" | "info" | "secondary" | "default";
} {
  const hasDist = Boolean(
    prescription.reDistSph ||
    prescription.reDistCyl ||
    prescription.leDistSph ||
    prescription.leDistCyl,
  );
  const hasNear = Boolean(
    prescription.reNearSph ||
    prescription.reNearCyl ||
    prescription.leNearSph ||
    prescription.leNearCyl,
  );
  if (hasDist && hasNear) return { label: "Distance + Near", color: "primary" };
  if (hasDist) return { label: "Distance", color: "info" };
  if (hasNear) return { label: "Near", color: "secondary" };
  return { label: "Standard Rx", color: "default" };
}

export const purchaseFlagInfo: Record<
  PurchaseFlag,
  { label: string; color: "primary" | "success" | "info" | "default" }
> = {
  FRAME_ONLY: { label: "Frame Only", color: "info" },
  LENS_ONLY: { label: "Lens Only", color: "success" },
  FRAME_AND_LENS: { label: "Frame + Lens", color: "primary" },
  NOT_SPECIFIED: { label: "Not Specified", color: "default" },
};

export function countItemsInRecord(record: CustomerRecord): number {
  const hasFrame = Boolean(record.specsType?.trim() || record.frameCatalogId);
  const hasLens = Boolean(record.lensType?.trim() || record.lensCatalogId);
  if (hasFrame && hasLens) return 2;
  return 1;
}

export function whatsappUrl(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 7) return null;
  const e164 = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${e164}`;
}
