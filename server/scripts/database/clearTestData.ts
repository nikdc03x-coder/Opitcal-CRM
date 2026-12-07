import "dotenv/config";
import { prisma } from "../../src/config/database";

async function getCounts() {
  return {
    shops: await prisma.shop.count(),
    admins: await prisma.admin.count(),
    reminderSettings: await prisma.shopReminderSetting.count(),
    reminderTemplates: await prisma.reminderTemplate.count(),
    frames: await prisma.frameCatalog.count(),
    lenses: await prisma.lensCatalog.count(),
    customers: await prisma.customer.count(),
    prescriptions: await prisma.prescription.count(),
    records: await prisma.customerRecord.count(),
    orders: await prisma.order.count(),
    orderHistory: await prisma.orderStatusHistory.count(),
    reminderSequences: await prisma.reminderSequence.count(),
    reminderAttempts: await prisma.reminderAttempt.count(),
    consents: await prisma.customerCommunicationConsent.count(),
  };
}

async function main() {
  const confirmed = process.argv.includes("--confirm");
  const includeCatalog = process.argv.includes("--include-catalog");

  const before = await getCounts();
  console.log("Before cleanup:", JSON.stringify(before, null, 2));

  if (!confirmed) {
    console.log(
      "\nDry run only. Pass --confirm to permanently delete transactional data (add --include-catalog to also clear frames and lenses).",
    );
    return;
  }

  await prisma.$transaction(async (tx) => {
    await tx.reminderAttempt.deleteMany();
    await tx.reminderSequence.deleteMany();

    // Clear legacy eye-checkup reminder tables if present in the database
    const legacyTables = [
      "ReminderMessage",
      "ReminderConsentEvent",
      "CustomerReminderState",
      "EyeCheckupReminderCycle",
    ];
    const existingTables = await tx.$queryRaw<{ table_name: string }[]>`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public'
    `;
    const tableSet = new Set(existingTables.map((t) => t.table_name));
    for (const table of legacyTables) {
      if (tableSet.has(table)) {
        await tx.$executeRawUnsafe(`DELETE FROM "${table}"`);
      }
    }

    await tx.orderStatusHistory.deleteMany();
    await tx.order.deleteMany();
    await tx.customerRecord.deleteMany();
    await tx.prescription.deleteMany();
    await tx.customerCommunicationConsent.deleteMany();
    await tx.customer.deleteMany();

    if (includeCatalog) {
      await tx.frameCatalog.deleteMany();
      await tx.lensCatalog.deleteMany();
    }
  });

  const after = await getCounts();
  console.log("After cleanup:", JSON.stringify(after, null, 2));
}

main()
  .catch((error) => {
    console.error("Failed to clear test data:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
