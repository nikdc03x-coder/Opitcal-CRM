import "dotenv/config";
import { randomUUID } from "node:crypto";
import { prisma } from "../../src/config/database";
import {
  buildMergedCustomerData,
  normalizeFirstName,
  normalizePhone,
} from "../../src/utils/customerIdentity";

const apply = process.argv.includes("--apply");

async function main() {
  console.log(
    `[consolidate-customers] Mode: ${apply ? "APPLY (non-destructive soft-delete)" : "DRY-RUN (read-only)"}`,
  );

  const customers = await prisma.customer.findMany({
    where: { deletedAt: null, isActive: true },
    include: {
      consent: true,
      _count: {
        select: {
          records: { where: { deletedAt: null } },
          prescriptions: { where: { deletedAt: null } },
        },
      },
    },
    orderBy: [{ createdAt: "asc" }],
  });

  const groups = new Map<string, typeof customers>();
  for (const customer of customers) {
    const first = normalizeFirstName(customer.name);
    const phone = normalizePhone(customer.mobNumber);
    if (!first || !phone || phone.length < 10) continue;
    const key = `${customer.shopId}::${first}::${phone}`;
    const list = groups.get(key) ?? [];
    list.push(customer);
    groups.set(key, list);
  }

  const duplicateGroups = Array.from(groups.entries()).filter(([, list]) => list.length > 1);
  console.log(
    `[consolidate-customers] Scanned ${customers.length} active customers; found ${duplicateGroups.length} duplicate identity group(s).`,
  );

  let consolidatedCustomers = 0;

  for (const [key, group] of duplicateGroups) {
    // Keep the oldest record (breaking ties by most purchase records).
    const sorted = [...group].sort((a, b) => {
      const timeDiff = a.createdAt.getTime() - b.createdAt.getTime();
      if (timeDiff !== 0) return timeDiff;
      return b._count.records - a._count.records;
    });

    const primary = sorted[0];
    const duplicates = sorted.slice(1);

    console.log(
      `  Group ${key}: keeping "${primary.name}" (${primary.id}), merging ${duplicates.length} duplicate(s).`,
    );

    if (!apply) continue;

    await prisma.$transaction(async (tx) => {
      let currentPrimary = {
        name: primary.name,
        mobNumber: normalizePhone(primary.mobNumber) ?? primary.mobNumber,
        gender: primary.gender,
        ageAtRecording: primary.ageAtRecording,
        ageRecordedAt: primary.ageRecordedAt,
        reference: primary.reference,
        notes: primary.notes,
      };

      const accumulatedUpdate: Record<string, unknown> = {};
      if (currentPrimary.mobNumber && currentPrimary.mobNumber !== primary.mobNumber) {
        accumulatedUpdate.mobNumber = currentPrimary.mobNumber;
      }

      for (const dup of duplicates) {
        const delta = buildMergedCustomerData(currentPrimary, {
          name: dup.name,
          mobNumber: dup.mobNumber,
          gender: dup.gender,
          ageAtRecording: dup.ageAtRecording,
          reference: dup.reference,
          notes: dup.notes,
        });
        Object.assign(accumulatedUpdate, delta);
        currentPrimary = { ...currentPrimary, ...delta };

        await tx.customerRecord.updateMany({
          where: { customerId: dup.id },
          data: { customerId: primary.id },
        });
        await tx.prescription.updateMany({
          where: { customerId: dup.id },
          data: { customerId: primary.id },
        });
        await tx.order.updateMany({
          where: { customerId: dup.id },
          data: { customerId: primary.id },
        });
        await tx.reminderSequence.updateMany({
          where: { customerId: dup.id },
          data: { customerId: primary.id },
        });

        if (!primary.consent && dup.consent) {
          await tx.customerCommunicationConsent.update({
            where: { id: dup.consent.id },
            data: { customerId: primary.id },
          });
        }

        await tx.customer.update({
          where: { id: dup.id },
          data: {
            isActive: false,
            deletedAt: new Date(),
            deletionGroupId: randomUUID(),
          },
        });
        consolidatedCustomers++;
      }

      if (Object.keys(accumulatedUpdate).length > 0) {
        await tx.customer.update({
          where: { id: primary.id },
          data: accumulatedUpdate,
        });
      }
    });
  }

  console.log(
    apply
      ? `[consolidate-customers] Completed: soft-deleted ${consolidatedCustomers} duplicate shell(s) safely.`
      : `[consolidate-customers] Dry-run complete. Re-run with --apply to consolidate.`,
  );
}

main()
  .catch((err) => {
    console.error("[consolidate-customers] Failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
