import "dotenv/config";
import { prisma } from "../../src/config/database";
import { DEFAULT_LEGACY_CSV_PATH, loadAndGroupLegacyCsv } from "./legacyCsvParser";

function getArgValue(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx === -1 || idx + 1 >= process.argv.length) return undefined;
  return process.argv[idx + 1];
}

function toPaise(amount: string | number | { toString(): string } | null | undefined): bigint {
  if (amount === null || amount === undefined) return 0n;
  const str = amount.toString().trim();
  const negative = str.startsWith("-");
  const unsigned = negative ? str.slice(1) : str;
  const [wholePart, fracPart = ""] = unsigned.split(".");
  const paddedFrac = (fracPart + "00").slice(0, 2);
  const value = BigInt(wholePart || "0") * 100n + BigInt(paddedFrac);
  return negative ? -value : value;
}

function decimalEq(
  expected: string | null,
  actual: { toString(): string } | null | undefined,
): boolean {
  if (expected === null && (actual === null || actual === undefined)) return true;
  if (expected === null || actual === null || actual === undefined) return false;
  return Number(expected) === Number(actual.toString());
}

async function main() {
  const csvPath = getArgValue("--input") ?? DEFAULT_LEGACY_CSV_PATH;
  const { visits, groups, stats } = loadAndGroupLegacyCsv(csvPath);

  const [dbCustomers, dbRecords, dbPrescriptions] = await Promise.all([
    prisma.customer.findMany({
      where: { legacyMongoId: { not: null } },
    }),
    prisma.customerRecord.findMany({
      where: { legacyMongoId: { not: null } },
      include: { prescription: true, customer: true },
    }),
    prisma.prescription.findMany({
      where: { createdForPurchaseId: { not: null } },
    }),
  ]);

  const failures: string[] = [];

  // 1. Exact count parity
  if (dbCustomers.length !== groups.length) {
    failures.push(`Customer count mismatch: expected ${groups.length}, got ${dbCustomers.length}`);
  }
  if (dbRecords.length !== visits.length) {
    failures.push(
      `CustomerRecord count mismatch: expected ${visits.length}, got ${dbRecords.length}`,
    );
  }
  if (dbPrescriptions.length !== stats.prescriptionsCount) {
    failures.push(
      `Prescription count mismatch: expected ${stats.prescriptionsCount}, got ${dbPrescriptions.length}`,
    );
  }

  // 2. Exact MRP sum parity (in paise)
  const expectedMrpPaise = visits.reduce((sum, v) => sum + toPaise(v.mrp), 0n);
  const actualMrpPaise = dbRecords.reduce((sum, r) => sum + toPaise(r.mrp), 0n);
  if (expectedMrpPaise !== actualMrpPaise) {
    failures.push(
      `Total MRP mismatch (paise): expected ${expectedMrpPaise.toString()}, got ${actualMrpPaise.toString()}`,
    );
  }

  // 3. Per-customer parity (name, mobNumber, gender, notes, reference=null)
  const customerByLegacyId = new Map(dbCustomers.map((c) => [c.legacyMongoId!, c]));
  for (const group of groups) {
    const c = customerByLegacyId.get(group.primaryLegacyId);
    if (!c) {
      failures.push(`Missing Customer for legacyMongoId=${group.primaryLegacyId}`);
      continue;
    }
    if (c.name !== group.name) {
      failures.push(
        `Customer ${group.primaryLegacyId} name mismatch: "${c.name}" vs "${group.name}"`,
      );
    }
    if (c.mobNumber !== group.mobNumber) {
      failures.push(
        `Customer ${group.primaryLegacyId} mobNumber mismatch: "${c.mobNumber}" vs "${group.mobNumber}"`,
      );
    }
    if (c.gender !== group.gender) {
      failures.push(
        `Customer ${group.primaryLegacyId} gender mismatch: "${c.gender}" vs "${group.gender}"`,
      );
    }
    if (c.notes !== group.notes) {
      failures.push(
        `Customer ${group.primaryLegacyId} notes mismatch: "${c.notes}" vs "${group.notes}"`,
      );
    }
    if (c.reference !== null) {
      failures.push(
        `Customer ${group.primaryLegacyId} reference should be null, got "${c.reference}"`,
      );
    }
  }

  // 4. Per-visit & per-prescription field parity
  const recordByLegacyId = new Map(dbRecords.map((r) => [r.legacyMongoId!, r]));
  for (const visit of visits) {
    const r = recordByLegacyId.get(visit.legacyId);
    if (!r) {
      failures.push(`Missing CustomerRecord for legacyMongoId=${visit.legacyId}`);
      continue;
    }
    if (r.specsType !== visit.specsType) {
      failures.push(
        `Record ${visit.legacyId} specsType mismatch: "${r.specsType}" vs "${visit.specsType}"`,
      );
    }
    if (r.lensType !== visit.lensType) {
      failures.push(
        `Record ${visit.legacyId} lensType mismatch: "${r.lensType}" vs "${visit.lensType}"`,
      );
    }
    if (toPaise(r.mrp) !== toPaise(visit.mrp)) {
      failures.push(`Record ${visit.legacyId} mrp mismatch: ${r.mrp} vs ${visit.mrp}`);
    }
    if (r.pricingMode !== "MRP_ONLY") {
      failures.push(`Record ${visit.legacyId} pricingMode mismatch: ${r.pricingMode}`);
    }
    if (r.createdAt.getTime() !== visit.createdAt.getTime()) {
      failures.push(`Record ${visit.legacyId} createdAt mismatch`);
    }

    if (visit.hasPrescription) {
      const rx = r.prescription;
      if (!rx) {
        failures.push(`Record ${visit.legacyId} missing linked Prescription`);
        continue;
      }
      if (rx.customerId !== r.customerId) {
        failures.push(`Record ${visit.legacyId} linked Prescription belongs to another customer`);
      }
      const rxChecks: Array<[string, boolean]> = [
        ["reDistSph", decimalEq(visit.rx.reDistSph, rx.reDistSph)],
        ["reDistCyl", decimalEq(visit.rx.reDistCyl, rx.reDistCyl)],
        ["reDistAxis", visit.rx.reDistAxis === rx.reDistAxis],
        ["reNearSph", decimalEq(visit.rx.reNearSph, rx.reNearSph)],
        ["reNearCyl", decimalEq(visit.rx.reNearCyl, rx.reNearCyl)],
        ["reNearAxis", visit.rx.reNearAxis === rx.reNearAxis],
        ["leDistSph", decimalEq(visit.rx.leDistSph, rx.leDistSph)],
        ["leDistCyl", decimalEq(visit.rx.leDistCyl, rx.leDistCyl)],
        ["leDistAxis", visit.rx.leDistAxis === rx.leDistAxis],
        ["leNearSph", decimalEq(visit.rx.leNearSph, rx.leNearSph)],
        ["leNearCyl", decimalEq(visit.rx.leNearCyl, rx.leNearCyl)],
        ["leNearAxis", visit.rx.leNearAxis === rx.leNearAxis],
      ];
      for (const [field, ok] of rxChecks) {
        if (!ok) {
          failures.push(`Record ${visit.legacyId} Rx field ${field} mismatch`);
        }
      }
    } else if (r.prescriptionId !== null) {
      failures.push(`Record ${visit.legacyId} should not have a Prescription`);
    }
  }

  const summary = {
    verified: failures.length === 0,
    csvRows: visits.length,
    dbCustomers: dbCustomers.length,
    expectedCustomers: groups.length,
    dbRecords: dbRecords.length,
    expectedRecords: visits.length,
    dbPrescriptions: dbPrescriptions.length,
    expectedPrescriptions: stats.prescriptionsCount,
    totalMrpRupees: (Number(actualMrpPaise) / 100).toFixed(2),
    expectedMrpRupees: (Number(expectedMrpPaise) / 100).toFixed(2),
    failureCount: failures.length,
    sampleFailures: failures.slice(0, 20),
  };

  console.log(JSON.stringify(summary, null, 2));
  if (failures.length > 0) {
    process.exitCode = 1;
  }
}

main()
  .catch((error) => {
    console.error("Verification failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
