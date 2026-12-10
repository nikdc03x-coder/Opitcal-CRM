import { prisma } from "../config/database";
import { Prisma } from "../generated/prisma/client";
import { getShopId } from "./shopService";
import { HttpError } from "../utils/errors";
import { invalidateReadCache } from "../utils/readCache";

type Plan = Record<string, string[]>;
type Reference = {
  childSchema: string;
  childTable: string;
  childColumn: string;
  parentTable: string;
  parentColumn: string;
  columns: number;
};
const PLAN_KEY_COLUMN: Record<string, string> = {
  CustomerReminderState: "customerId",
};
const LEGACY_REMINDER_TABLES = [
  "CustomerReminderState",
  "EyeCheckupReminderCycle",
  "ReminderConsentEvent",
  "ReminderMessage",
  "ReminderMessageEvent",
  "ReminderAction",
] as const;
const LEGACY_REMINDER_SET = new Set<string>(LEGACY_REMINDER_TABLES);

const retained = (kind = "financial, inventory, audit or unsupported") =>
  new HttpError(
    `This record has retained ${kind} references. Permanent deletion is blocked to preserve that history; the record remains in Trash and can be restored.`,
    409,
  );
// Identifiers come only from PostgreSQL catalogs and this module, never request input.
const identifier = (value: string) => Prisma.raw(`"${value.replace(/"/g, '""')}"`);

async function checkReferences(tx: Prisma.TransactionClient, plan: Plan) {
  const tables = Object.keys(plan).filter((table) => plan[table].length);
  const references = await tx.$queryRaw<Reference[]>(Prisma.sql`
    SELECT ns.nspname AS "childSchema", child.relname AS "childTable", ca.attname AS "childColumn",
      parent.relname AS "parentTable", pa.attname AS "parentColumn", cardinality(con.conkey) AS columns
    FROM pg_constraint con JOIN pg_class child ON child.oid=con.conrelid
    JOIN pg_namespace ns ON ns.oid=child.relnamespace
    JOIN pg_class parent ON parent.oid=con.confrelid
    JOIN pg_namespace pns ON pns.oid=parent.relnamespace
    JOIN pg_attribute ca ON ca.attrelid=child.oid AND ca.attnum=con.conkey[1]
    JOIN pg_attribute pa ON pa.attrelid=parent.oid AND pa.attnum=con.confkey[1]
    WHERE con.contype='f' AND pns.nspname='public' AND parent.relname IN (${Prisma.join(tables)})
  `);
  for (const ref of references) {
    if (!plan[ref.parentTable]?.length) continue;
    const expectedParentCol = PLAN_KEY_COLUMN[ref.parentTable] ?? "id";
    const isOwnedLegacyComposite =
      ref.childSchema === "public" &&
      LEGACY_REMINDER_SET.has(ref.childTable) &&
      ref.parentColumn === expectedParentCol;
    if ((ref.columns !== 1 || ref.parentColumn !== "id") && !isOwnedLegacyComposite) {
      throw retained();
    }
    const owned = ref.childSchema === "public" ? plan[ref.childTable] : undefined;
    const keyColumn = PLAN_KEY_COLUMN[ref.childTable] ?? "id";
    const [result] = await tx.$queryRaw<{ found: boolean }[]>(Prisma.sql`
      SELECT EXISTS(SELECT 1 FROM ${identifier(ref.childSchema)}.${identifier(ref.childTable)}
        WHERE ${identifier(ref.childColumn)} IN (${Prisma.join(plan[ref.parentTable])})
        ${owned?.length ? Prisma.sql`AND ${identifier(keyColumn)} NOT IN (${Prisma.join(owned)})` : Prisma.empty}) AS found
    `);
    if (result?.found)
      throw retained(
        ref.childTable === "LedgerEntry"
          ? "financial ledger"
          : ref.childTable === "StockMovement" || ref.childTable === "PurchaseItem"
            ? "inventory"
            : "financial, inventory, audit or unsupported",
      );
  }
  // Existing audit snapshots and inventory references are intentionally not erased.
  // These installations may keep references without a foreign-key constraint.
  const optional = await tx.$queryRaw<{ table: string; column: string }[]>`
    SELECT table_name AS "table", column_name AS "column" FROM information_schema.columns
    WHERE table_schema='public' AND table_name IN ('RecordAudit','StockMovement','ImportRow','MutationReceipt')
      AND column_name IN ('customerId','recordId','purchaseRecordId','entityId','response')
  `;
  const allIds = Object.values(plan).flat();
  for (const ref of optional) {
    const [result] = await tx.$queryRaw<{ found: boolean }[]>(Prisma.sql`
      SELECT EXISTS(SELECT 1 FROM public.${identifier(ref.table)}
        WHERE ${
          ref.column === "response"
            ? Prisma.sql`EXISTS(SELECT 1 FROM unnest(ARRAY[${Prisma.join(allIds)}]::text[]) AS target(id) WHERE strpos(${identifier(ref.column)}::text, target.id) > 0)`
            : Prisma.sql`${identifier(ref.column)}::text IN (${Prisma.join(allIds)})`
        }) AS found
    `);
    if (result?.found)
      throw retained(
        ref.table === "RecordAudit"
          ? "audit history"
          : ref.table === "MutationReceipt"
            ? "saved operation receipt"
            : "inventory or import history",
      );
  }
}

async function queryOptionalIds(
  tx: Prisma.TransactionClient,
  presentTables: Set<string>,
  table: string,
  column: string,
  ids: string[],
  selectColumn = "id",
): Promise<string[]> {
  if (!presentTables.has(table) || !ids.length) return [];
  const rows = await tx.$queryRaw<Array<{ value: string }>>(Prisma.sql`
    SELECT ${identifier(selectColumn)}::text AS value
    FROM public.${identifier(table)}
    WHERE ${identifier(column)} IN (${Prisma.join(ids)})
  `);
  return rows.map((row) => row.value);
}

// This service is called only after requireAdmin and backend PIN verification.
export async function permanentlyDeleteData(customerId: string, purchaseId?: string) {
  const shopId = await getShopId();
  const result = await prisma.$transaction(
    async (tx) => {
      const customer = await tx.customer.findFirst({ where: { id: customerId, shopId } });
      if (!customer) throw new HttpError("Customer not found.", 404);
      if (!purchaseId && !customer.deletedAt)
        throw new HttpError("Only customers already in Trash can be permanently deleted.", 409);
      const records = await tx.customerRecord.findMany({
        where: { customerId, ...(purchaseId ? { id: purchaseId } : {}) },
        select: { id: true, deletedAt: true, prescriptionId: true },
      });
      if (purchaseId && !records.length)
        throw new HttpError("Purchase not found for this customer.", 404);
      if (records.some((row) => !row.deletedAt))
        throw new HttpError("Only purchases already in Trash can be permanently deleted.", 409);
      const purchases = records.map((row) => row.id);
      const prescriptions = await tx.prescription.findMany({
        where: {
          customerId,
          ...(purchaseId
            ? {
                id: records[0].prescriptionId ?? "",
                createdForPurchaseId: purchaseId,
                deletedAt: { not: null },
                records: { none: { id: { not: purchaseId } } },
              }
            : {}),
        },
        select: { id: true, deletedAt: true },
      });
      if (prescriptions.some((row) => !row.deletedAt))
        throw new HttpError("An active prescription prevents permanent customer deletion.", 409);
      const prescriptionIds = prescriptions.map((row) => row.id);

      const orders = await tx.order.findMany({
        where: { ...(purchaseId ? { purchaseRecordId: purchaseId } : { customerId }), shopId },
        select: { id: true },
      });
      const history = orders.length
        ? await tx.orderStatusHistory.findMany({
            where: { orderId: { in: orders.map((row) => row.id) } },
            select: { id: true },
          })
        : [];

      const reminderSequences = await tx.reminderSequence.findMany({
        where: { ...(purchaseId ? { purchaseRecordId: purchaseId } : { customerId }), shopId },
        select: { id: true },
      });
      const sequenceIds = reminderSequences.map((row) => row.id);
      const reminderAttempts = sequenceIds.length
        ? await tx.reminderAttempt.findMany({
            where: { sequenceId: { in: sequenceIds } },
            select: { id: true },
          })
        : [];
      const communicationConsents = !purchaseId
        ? await tx.customerCommunicationConsent.findMany({
            where: { customerId },
            select: { id: true },
          })
        : [];

      const legacyRows = await tx.$queryRaw<Array<{ tableName?: string }>>(Prisma.sql`
        SELECT table_name AS "tableName"
        FROM information_schema.tables
        WHERE table_schema = 'public'
          AND table_name IN (${Prisma.join([...LEGACY_REMINDER_TABLES])})
      `);
      const legacyPresent = new Set(
        legacyRows.map((row) => row.tableName).filter((name): name is string => Boolean(name)),
      );

      const legacyCycleSet = new Set<string>(
        await queryOptionalIds(
          tx,
          legacyPresent,
          "EyeCheckupReminderCycle",
          "prescriptionId",
          prescriptionIds,
        ),
      );
      if (!purchaseId) {
        for (const id of await queryOptionalIds(
          tx,
          legacyPresent,
          "EyeCheckupReminderCycle",
          "customerId",
          [customerId],
        )) {
          legacyCycleSet.add(id);
        }
      }
      const legacyCycles = Array.from(legacyCycleSet);
      const legacyMessageSet = new Set<string>(
        await queryOptionalIds(tx, legacyPresent, "ReminderMessage", "cycleId", legacyCycles),
      );
      if (!purchaseId) {
        for (const id of await queryOptionalIds(
          tx,
          legacyPresent,
          "ReminderMessage",
          "customerId",
          [customerId],
        )) {
          legacyMessageSet.add(id);
        }
      }
      const legacyMessages = Array.from(legacyMessageSet);
      const legacyMessageEvents = await queryOptionalIds(
        tx,
        legacyPresent,
        "ReminderMessageEvent",
        "messageId",
        legacyMessages,
      );
      const legacyConsents = !purchaseId
        ? await queryOptionalIds(tx, legacyPresent, "ReminderConsentEvent", "customerId", [
            customerId,
          ])
        : [];
      const legacyActions = !purchaseId
        ? await queryOptionalIds(tx, legacyPresent, "ReminderAction", "customerId", [customerId])
        : [];
      const legacyStates = !purchaseId
        ? await queryOptionalIds(
            tx,
            legacyPresent,
            "CustomerReminderState",
            "customerId",
            [customerId],
            "customerId",
          )
        : [];

      const noteTable = !purchaseId
        ? await tx.$queryRaw<
            { present: boolean }[]
          >`SELECT to_regclass('public."CustomerNoteVersion"') IS NOT NULL AS present`
        : [];
      const notes = noteTable[0]?.present
        ? await tx.$queryRaw<
            { id: string }[]
          >`SELECT id FROM "CustomerNoteVersion" WHERE "customerId" = ${customerId}`
        : [];

      const plan: Plan = {
        Customer: purchaseId ? [] : [customerId],
        CustomerRecord: purchases,
        Prescription: prescriptionIds,
        Order: orders.map((row) => row.id),
        OrderStatusHistory: history.map((row) => row.id),
        ReminderSequence: sequenceIds,
        ReminderAttempt: reminderAttempts.map((row) => row.id),
        CustomerCommunicationConsent: communicationConsents.map((row) => row.id),
        CustomerReminderState: legacyStates,
        EyeCheckupReminderCycle: legacyCycles,
        ReminderConsentEvent: legacyConsents,
        ReminderMessage: legacyMessages,
        ReminderMessageEvent: legacyMessageEvents,
        ReminderAction: legacyActions,
        CustomerNoteVersion: notes.map((row) => row.id),
      };
      await checkReferences(tx, plan);

      // Delete child reminder & consent rows first in dependency order.
      if (plan.ReminderAttempt.length)
        await tx.reminderAttempt.deleteMany({ where: { id: { in: plan.ReminderAttempt } } });
      if (plan.ReminderSequence.length)
        await tx.reminderSequence.deleteMany({ where: { id: { in: plan.ReminderSequence } } });
      if (plan.CustomerCommunicationConsent.length)
        await tx.customerCommunicationConsent.deleteMany({
          where: { id: { in: plan.CustomerCommunicationConsent } },
        });

      if (legacyMessageEvents.length)
        await tx.$executeRaw`DELETE FROM public."ReminderMessageEvent" WHERE id IN (${Prisma.join(legacyMessageEvents)})`;
      if (legacyMessages.length)
        await tx.$executeRaw`DELETE FROM public."ReminderMessage" WHERE id IN (${Prisma.join(legacyMessages)})`;
      if (legacyConsents.length)
        await tx.$executeRaw`DELETE FROM public."ReminderConsentEvent" WHERE id IN (${Prisma.join(legacyConsents)})`;
      if (legacyActions.length)
        await tx.$executeRaw`DELETE FROM public."ReminderAction" WHERE id IN (${Prisma.join(legacyActions)})`;
      if (legacyCycles.length)
        await tx.$executeRaw`DELETE FROM public."EyeCheckupReminderCycle" WHERE id IN (${Prisma.join(legacyCycles)})`;
      if (legacyStates.length)
        await tx.$executeRaw`DELETE FROM public."CustomerReminderState" WHERE "customerId" = ${customerId}`;

      if (history.length)
        await tx.orderStatusHistory.deleteMany({ where: { id: { in: plan.OrderStatusHistory } } });
      if (orders.length) await tx.order.deleteMany({ where: { id: { in: plan.Order } } });
      if (purchases.length)
        await tx.customerRecord.deleteMany({
          where: { id: { in: purchases }, customerId, deletedAt: { not: null } },
        });
      if (prescriptions.length)
        await tx.prescription.deleteMany({
          where: { id: { in: plan.Prescription }, customerId, deletedAt: { not: null } },
        });
      if (notes.length)
        await tx.$executeRaw`DELETE FROM "CustomerNoteVersion" WHERE "customerId" = ${customerId}`;
      if (!purchaseId) await tx.customer.delete({ where: { id: customerId } });
      return { customerId, purchaseId: purchaseId ?? null, prescriptionIds: plan.Prescription };
    },
    { isolationLevel: "Serializable", maxWait: 10000, timeout: 30000 },
  );

  invalidateReadCache();
  return result;
}
