import "dotenv/config";
import crypto from "node:crypto";
import { prisma } from "../../src/config/database";
import {
  DEFAULT_LEGACY_CSV_PATH,
  loadAndGroupLegacyCsv,
  type CustomerGroup,
} from "./legacyCsvParser";

const BATCH_SIZE = 25;

function getArgValue(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx === -1 || idx + 1 >= process.argv.length) return undefined;
  return process.argv[idx + 1];
}

async function resolveTargetShop(shopIdArg?: string) {
  if (shopIdArg) {
    const shop = await prisma.shop.findUnique({ where: { id: shopIdArg } });
    if (!shop) throw new Error(`Shop not found for --shop-id ${shopIdArg}`);
    return shop;
  }

  const shops = await prisma.shop.findMany({ orderBy: { createdAt: "asc" } });
  if (shops.length === 0) {
    throw new Error("No Shop exists in NeonDB. Create a shop before running migration.");
  }
  if (shops.length > 1) {
    throw new Error(
      `Multiple shops (${shops.length}) found in NeonDB. Specify --shop-id <uuid> explicitly.`,
    );
  }
  return shops[0];
}

async function processBatch(shopId: string, batch: CustomerGroup[]) {
  let customersCreated = 0;
  let customersExisting = 0;
  let recordsCreated = 0;
  let recordsExisting = 0;
  let prescriptionsCreated = 0;
  let prescriptionsExisting = 0;

  await prisma.$transaction(
    async (tx) => {
      const batchPrimaryIds = batch.map((g) => g.primaryLegacyId);

      // 1. Check existing customers in this batch
      const existingCustomers = await tx.customer.findMany({
        where: { shopId, legacyMongoId: { in: batchPrimaryIds } },
        select: { id: true, legacyMongoId: true },
      });
      const customerIdByLegacyId = new Map<string, string>(
        existingCustomers
          .filter((c): c is { id: string; legacyMongoId: string } => c.legacyMongoId !== null)
          .map((c) => [c.legacyMongoId, c.id]),
      );

      const newCustomersData = [];
      for (const group of batch) {
        if (customerIdByLegacyId.has(group.primaryLegacyId)) {
          customersExisting++;
        } else {
          const newId = crypto.randomUUID();
          customerIdByLegacyId.set(group.primaryLegacyId, newId);
          newCustomersData.push({
            id: newId,
            shopId,
            name: group.name,
            mobNumber: group.mobNumber,
            gender: group.gender,
            reference: null,
            notes: group.notes,
            isActive: true,
            legacyMongoId: group.primaryLegacyId,
            createdAt: group.createdAt,
            updatedAt: group.updatedAt,
          });
        }
      }

      if (newCustomersData.length > 0) {
        await tx.customer.createMany({ data: newCustomersData, skipDuplicates: true });
        customersCreated += newCustomersData.length;
      }

      // 2. Check existing customer records in this batch
      const batchCustomerIds = Array.from(customerIdByLegacyId.values());
      const batchVisitLegacyIds = batch.flatMap((g) => g.visits.map((v) => v.legacyId));

      const existingRecords = await tx.customerRecord.findMany({
        where: {
          customerId: { in: batchCustomerIds },
          legacyMongoId: { in: batchVisitLegacyIds },
        },
        select: { id: true, legacyMongoId: true, prescriptionId: true },
      });
      const existingRecordByLegacyId = new Map(
        existingRecords
          .filter((r) => r.legacyMongoId !== null)
          .map((r) => [r.legacyMongoId!, r]),
      );

      // 3. Prepare bulk Prescriptions & CustomerRecords for missing visits
      const newPrescriptionsData = [];
      const newRecordsData = [];

      for (const group of batch) {
        const customerId = customerIdByLegacyId.get(group.primaryLegacyId)!;

        for (const visit of group.visits) {
          const existingRecord = existingRecordByLegacyId.get(visit.legacyId);
          if (existingRecord) {
            recordsExisting++;
            if (visit.hasPrescription && existingRecord.prescriptionId) {
              prescriptionsExisting++;
            }
            continue;
          }

          const recordId = crypto.randomUUID();
          let prescriptionId: string | null = null;

          if (visit.hasPrescription) {
            prescriptionId = crypto.randomUUID();
            newPrescriptionsData.push({
              id: prescriptionId,
              customerId,
              createdForPurchaseId: recordId,
              reDistSph: visit.rx.reDistSph,
              reDistCyl: visit.rx.reDistCyl,
              reDistAxis: visit.rx.reDistAxis,
              reNearSph: visit.rx.reNearSph,
              reNearCyl: visit.rx.reNearCyl,
              reNearAxis: visit.rx.reNearAxis,
              leDistSph: visit.rx.leDistSph,
              leDistCyl: visit.rx.leDistCyl,
              leDistAxis: visit.rx.leDistAxis,
              leNearSph: visit.rx.leNearSph,
              leNearCyl: visit.rx.leNearCyl,
              leNearAxis: visit.rx.leNearAxis,
              createdAt: visit.createdAt,
              updatedAt: visit.updatedAt,
            });
          }

          newRecordsData.push({
            id: recordId,
            customerId,
            prescriptionId,
            specsType: visit.specsType,
            lensType: visit.lensType,
            pricingMode: "MRP_ONLY" as const,
            frameRate: null,
            lensRate: null,
            mrp: visit.mrp,
            legacyMongoId: visit.legacyId,
            purchaseDate: visit.purchaseDate,
            createdAt: visit.createdAt,
            updatedAt: visit.updatedAt,
          });
        }
      }

      // Insert Prescriptions first (FK -> Customer), then CustomerRecords (FK -> Customer & Prescription)
      if (newPrescriptionsData.length > 0) {
        await tx.prescription.createMany({ data: newPrescriptionsData, skipDuplicates: true });
        prescriptionsCreated += newPrescriptionsData.length;
      }

      if (newRecordsData.length > 0) {
        await tx.customerRecord.createMany({ data: newRecordsData, skipDuplicates: true });
        recordsCreated += newRecordsData.length;
      }
    },
    { maxWait: 10000, timeout: 30000 },
  );

  return {
    customersCreated,
    customersExisting,
    recordsCreated,
    recordsExisting,
    prescriptionsCreated,
    prescriptionsExisting,
  };
}

async function main() {
  const csvPath = getArgValue("--input") ?? DEFAULT_LEGACY_CSV_PATH;
  const shopIdArg = getArgValue("--shop-id");
  const confirmed = process.argv.includes("--confirm");

  const shop = await resolveTargetShop(shopIdArg);
  const { groups, stats } = loadAndGroupLegacyCsv(csvPath);

  // Check existing legacy records in DB for accurate dry-run delta
  const existingCustomerIds = new Set(
    (
      await prisma.customer.findMany({
        where: { shopId: shop.id, legacyMongoId: { not: null } },
        select: { legacyMongoId: true },
      })
    )
      .map((c) => c.legacyMongoId)
      .filter((id): id is string => id !== null),
  );

  const existingRecordIds = new Set(
    (
      await prisma.customerRecord.findMany({
        where: { customer: { shopId: shop.id }, legacyMongoId: { not: null } },
        select: { legacyMongoId: true },
      })
    )
      .map((r) => r.legacyMongoId)
      .filter((id): id is string => id !== null),
  );

  const customersToCreate = groups.filter((g) => !existingCustomerIds.has(g.primaryLegacyId)).length;
  const recordsToCreate = groups.reduce(
    (sum, g) => sum + g.visits.filter((v) => !existingRecordIds.has(v.legacyId)).length,
    0,
  );
  const prescriptionsToCreate = groups.reduce(
    (sum, g) =>
      sum +
      g.visits.filter((v) => v.hasPrescription && !existingRecordIds.has(v.legacyId)).length,
    0,
  );

  const totalBatches = Math.ceil(groups.length / BATCH_SIZE);

  console.log(
    JSON.stringify(
      {
        mode: confirmed ? "EXECUTE" : "DRY_RUN",
        csvPath,
        targetShop: { id: shop.id, name: shop.name, code: shop.code },
        batchSize: BATCH_SIZE,
        totalBatches,
        csvMetrics: stats,
        plannedChanges: {
          customersToCreate,
          customersAlreadyPresent: groups.length - customersToCreate,
          customerRecordsToCreate: recordsToCreate,
          customerRecordsAlreadyPresent: stats.rowsRead - recordsToCreate,
          prescriptionsToCreate,
        },
      },
      null,
      2,
    ),
  );

  if (!confirmed) {
    console.log("\nDRY RUN COMPLETE — Zero database writes were executed.");
    console.log("Run with --confirm to execute the migration.");
    return;
  }

  const startedAt = performance.now();
  const totals = {
    customersCreated: 0,
    customersExisting: 0,
    recordsCreated: 0,
    recordsExisting: 0,
    prescriptionsCreated: 0,
    prescriptionsExisting: 0,
  };

  for (let batchIdx = 0; batchIdx < totalBatches; batchIdx++) {
    const start = batchIdx * BATCH_SIZE;
    const batch = groups.slice(start, start + BATCH_SIZE);
    const res = await processBatch(shop.id, batch);

    totals.customersCreated += res.customersCreated;
    totals.customersExisting += res.customersExisting;
    totals.recordsCreated += res.recordsCreated;
    totals.recordsExisting += res.recordsExisting;
    totals.prescriptionsCreated += res.prescriptionsCreated;
    totals.prescriptionsExisting += res.prescriptionsExisting;

    if ((batchIdx + 1) % 10 === 0 || batchIdx + 1 === totalBatches) {
      console.log(
        `Batch ${batchIdx + 1}/${totalBatches} complete (customers=${totals.customersCreated + totals.customersExisting}, records=${totals.recordsCreated + totals.recordsExisting}, rx=${totals.prescriptionsCreated + totals.prescriptionsExisting})`,
      );
    }
  }

  const elapsedSec = ((performance.now() - startedAt) / 1000).toFixed(2);
  console.log(
    "\nMIGRATION COMPLETE:",
    JSON.stringify({ elapsedSec, ...totals }, null, 2),
  );
}

main()
  .catch((error) => {
    console.error("Migration failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
