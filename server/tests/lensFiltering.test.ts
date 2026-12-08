import assert from "node:assert/strict";
import test from "node:test";
import {
  analyzeRxForLensCategory,
  filterLensesForRx,
  formatLensOptionMeta,
  normalizeVisionCategory,
} from "../../client/src/utils/lensFiltering";
import type { LensProduct } from "../../client/src/models/catalog";
import type { Prescription } from "../../client/src/models/customer";

const makeLens = (overrides: Partial<LensProduct> & { id: string }): LensProduct => ({
  id: overrides.id,
  shopId: "shop-1",
  company: overrides.company ?? "Essilor",
  lensName: overrides.lensName ?? "Crizal",
  visionType: overrides.visionType ?? "Single Vision",
  coating: overrides.coating ?? "ARC",
  lensCode: overrides.lensCode ?? null,
  description: overrides.description ?? null,
  isActive: overrides.isActive ?? true,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
});

const catalog: LensProduct[] = [
  makeLens({ id: "sv-active", lensName: "Crizal Rock", visionType: "Single Vision" }),
  makeLens({ id: "sv-abbrev", lensName: "BlueCut SV", visionType: "  sv  " }),
  makeLens({ id: "bf-active", lensName: "KT Bifocal", visionType: "Bifocal" }),
  makeLens({ id: "bf-kt", lensName: "Kryptok Glass", visionType: "D-Bifocal" }),
  makeLens({ id: "prog-active", lensName: "Varilux Comfort", visionType: "Progressive" }),
  makeLens({ id: "prog-pal", lensName: "Digital PAL", visionType: "PAL" }),
  makeLens({
    id: "sv-inactive",
    lensName: "Legacy SV",
    visionType: "Single Vision",
    isActive: false,
  }),
  makeLens({
    id: "other-active",
    lensName: "Special Prism",
    visionType: "Custom Specialty",
    isActive: true,
  }),
];

test("normalizeVisionCategory handles casing, spacing, hyphens, and abbreviations", () => {
  assert.equal(normalizeVisionCategory("Single Vision"), "SINGLE_VISION");
  assert.equal(normalizeVisionCategory("  single-vision "), "SINGLE_VISION");
  assert.equal(normalizeVisionCategory("SV"), "SINGLE_VISION");
  assert.equal(normalizeVisionCategory("Reading"), "SINGLE_VISION");

  assert.equal(normalizeVisionCategory("Bifocal"), "BIFOCAL");
  assert.equal(normalizeVisionCategory("bi-focal"), "BIFOCAL");
  assert.equal(normalizeVisionCategory("KT"), "BIFOCAL");
  assert.equal(normalizeVisionCategory("D-Bifocal"), "BIFOCAL");

  assert.equal(normalizeVisionCategory("Progressive"), "PROGRESSIVE");
  assert.equal(normalizeVisionCategory("PAL"), "PROGRESSIVE");
  assert.equal(normalizeVisionCategory("Varifocal"), "PROGRESSIVE");
  assert.equal(normalizeVisionCategory("Multifocal"), "PROGRESSIVE");

  assert.equal(normalizeVisionCategory("Custom Specialty"), "OTHER");
  assert.equal(normalizeVisionCategory(""), "OTHER");
  assert.equal(normalizeVisionCategory(null), "OTHER");
});

test("analyzeRxForLensCategory detects NONE, SINGLE_VISION, and MULTIFOCAL accurately", () => {
  const empty = analyzeRxForLensCategory(null);
  assert.equal(empty.mode, "NONE");
  assert.equal(empty.allowedCategories, null);

  const distOnly = analyzeRxForLensCategory({ re_dist_sph: "-1.50", le_dist_sph: "-1.25" });
  assert.equal(distOnly.mode, "SINGLE_VISION");
  assert.deepEqual(distOnly.allowedCategories, ["SINGLE_VISION"]);

  const nearOnly = analyzeRxForLensCategory({ re_near_sph: "+1.75", le_near_sph: "+1.75" });
  assert.equal(nearOnly.mode, "SINGLE_VISION");
  assert.deepEqual(nearOnly.allowedCategories, ["SINGLE_VISION"]);

  const zeroAdd = analyzeRxForLensCategory({
    re_dist_sph: "-1.00",
    re_near_sph: "-1.00",
  });
  assert.equal(zeroAdd.mode, "SINGLE_VISION");
  assert.deepEqual(zeroAdd.allowedCategories, ["SINGLE_VISION"]);

  const positiveAdd = analyzeRxForLensCategory({
    re_dist_sph: "-1.00",
    re_near_sph: "+1.00",
    le_dist_sph: "-1.25",
    le_near_sph: "+0.75",
  });
  assert.equal(positiveAdd.mode, "MULTIFOCAL");
  assert.deepEqual(positiveAdd.allowedCategories, ["BIFOCAL", "PROGRESSIVE"]);
  assert.equal(positiveAdd.displayAdd, "+2.00 D");

  const savedEntity: Prescription = {
    id: "rx-1",
    customerId: "cust-1",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    reDistSph: "-0.50",
    reDistCyl: null,
    reDistAxis: null,
    reNearSph: "+1.50",
    reNearCyl: null,
    reNearAxis: null,
    leDistSph: "-0.50",
    leDistCyl: null,
    leDistAxis: null,
    leNearSph: "+1.50",
    leNearCyl: null,
    leNearAxis: null,
  };
  const fromSaved = analyzeRxForLensCategory(savedEntity);
  assert.equal(fromSaved.mode, "MULTIFOCAL");
  assert.deepEqual(fromSaved.allowedCategories, ["BIFOCAL", "PROGRESSIVE"]);
  assert.equal(fromSaved.displayAdd, "+2.00 D");
});

test("filterLensesForRx filters active lenses, supports overrides, and protects custom text", () => {
  // Single Vision Rx filters strictly to active Single Vision lenses
  const svResult = filterLensesForRx(catalog, {
    rx: { re_dist_sph: "-2.00" },
  });
  assert.deepEqual(
    svResult.options.map((l) => l.id),
    ["sv-active", "sv-abbrev"],
  );

  // Multifocal Rx (ADD > 0) filters strictly to active Bifocal & Progressive lenses
  const mfResult = filterLensesForRx(catalog, {
    rx: { re_dist_sph: "-1.00", re_near_sph: "+1.25" },
  });
  assert.deepEqual(
    mfResult.options.map((l) => l.id),
    ["bf-active", "bf-kt", "prog-active", "prog-pal"],
  );

  // Explicit category narrows Multifocal to Progressive only
  const progOnly = filterLensesForRx(catalog, {
    rx: { re_dist_sph: "-1.00", re_near_sph: "+1.25" },
    explicitCategory: "PROGRESSIVE",
  });
  assert.deepEqual(
    progOnly.options.map((l) => l.id),
    ["prog-active", "prog-pal"],
  );

  // Show all lens types bypasses category filter but still hides inactive lenses
  const allActive = filterLensesForRx(catalog, {
    rx: { re_dist_sph: "-2.00" },
    showAllLenses: true,
  });
  assert.equal(allActive.options.length, 7);
  assert.equal(
    allActive.options.some((l) => !l.isActive),
    false,
  );

  // Custom free-text lens (no catalog ID) is always compatible (never auto-cleared)
  const customText = filterLensesForRx(catalog, {
    rx: { re_dist_sph: "-1.00", re_near_sph: "+1.25" },
    selectedCatalogId: null,
  });
  assert.equal(customText.isSelectionCompatible, true);

  // Catalog-linked Single Vision lens becomes incompatible when Rx switches to Multifocal
  const mismatch = filterLensesForRx(catalog, {
    rx: { re_dist_sph: "-1.00", re_near_sph: "+1.25" },
    selectedCatalogId: "sv-active",
  });
  assert.equal(mismatch.isSelectionCompatible, false);
});

test("filterLensesForRx preserves legacy inactive/mismatched lenses in edit mode", () => {
  const editLegacy = filterLensesForRx(catalog, {
    rx: { re_dist_sph: "-1.00", re_near_sph: "+1.25" },
    selectedCatalogId: "sv-inactive",
    preserveSavedSelection: true,
  });

  assert.equal(editLegacy.isSelectionCompatible, false);
  assert.equal(editLegacy.preservedLegacyLens?.id, "sv-inactive");
  assert.equal(editLegacy.preservedLegacyReason, "inactive_and_mismatch");
  assert.equal(editLegacy.options[0].id, "sv-inactive");
  assert.equal(editLegacy.matchingActiveCount, 4);

  const meta = formatLensOptionMeta(catalog[0]);
  assert.equal(meta.primary, "Essilor — Crizal Rock");
  assert.equal(meta.categoryLabel, "Single Vision");
  assert.equal(meta.coating, "ARC");
});
