import { randomUUID } from "node:crypto";
import { prisma } from "../config/database";
import { getShopId } from "./shopService";
import { cachedRead } from "../utils/readCache";

import type {
  CreateCustomerInput,
  UpdateCustomerInput,
} from "../validators/customerWriteValidator";

import { calculatePricing } from "../utils/pricing";
import { mapPrescription } from "../utils/prescription";

import { resolveCatalogSelection } from "./catalogSelection";
import {
  buildMergedCustomerData,
  normalizeFirstName,
  normalizeFullName,
  normalizePhone,
} from "../utils/customerIdentity";

export async function searchCustomers(phone?: string, name?: string, page = 1, limit = 50) {
  const shopId = await getShopId();
  const rawPhone = phone?.trim();
  const digitsOnly = rawPhone ? rawPhone.replace(/\D/g, "") : "";
  const phoneLookup = digitsOnly.length >= 10 ? digitsOnly.slice(-10) : digitsOnly || rawPhone;

  const where = {
    shopId,
    isActive: true,
    deletedAt: null,

    ...(rawPhone
      ? phoneLookup && phoneLookup !== rawPhone
        ? {
            OR: [{ mobNumber: { contains: rawPhone } }, { mobNumber: { contains: phoneLookup } }],
          }
        : {
            mobNumber: {
              contains: rawPhone,
            },
          }
      : {}),

    ...(name
      ? {
          name: {
            contains: name,
            mode: "insensitive" as const,
          },
        }
      : {}),
  };

  const skip = (page - 1) * limit;

  const runQuery = async () => {
    const [customers, totalCount] = await Promise.all([
      prisma.customer.findMany({
        where,
        select: {
          id: true,
          name: true,
          mobNumber: true,
          gender: true,
          createdAt: true,
          _count: {
            select: {
              records: {
                where: { deletionGroupId: null, deletedAt: null },
              },
            },
          },
          records: {
            where: { deletionGroupId: null, deletedAt: null },
            select: { purchaseDate: true },
            orderBy: [{ purchaseDate: "desc" }, { createdAt: "desc" }],
            take: 1,
          },
          reminderSequences: {
            where: { status: { in: ["SCHEDULED", "IN_PROGRESS", "PAUSED"] } },
            select: { status: true, currentStep: true, eligibilityDate: true },
            orderBy: { eligibilityDate: "asc" },
            take: 1,
          },
        },
        orderBy: {
          createdAt: "desc",
        },
        skip,
        take: limit,
      }),
      prisma.customer.count({ where }),
    ]);

    return { customers, totalCount, page, limit };
  };

  if (!rawPhone && !name && page === 1) {
    return cachedRead(`customers:${shopId}:p1:${limit}`, 15_000, runQuery);
  }
  return runQuery();
}

export async function getCustomerById(id: string) {
  const shopId = await getShopId();

  return prisma.customer.findFirst({
    where: {
      id,
      shopId,
      isActive: true,
      deletedAt: null,
    },

    include: {
      prescriptions: {
        where: { deletionGroupId: null, deletedAt: null },
        orderBy: {
          createdAt: "desc",
        },
      },

      records: {
        where: { deletionGroupId: null, deletedAt: null },
        include: {
          order: {
            select: {
              id: true,
              orderNumber: true,
              status: true,
              expectedDeliveryDate: true,
              deliveredAt: true,
              cancelledAt: true,
            },
          },
        },
        orderBy: {
          createdAt: "desc",
        },
      },

      reminderSequences: {
        select: {
          id: true,
          status: true,
          currentStep: true,
          eligibilityDate: true,
        },
        orderBy: {
          eligibilityDate: "desc",
        },
        take: 5,
      },
    },
  });
}

export async function checkCustomerIdentityMatch(phone?: string, name?: string) {
  const shopId = await getShopId();
  const normalizedPhone = normalizePhone(phone);
  const normalizedFirstName = normalizeFirstName(name);

  if (!normalizedPhone || normalizedPhone.length < 10) {
    return {
      normalizedPhone,
      normalizedFirstName,
      samePerson: null,
      familyMatches: [] as Array<{ id: string; name: string; mobNumber: string | null }>,
    };
  }

  const candidates = await prisma.customer.findMany({
    where: {
      shopId,
      isActive: true,
      deletedAt: null,
      OR: [{ mobNumber: normalizedPhone }, { mobNumber: { endsWith: normalizedPhone } }],
    },
    select: {
      id: true,
      name: true,
      mobNumber: true,
      createdAt: true,
    },
    orderBy: { createdAt: "asc" },
  });

  const exactPhoneCandidates = candidates.filter(
    (c) => normalizePhone(c.mobNumber) === normalizedPhone,
  );

  let samePerson: { id: string; name: string; mobNumber: string | null } | null = null;
  const familyMatches: Array<{ id: string; name: string; mobNumber: string | null }> = [];

  for (const c of exactPhoneCandidates) {
    if (!samePerson && normalizedFirstName && normalizeFirstName(c.name) === normalizedFirstName) {
      samePerson = { id: c.id, name: c.name, mobNumber: c.mobNumber };
    } else {
      familyMatches.push({ id: c.id, name: c.name, mobNumber: c.mobNumber });
    }
  }

  return { normalizedPhone, normalizedFirstName, samePerson, familyMatches };
}

export async function createCustomer(data: CreateCustomerInput) {
  const shopId = await getShopId();

  const purchaseId = randomUUID();
  const pricing = calculatePricing(data.record);

  const purchaseDate = data.purchaseDate ? new Date(`${data.purchaseDate}T00:00:00.000Z`) : null;
  const normalizedPhone = normalizePhone(data.mobNumber);
  const normalizedFirst = normalizeFirstName(data.name);

  // Customer, prescription, and purchase are saved
  // together or not at all.
  return prisma.$transaction(async (tx) => {
    // Validate catalog selections before creating
    // any customer information.
    const catalog = await resolveCatalogSelection(tx, shopId, data.record);

    let matchedCustomer: {
      id: string;
      shopId: string;
      name: string;
      mobNumber: string | null;
      gender: string | null;
      ageAtRecording: number | null;
      ageRecordedAt: Date | null;
      reference: string | null;
      notes: string | null;
    } | null = null;

    if (normalizedPhone && normalizedFirst) {
      const candidates = await tx.customer.findMany({
        where: {
          shopId,
          isActive: true,
          deletedAt: null,
          OR: [{ mobNumber: normalizedPhone }, { mobNumber: { endsWith: normalizedPhone } }],
        },
        orderBy: { createdAt: "asc" },
      });

      matchedCustomer =
        candidates.find(
          (c) =>
            normalizePhone(c.mobNumber) === normalizedPhone &&
            normalizeFirstName(c.name) === normalizedFirst,
        ) ?? null;
    }

    let customer;
    let merged = false;

    if (matchedCustomer) {
      merged = true;
      const mergeData = buildMergedCustomerData(matchedCustomer, {
        name: data.name,
        mobNumber: normalizedPhone,
        gender: data.gender ?? null,
        ageAtRecording: data.ageAtRecording ?? null,
        reference: data.reference ?? null,
        notes: data.notes ?? null,
      });

      customer =
        Object.keys(mergeData).length > 0
          ? await tx.customer.update({
              where: { id: matchedCustomer.id },
              data: mergeData,
            })
          : matchedCustomer;
    } else {
      customer = await tx.customer.create({
        data: {
          shopId,
          name: normalizeFullName(data.name) || data.name,
          mobNumber: normalizedPhone ?? data.mobNumber,
          gender: data.gender,
          // nik - Only the server sets the date of a newly recorded age.
          ageAtRecording: data.ageAtRecording ?? null,
          ageRecordedAt: data.ageAtRecording == null ? null : new Date(),
          reference: data.reference,
          notes: data.notes,
        },
      });
    }

    const prescription = data.prescription
      ? await tx.prescription.create({
          data: {
            customerId: customer.id,
            createdForPurchaseId: purchaseId,
            ...mapPrescription(data.prescription),
          },
        })
      : null;

    const record = await tx.customerRecord.create({
      data: {
        customerId: customer.id,
        id: purchaseId,
        prescriptionId: prescription?.id ?? null,

        // Validated catalog IDs and historical names.
        ...catalog,

        ...pricing,

        purchaseDate,
      },
    });

    // The transaction already returned the persisted rows; avoid reading them again.
    return {
      ...customer,
      prescriptions: prescription ? [prescription] : [],
      records: [record],
      merged,
    };
  });
}

// Historical purchase editing also has a separate
// endpoint. Keep this existing method compatible.
export async function updateCustomer(id: string, data: UpdateCustomerInput) {
  const shopId = await getShopId();

  return prisma.$transaction(async (tx) => {
    const existing = await tx.customer.findFirst({
      where: {
        id,
        shopId,
        isActive: true,
        deletedAt: null,
      },

      include: {
        prescriptions: {
          where: { deletionGroupId: null, deletedAt: null },
          orderBy: {
            createdAt: "desc",
          },
          take: 1,
        },

        records: {
          where: { deletionGroupId: null, deletedAt: null },
          orderBy: {
            createdAt: "desc",
          },
          take: 1,
        },
      },
    });

    if (!existing) {
      return null;
    }

    // Resolve catalog selections before changing data.
    const latestRecord = existing.records[0];

    const catalog = data.record
      ? await resolveCatalogSelection(
          tx,
          shopId,
          data.record,
          latestRecord
            ? {
                frameCatalogId: latestRecord.frameCatalogId,
                lensCatalogId: latestRecord.lensCatalogId,
                specsType: latestRecord.specsType,
                lensType: latestRecord.lensType,
              }
            : undefined,
        )
      : null;

    // nik - Preserve the observation date unless age changes; clearing age clears its date too.
    const ageUpdate =
      data.ageAtRecording === undefined || data.ageAtRecording === existing.ageAtRecording
        ? {}
        : {
            ageAtRecording: data.ageAtRecording,
            ageRecordedAt: data.ageAtRecording === null ? null : new Date(),
          };

    await tx.customer.update({
      where: {
        id,
      },

      data: {
        name: data.name,
        mobNumber: data.mobNumber,
        gender: data.gender,
        ...ageUpdate,
        reference: data.reference,
        notes: data.notes,
      },
    });

    // Preserve prescription update behavior.
    if (data.prescription) {
      const measurements = mapPrescription(data.prescription);

      const latestPrescription = existing.prescriptions[0];

      if (latestPrescription) {
        await tx.prescription.update({
          where: {
            id: latestPrescription.id,
          },

          data: measurements,
        });
      } else {
        const newPrescription = await tx.prescription.create({
          data: {
            customerId: id,
            ...measurements,
          },
        });

        if (latestRecord && !latestRecord.prescriptionId) {
          await tx.customerRecord.update({
            where: {
              id: latestRecord.id,
            },

            data: {
              prescriptionId: newPrescription.id,
            },
          });
        }
      }
    }

    // Update only the latest purchase when requested.
    if (data.record && catalog) {
      const pricing = calculatePricing(data.record);

      if (latestRecord) {
        await tx.customerRecord.update({
          where: {
            id: latestRecord.id,
          },

          data: {
            ...catalog,
            ...pricing,
          },
        });
      } else {
        const latestPrescription = await tx.prescription.findFirst({
          where: {
            customerId: id,
            deletionGroupId: null,
            deletedAt: null,
          },

          orderBy: {
            createdAt: "desc",
          },
        });

        await tx.customerRecord.create({
          data: {
            customerId: id,
            prescriptionId: latestPrescription?.id ?? null,

            ...catalog,
            ...pricing,

            purchaseDate: null,
          },
        });
      }
    }

    return tx.customer.findUniqueOrThrow({
      where: {
        id,
      },

      include: {
        prescriptions: {
          where: { deletionGroupId: null, deletedAt: null },
          orderBy: {
            createdAt: "desc",
          },
        },

        records: {
          where: { deletionGroupId: null, deletedAt: null },
          orderBy: {
            createdAt: "desc",
          },
        },
      },
    });
  });
}
