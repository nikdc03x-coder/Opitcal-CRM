// Shared Customer Identity Unification Helpers
// Same normalized first name + same normalized 10-digit mobile number => single person.
// Same mobile number + different first name => separate family member profile.

export function normalizeFullName(fullName?: string | null): string {
  return (fullName ?? "").trim().replace(/\s+/g, " ");
}

export function normalizeFirstName(fullName?: string | null): string {
  const cleaned = normalizeFullName(fullName).toLowerCase();
  if (!cleaned) return "";
  return cleaned.split(" ")[0] ?? "";
}

export function normalizePhone(rawPhone?: string | null): string | null {
  if (!rawPhone) return null;
  let digits = rawPhone.replace(/\D/g, "");
  if (!digits) return null;
  if (digits.length === 12 && digits.startsWith("91")) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith("0")) {
    digits = digits.slice(1);
  }
  return digits.length === 10 ? digits : digits;
}

export type MergeableCustomerFields = {
  name: string;
  mobNumber: string | null;
  gender: string | null;
  ageAtRecording: number | null;
  ageRecordedAt?: Date | null;
  reference: string | null;
  notes: string | null;
};

export type IncomingPersonalFields = {
  name?: string | null;
  mobNumber?: string | null;
  gender?: string | null;
  ageAtRecording?: number | null;
  reference?: string | null;
  notes?: string | null;
};

/**
 * Merges incoming personal fields onto an existing customer profile without
 * overwriting existing non-empty data with blank values.
 */
export function buildMergedCustomerData(
  existing: MergeableCustomerFields,
  incoming: IncomingPersonalFields,
  now = new Date(),
): Partial<MergeableCustomerFields> {
  const update: Partial<MergeableCustomerFields> = {};

  const existingCleanName = normalizeFullName(existing.name);
  const incomingCleanName = normalizeFullName(incoming.name);
  if (incomingCleanName) {
    const existingWords = existingCleanName ? existingCleanName.split(" ").length : 0;
    const incomingWords = incomingCleanName.split(" ").length;
    if (
      incomingWords > existingWords ||
      (incomingWords === existingWords && incomingCleanName.length > existingCleanName.length)
    ) {
      update.name = incomingCleanName;
    }
  }

  const normalizedIncomingPhone = normalizePhone(incoming.mobNumber);
  if (!existing.mobNumber && normalizedIncomingPhone) {
    update.mobNumber = normalizedIncomingPhone;
  }

  const incomingGender = incoming.gender?.trim() || null;
  if (!existing.gender && incomingGender) {
    update.gender = incomingGender;
  }

  if (existing.ageAtRecording == null && incoming.ageAtRecording != null) {
    update.ageAtRecording = incoming.ageAtRecording;
    update.ageRecordedAt = now;
  }

  const incomingRef = incoming.reference?.trim() || null;
  if (!existing.reference?.trim() && incomingRef) {
    update.reference = incomingRef;
  }

  const incomingNotes = incoming.notes?.trim() || null;
  if (incomingNotes) {
    const existingNotes = existing.notes?.trim() || "";
    if (!existingNotes) {
      update.notes = incomingNotes;
    } else if (!existingNotes.toLowerCase().includes(incomingNotes.toLowerCase())) {
      update.notes = `${existingNotes}\n${incomingNotes}`;
    }
  }

  return update;
}
