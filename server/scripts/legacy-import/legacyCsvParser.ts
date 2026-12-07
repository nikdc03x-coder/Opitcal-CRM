import fs from "node:fs";
import path from "node:path";

export const DEFAULT_LEGACY_CSV_PATH = path.resolve(
  __dirname,
  "../../../@1 opticalShopDB.customers.csv",
);

export type RawCsvRow = {
  rowNumber: number;
  _id: string;
  name: string;
  mobNumber: string;
  specsType: string;
  lensType: string;
  reDistSph: string;
  reDistCyl: string;
  reDistAxis: string;
  reNearSph: string;
  reNearCyl: string;
  reNearAxis: string;
  leDistSph: string;
  leDistCyl: string;
  leDistAxis: string;
  leNearSph: string;
  leNearCyl: string;
  leNearAxis: string;
  mrp: string;
  createdAt: string;
  updatedAt: string;
  __v: string;
  gender: string;
  reference: string;
  spacedGender: string;
  paymentsCash: string;
  paymentsUpi: string;
  paymentsCard: string;
};

export type ParsedVisit = {
  rowNumber: number;
  legacyId: string;
  name: string;
  mobNumber: string | null;
  gender: string | null;
  reference: string | null;
  specsType: string | null;
  lensType: string | null;
  mrp: string;
  createdAt: Date;
  updatedAt: Date;
  purchaseDate: Date;
  hasPrescription: boolean;
  rx: {
    reDistSph: string | null;
    reDistCyl: string | null;
    reDistAxis: number | null;
    reNearSph: string | null;
    reNearCyl: string | null;
    reNearAxis: number | null;
    leDistSph: string | null;
    leDistCyl: string | null;
    leDistAxis: number | null;
    leNearSph: string | null;
    leNearCyl: string | null;
    leNearAxis: number | null;
  };
  paymentNote: string | null;
  literalNullConvertedCount: number;
};

export type CustomerGroup = {
  groupKey: string;
  primaryLegacyId: string;
  name: string;
  mobNumber: string | null;
  gender: string | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
  visits: ParsedVisit[];
  hadGenderConflict: boolean;
};

/**
 * RFC-4180 compliant CSV parser supporting UTF-8 BOM, quoted fields, and CRLF/LF.
 */
export function parseCsvMatrix(content: string): string[][] {
  const text = content.charCodeAt(0) === 0xfeff ? content.slice(1) : content;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\r") {
      if (text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}

const EXPECTED_HEADERS = [
  "_id",
  "name",
  "mobNumber",
  "specsType",
  "lensType",
  "re_dist.sph",
  "re_dist.cyl",
  "re_dist.axis",
  "re_near.sph",
  "re_near.cyl",
  "re_near.axis",
  "le_dist.sph",
  "le_dist.cyl",
  "le_dist.axis",
  "le_near.sph",
  "le_near.cyl",
  "le_near.axis",
  "mrp",
  "createdAt",
  "updatedAt",
  "__v",
  "gender",
  "reference",
  " gender ",
  "payments.cash",
  "payments.upi",
  "payments.card",
] as const;

const istDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function toIstDateOnly(date: Date): Date {
  const ymd = istDateFormatter.format(date); // YYYY-MM-DD
  return new Date(`${ymd}T00:00:00.000Z`);
}

function parseOptionalDecimal(value: string, label: string, rowNum: number): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!/^-?\d+(\.\d{1,2})?$/.test(trimmed)) {
    throw new Error(`Row ${rowNum}: invalid Decimal(5,2) in ${label}: "${value}"`);
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num) || Math.abs(num) >= 1000) {
    throw new Error(`Row ${rowNum}: out-of-range Decimal(5,2) in ${label}: "${value}"`);
  }
  return trimmed;
}

function parseOptionalAxis(value: string, label: string, rowNum: number): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!/^-?\d+$/.test(trimmed)) {
    throw new Error(`Row ${rowNum}: invalid Int axis in ${label}: "${value}"`);
  }
  const num = Number.parseInt(trimmed, 10);
  if (num < 0 || num > 180) {
    throw new Error(`Row ${rowNum}: out-of-range axis (0..180) in ${label}: "${value}"`);
  }
  return num;
}

function parseProductText(value: string): { value: string | null; convertedNull: boolean } {
  const trimmed = value.trim();
  if (!trimmed) return { value: null, convertedNull: false };
  if (trimmed.toLowerCase() === "null") {
    return { value: null, convertedNull: true };
  }
  return { value: trimmed, convertedNull: false };
}

function parseIsoTimestamp(value: string, label: string, rowNum: number): Date {
  const trimmed = value.trim();
  const date = new Date(trimmed);
  if (!trimmed || Number.isNaN(date.getTime())) {
    throw new Error(`Row ${rowNum}: invalid ISO timestamp in ${label}: "${value}"`);
  }
  return date;
}

export function loadAndGroupLegacyCsv(csvPath: string): {
  visits: ParsedVisit[];
  groups: CustomerGroup[];
  stats: {
    rowsRead: number;
    uniqueCustomers: number;
    mergedRepeatGroups: number;
    mergedExtraVisits: number;
    prescriptionsCount: number;
    literalNullStringsConverted: number;
    paymentSplitRowsPreserved: number;
    genderConflictGroups: number;
    emptyNameRows: number[];
    nonDigitPhoneRows: Array<{ rowNumber: number; name: string; mobNumber: string }>;
  };
} {
  const content = fs.readFileSync(csvPath, "utf-8");
  const matrix = parseCsvMatrix(content);
  if (matrix.length < 2) {
    throw new Error("CSV file has no data rows.");
  }

  const headers = matrix[0];
  if (
    headers.length !== EXPECTED_HEADERS.length ||
    EXPECTED_HEADERS.some((expected, idx) => headers[idx] !== expected)
  ) {
    throw new Error(
      `CSV headers do not match expected schema.\nExpected: ${JSON.stringify(EXPECTED_HEADERS)}\nActual:   ${JSON.stringify(headers)}`,
    );
  }

  const visits: ParsedVisit[] = [];
  const seenIds = new Set<string>();
  let literalNullStringsConverted = 0;
  let paymentSplitRowsPreserved = 0;
  const emptyNameRows: number[] = [];
  const nonDigitPhoneRows: Array<{ rowNumber: number; name: string; mobNumber: string }> = [];

  for (let i = 1; i < matrix.length; i++) {
    const cols = matrix[i];
    const rowNumber = i + 1;
    if (cols.length !== EXPECTED_HEADERS.length) {
      throw new Error(
        `Row ${rowNumber}: expected ${EXPECTED_HEADERS.length} columns, found ${cols.length}.`,
      );
    }

    const raw: RawCsvRow = {
      rowNumber,
      _id: cols[0],
      name: cols[1],
      mobNumber: cols[2],
      specsType: cols[3],
      lensType: cols[4],
      reDistSph: cols[5],
      reDistCyl: cols[6],
      reDistAxis: cols[7],
      reNearSph: cols[8],
      reNearCyl: cols[9],
      reNearAxis: cols[10],
      leDistSph: cols[11],
      leDistCyl: cols[12],
      leDistAxis: cols[13],
      leNearSph: cols[14],
      leNearCyl: cols[15],
      leNearAxis: cols[16],
      mrp: cols[17],
      createdAt: cols[18],
      updatedAt: cols[19],
      __v: cols[20],
      gender: cols[21],
      reference: cols[22],
      spacedGender: cols[23],
      paymentsCash: cols[24],
      paymentsUpi: cols[25],
      paymentsCard: cols[26],
    };

    const legacyId = raw._id.trim();
    if (!legacyId) throw new Error(`Row ${rowNumber}: empty _id`);
    if (seenIds.has(legacyId)) throw new Error(`Row ${rowNumber}: duplicate _id ${legacyId}`);
    seenIds.add(legacyId);

    const name = raw.name.trim();
    const mobTrimmed = raw.mobNumber.trim();
    const mobNumber = mobTrimmed ? mobTrimmed : null;

    if (!name) emptyNameRows.push(rowNumber);
    if (mobNumber && !/^\d+$/.test(mobNumber)) {
      nonDigitPhoneRows.push({ rowNumber, name, mobNumber });
    }

    const genderTrimmed = raw.gender.trim() || raw.spacedGender.trim();
    const gender = genderTrimmed ? genderTrimmed : null;

    const refTrimmed = raw.reference.trim();
    const reference = refTrimmed ? refTrimmed : null;

    const specsParsed = parseProductText(raw.specsType);
    const lensParsed = parseProductText(raw.lensType);
    const convertedCount =
      (specsParsed.convertedNull ? 1 : 0) + (lensParsed.convertedNull ? 1 : 0);
    literalNullStringsConverted += convertedCount;

    const mrpTrimmed = raw.mrp.trim();
    if (!/^\d+(\.\d{1,2})?$/.test(mrpTrimmed)) {
      throw new Error(`Row ${rowNumber}: invalid mrp "${raw.mrp}"`);
    }

    const createdAt = parseIsoTimestamp(raw.createdAt, "createdAt", rowNumber);
    const updatedAt = parseIsoTimestamp(raw.updatedAt, "updatedAt", rowNumber);
    const purchaseDate = toIstDateOnly(createdAt);

    const rx = {
      reDistSph: parseOptionalDecimal(raw.reDistSph, "re_dist.sph", rowNumber),
      reDistCyl: parseOptionalDecimal(raw.reDistCyl, "re_dist.cyl", rowNumber),
      reDistAxis: parseOptionalAxis(raw.reDistAxis, "re_dist.axis", rowNumber),
      reNearSph: parseOptionalDecimal(raw.reNearSph, "re_near.sph", rowNumber),
      reNearCyl: parseOptionalDecimal(raw.reNearCyl, "re_near.cyl", rowNumber),
      reNearAxis: parseOptionalAxis(raw.reNearAxis, "re_near.axis", rowNumber),
      leDistSph: parseOptionalDecimal(raw.leDistSph, "le_dist.sph", rowNumber),
      leDistCyl: parseOptionalDecimal(raw.leDistCyl, "le_dist.cyl", rowNumber),
      leDistAxis: parseOptionalAxis(raw.leDistAxis, "le_dist.axis", rowNumber),
      leNearSph: parseOptionalDecimal(raw.leNearSph, "le_near.sph", rowNumber),
      leNearCyl: parseOptionalDecimal(raw.leNearCyl, "le_near.cyl", rowNumber),
      leNearAxis: parseOptionalAxis(raw.leNearAxis, "le_near.axis", rowNumber),
    };

    const hasPrescription = Object.values(rx).some((v) => v !== null);

    let paymentNote: string | null = null;
    if (raw.paymentsCash.trim() || raw.paymentsUpi.trim() || raw.paymentsCard.trim()) {
      paymentSplitRowsPreserved++;
      paymentNote = `[Legacy Payment (${legacyId}): Cash=${raw.paymentsCash.trim() || "0"}, UPI=${raw.paymentsUpi.trim() || "0"}, Card=${raw.paymentsCard.trim() || "0"}]`;
    }

    visits.push({
      rowNumber,
      legacyId,
      name,
      mobNumber,
      gender,
      reference,
      specsType: specsParsed.value,
      lensType: lensParsed.value,
      mrp: mrpTrimmed,
      createdAt,
      updatedAt,
      purchaseDate,
      hasPrescription,
      rx,
      paymentNote,
      literalNullConvertedCount: convertedCount,
    });
  }

  // Group visits by normalized (name, mobNumber), keeping empty names and placeholder "9999999999" separate.
  const groupMap = new Map<string, ParsedVisit[]>();
  for (const visit of visits) {
    const canDeduplicate =
      visit.name !== "" && visit.mobNumber !== null && visit.mobNumber !== "9999999999";

    const groupKey = canDeduplicate
      ? `${visit.name.replace(/\s+/g, " ").toLowerCase()}|${visit.mobNumber}`
      : `solo:${visit.legacyId}`;

    const list = groupMap.get(groupKey);
    if (list) {
      list.push(visit);
    } else {
      groupMap.set(groupKey, [visit]);
    }
  }

  const groups: CustomerGroup[] = [];
  let mergedRepeatGroups = 0;
  let mergedExtraVisits = 0;
  let genderConflictGroups = 0;

  for (const [groupKey, groupVisits] of groupMap.entries()) {
    // Sort chronologically so earliest visit defines primary customer profile & createdAt.
    groupVisits.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

    if (groupVisits.length > 1) {
      mergedRepeatGroups++;
      mergedExtraVisits += groupVisits.length - 1;
    }

    const primary = groupVisits[0];
    const earliestCreatedAt = groupVisits[0].createdAt;
    const latestUpdatedAt = groupVisits.reduce(
      (latest, v) => (v.updatedAt.getTime() > latest.getTime() ? v.updatedAt : latest),
      groupVisits[0].updatedAt,
    );

    const primaryGender = primary.gender ?? groupVisits.find((v) => v.gender !== null)?.gender ?? null;

    // Preserve all distinct references, payment notes, and any conflicting genders across merged visits.
    const noteParts: string[] = [];
    const seenNotes = new Set<string>();
    let hadGenderConflict = false;

    for (const v of groupVisits) {
      if (v.reference && !seenNotes.has(v.reference)) {
        seenNotes.add(v.reference);
        noteParts.push(v.reference);
      }
      if (v.paymentNote && !seenNotes.has(v.paymentNote)) {
        seenNotes.add(v.paymentNote);
        noteParts.push(v.paymentNote);
      }
      if (v.gender && primaryGender && v.gender !== primaryGender) {
        hadGenderConflict = true;
        const conflictNote = `[Legacy Visit (${v.legacyId}) Gender: ${v.gender}]`;
        if (!seenNotes.has(conflictNote)) {
          seenNotes.add(conflictNote);
          noteParts.push(conflictNote);
        }
      }
    }

    if (hadGenderConflict) genderConflictGroups++;

    groups.push({
      groupKey,
      primaryLegacyId: primary.legacyId,
      name: primary.name,
      mobNumber: primary.mobNumber,
      gender: primaryGender,
      notes: noteParts.length > 0 ? noteParts.join(" | ") : null,
      createdAt: earliestCreatedAt,
      updatedAt: latestUpdatedAt,
      visits: groupVisits,
      hadGenderConflict,
    });
  }

  return {
    visits,
    groups,
    stats: {
      rowsRead: visits.length,
      uniqueCustomers: groups.length,
      mergedRepeatGroups,
      mergedExtraVisits,
      prescriptionsCount: visits.filter((v) => v.hasPrescription).length,
      literalNullStringsConverted,
      paymentSplitRowsPreserved,
      genderConflictGroups,
      emptyNameRows,
      nonDigitPhoneRows,
    },
  };
}
