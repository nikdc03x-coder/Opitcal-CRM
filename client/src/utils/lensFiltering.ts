import type { LensProduct } from "../models/catalog";
import type { Prescription } from "../models/customer";
import type { PrescriptionDraft } from "./opticalForm";

export type SelectableVisionCategory = "SINGLE_VISION" | "BIFOCAL" | "PROGRESSIVE";
export type VisionCategory = SelectableVisionCategory | "OTHER";
export type ExplicitCategoryFilter = "AUTO" | SelectableVisionCategory;
export type DetectedRxMode = "NONE" | "SINGLE_VISION" | "MULTIFOCAL";

export const OFFICIAL_VISION_TYPES = ["Single Vision", "Bifocal", "Progressive"] as const;

export const VISION_CATEGORY_LABELS: Record<VisionCategory, string> = {
  SINGLE_VISION: "Single Vision",
  BIFOCAL: "Bifocal",
  PROGRESSIVE: "Progressive",
  OTHER: "Other",
};

export type RxLike = Partial<PrescriptionDraft> | Partial<Prescription> | null | undefined;

export type RxAnalysis = {
  mode: DetectedRxMode;
  allowedCategories: SelectableVisionCategory[] | null;
  hasDist: boolean;
  hasNear: boolean;
  reAdd: number | null;
  leAdd: number | null;
  displayAdd: string | null;
  badgeLabel: string;
  helperLabel: string;
};

export type PreservedLegacyReason = "inactive" | "mismatch" | "inactive_and_mismatch";

export type FilterLensesParams = {
  rx?: RxLike;
  explicitCategory?: ExplicitCategoryFilter;
  showAllLenses?: boolean;
  selectedCatalogId?: string | null;
  preserveSavedSelection?: boolean;
};

export type FilteredLensesResult = {
  options: LensProduct[];
  matchingActiveCount: number;
  totalActiveCount: number;
  analysis: RxAnalysis;
  effectiveCategories: SelectableVisionCategory[] | null;
  selectedLens: LensProduct | null;
  isSelectionCompatible: boolean;
  preservedLegacyLens: LensProduct | null;
  preservedLegacyReason: PreservedLegacyReason | null;
};

function parseNumber(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  if (!text) return null;
  const num = Number(text);
  return Number.isFinite(num) ? num : null;
}

function roundDiopters(value: number): number {
  const rounded = Math.round(value * 100) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function formatAddDiopters(value: number): string {
  const safe = roundDiopters(value);
  return `${safe > 0 ? "+" : ""}${safe.toFixed(2)} D`;
}

/**
 * Normalize free-text LensCatalog.visionType values into one of the
 * 3 official vision categories (Single Vision, Bifocal, Progressive) or OTHER.
 */
export function normalizeVisionCategory(raw: string | null | undefined): VisionCategory {
  const cleaned = (raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/[-_/]+/g, " ")
    .replace(/\s+/g, " ");

  if (!cleaned) return "OTHER";

  if (
    cleaned === "single vision" ||
    cleaned === "singlevision" ||
    cleaned === "sv" ||
    cleaned === "distance" ||
    cleaned === "near" ||
    cleaned === "reading" ||
    cleaned === "unifocal" ||
    cleaned === "uni focal" ||
    cleaned.startsWith("single ")
  ) {
    return "SINGLE_VISION";
  }

  if (
    cleaned === "bifocal" ||
    cleaned === "bi focal" ||
    cleaned === "bf" ||
    cleaned === "kt" ||
    cleaned === "kryptok" ||
    cleaned === "d bifocal" ||
    cleaned === "dbifocal" ||
    cleaned === "flat top" ||
    cleaned === "flattop" ||
    cleaned === "executive" ||
    cleaned.includes("bifocal") ||
    cleaned.includes("bi focal")
  ) {
    return "BIFOCAL";
  }

  if (
    cleaned === "progressive" ||
    cleaned === "prog" ||
    cleaned === "pal" ||
    cleaned === "varifocal" ||
    cleaned === "vari focal" ||
    cleaned === "multifocal" ||
    cleaned === "multi focal" ||
    cleaned === "mf" ||
    cleaned === "no line" ||
    cleaned === "noline" ||
    cleaned.includes("progressive") ||
    cleaned.includes("varifocal") ||
    cleaned.includes("multifocal")
  ) {
    return "PROGRESSIVE";
  }

  return "OTHER";
}

function readRxField(
  rx: RxLike,
  draftKey: keyof PrescriptionDraft,
  entityKey: keyof Prescription,
): number | null {
  if (!rx) return null;
  if (draftKey in rx) {
    return parseNumber((rx as Partial<PrescriptionDraft>)[draftKey]);
  }
  if (entityKey in rx) {
    return parseNumber((rx as Partial<Prescription>)[entityKey] as string | number | null);
  }
  return null;
}

/**
 * Analyze a prescription draft or saved Prescription entity to determine
 * whether it requires Single Vision or Multifocal (Bifocal / Progressive) lenses.
 */
export function analyzeRxForLensCategory(rx: RxLike): RxAnalysis {
  const reDistSph = readRxField(rx, "re_dist_sph", "reDistSph");
  const reDistCyl = readRxField(rx, "re_dist_cyl", "reDistCyl");
  const leDistSph = readRxField(rx, "le_dist_sph", "leDistSph");
  const leDistCyl = readRxField(rx, "le_dist_cyl", "leDistCyl");

  const reNearSph = readRxField(rx, "re_near_sph", "reNearSph");
  const reNearCyl = readRxField(rx, "re_near_cyl", "reNearCyl");
  const leNearSph = readRxField(rx, "le_near_sph", "leNearSph");
  const leNearCyl = readRxField(rx, "le_near_cyl", "leNearCyl");

  const hasDist =
    reDistSph !== null || reDistCyl !== null || leDistSph !== null || leDistCyl !== null;
  const hasNear =
    reNearSph !== null || reNearCyl !== null || leNearSph !== null || leNearCyl !== null;

  const reAdd =
    reNearSph !== null && reDistSph !== null ? roundDiopters(reNearSph - reDistSph) : null;
  const leAdd =
    leNearSph !== null && leDistSph !== null ? roundDiopters(leNearSph - leDistSph) : null;

  if (!hasDist && !hasNear) {
    return {
      mode: "NONE",
      allowedCategories: null,
      hasDist: false,
      hasNear: false,
      reAdd: null,
      leAdd: null,
      displayAdd: null,
      badgeLabel: "No Rx",
      helperLabel: "No prescription entered — showing all active lenses",
    };
  }

  const reNonZeroAdd = reAdd !== null && Math.abs(reAdd) > 0.001;
  const leNonZeroAdd = leAdd !== null && Math.abs(leAdd) > 0.001;
  const hasNonZeroAdd = reNonZeroAdd || leNonZeroAdd;

  // Also treat Distance + Near as multifocal when near values are entered without a
  // matching zero-ADD distance sphere (e.g., near power entered alongside distance CYL).
  const hasUnpairedNearWithDist = hasDist && hasNear && reAdd === null && leAdd === null;

  if (hasNonZeroAdd || hasUnpairedNearWithDist) {
    const representativeAdd =
      reNonZeroAdd && reAdd !== null ? reAdd : leNonZeroAdd && leAdd !== null ? leAdd : null;
    const displayAdd = representativeAdd !== null ? formatAddDiopters(representativeAdd) : null;

    return {
      mode: "MULTIFOCAL",
      allowedCategories: ["BIFOCAL", "PROGRESSIVE"],
      hasDist,
      hasNear,
      reAdd,
      leAdd,
      displayAdd,
      badgeLabel: displayAdd ? `Multifocal (ADD ${displayAdd})` : "Multifocal (Dist + Near)",
      helperLabel: displayAdd
        ? `Detected ADD ${displayAdd} — showing Bifocal & Progressive lenses`
        : "Detected Distance + Near Rx — showing Bifocal & Progressive lenses",
    };
  }

  const singleReason =
    hasDist && !hasNear
      ? "Distance only"
      : !hasDist && hasNear
        ? "Near / Reading only"
        : "ADD 0.00 D";

  return {
    mode: "SINGLE_VISION",
    allowedCategories: ["SINGLE_VISION"],
    hasDist,
    hasNear,
    reAdd,
    leAdd,
    displayAdd: null,
    badgeLabel: `Single Vision (${singleReason})`,
    helperLabel: `Detected ${singleReason} Rx — showing Single Vision lenses`,
  };
}

export function formatCategorySummary(categories: SelectableVisionCategory[] | null): string {
  if (!categories || categories.length === 0) return "All";
  return categories.map((cat) => VISION_CATEGORY_LABELS[cat]).join(" / ");
}

export function formatLensOptionMeta(lens: LensProduct): {
  primary: string;
  categoryLabel: string;
  coating: string | null;
  code: string | null;
} {
  const normalized = normalizeVisionCategory(lens.visionType);
  const categoryLabel =
    normalized === "OTHER" ? lens.visionType.trim() || "Other" : VISION_CATEGORY_LABELS[normalized];

  return {
    primary: `${lens.company} — ${lens.lensName}`,
    categoryLabel,
    coating: lens.coating?.trim() || null,
    code: lens.lensCode?.trim() || null,
  };
}

/**
 * Filter catalog lenses by active status, Rx-detected or explicit vision category,
 * manual "show all" override, and edit-mode backward compatibility.
 */
export function filterLensesForRx(
  lenses: LensProduct[],
  params: FilterLensesParams,
): FilteredLensesResult {
  const {
    rx,
    explicitCategory = "AUTO",
    showAllLenses = false,
    selectedCatalogId = null,
    preserveSavedSelection = false,
  } = params;

  const analysis = analyzeRxForLensCategory(rx);

  const effectiveCategories: SelectableVisionCategory[] | null = showAllLenses
    ? null
    : explicitCategory !== "AUTO"
      ? [explicitCategory]
      : analysis.allowedCategories;

  const activeLenses = lenses.filter((lens) => lens.isActive);

  const matchingActive =
    effectiveCategories === null
      ? activeLenses
      : activeLenses.filter((lens) =>
          (effectiveCategories as readonly VisionCategory[]).includes(
            normalizeVisionCategory(lens.visionType),
          ),
        );

  const cleanCatalogId = selectedCatalogId?.trim() || null;
  const selectedLens = cleanCatalogId
    ? (lenses.find((lens) => lens.id === cleanCatalogId) ?? null)
    : null;

  // Custom free-text entries (no catalog ID) are always treated as compatible
  // so they are never auto-cleared when Rx changes.
  let isSelectionCompatible = true;
  let preservedLegacyLens: LensProduct | null = null;
  let preservedLegacyReason: PreservedLegacyReason | null = null;

  if (selectedLens) {
    const categoryMatches =
      effectiveCategories === null ||
      (effectiveCategories as readonly VisionCategory[]).includes(
        normalizeVisionCategory(selectedLens.visionType),
      );
    const activeMatches = selectedLens.isActive;

    isSelectionCompatible = activeMatches && categoryMatches;

    if (!isSelectionCompatible && preserveSavedSelection) {
      preservedLegacyLens = selectedLens;
      preservedLegacyReason =
        !activeMatches && !categoryMatches
          ? "inactive_and_mismatch"
          : !activeMatches
            ? "inactive"
            : "mismatch";
    }
  }

  const options =
    preservedLegacyLens && !matchingActive.some((lens) => lens.id === preservedLegacyLens.id)
      ? [preservedLegacyLens, ...matchingActive]
      : matchingActive;

  return {
    options,
    matchingActiveCount: matchingActive.length,
    totalActiveCount: activeLenses.length,
    analysis,
    effectiveCategories,
    selectedLens,
    isSelectionCompatible,
    preservedLegacyLens,
    preservedLegacyReason,
  };
}
