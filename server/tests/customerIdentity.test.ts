import test from "node:test";
import assert from "node:assert/strict";
import {
  buildMergedCustomerData,
  normalizeFirstName,
  normalizePhone,
} from "../src/utils/customerIdentity";

test("normalizeFirstName trims, collapses spaces, lowercases, and extracts first token", () => {
  assert.equal(normalizeFirstName("  Rahul   Sharma "), "rahul");
  assert.equal(normalizeFirstName("PRIYA"), "priya");
  assert.equal(normalizeFirstName("   "), "");
  assert.equal(normalizeFirstName(null), "");
});

test("normalizePhone strips formatting and +91 / 0 prefixes to core 10 digits", () => {
  assert.equal(normalizePhone("+91 76983 82174"), "7698382174");
  assert.equal(normalizePhone("07698382174"), "7698382174");
  assert.equal(normalizePhone("(91)-76983-82174"), "7698382174");
  assert.equal(normalizePhone("7698382174"), "7698382174");
  assert.equal(normalizePhone(""), null);
});

test("same first name + phone merges missing personal info without overwriting existing fields", () => {
  const existing = {
    name: "Rahul",
    mobNumber: "7698382174",
    gender: "Male",
    ageAtRecording: 32,
    reference: null,
    notes: "Prefers lightweight frames",
  };

  const update = buildMergedCustomerData(existing, {
    name: "Rahul Sharma",
    mobNumber: "+91 76983 82174",
    gender: null,
    ageAtRecording: null,
    reference: "Walk-in",
    notes: "Needs blue-cut lens",
  });

  assert.equal(update.name, "Rahul Sharma");
  assert.equal(update.gender, undefined);
  assert.equal(update.ageAtRecording, undefined);
  assert.equal(update.reference, "Walk-in");
  assert.equal(update.notes, "Prefers lightweight frames\nNeeds blue-cut lens");
});

test("buildMergedCustomerData preserves fuller existing name and avoids duplicate note lines", () => {
  const existing = {
    name: "Rahul Sharma",
    mobNumber: "7698382174",
    gender: "Male",
    ageAtRecording: 32,
    reference: "Dr. Mehta",
    notes: "Prefers rimless frames",
  };

  const update = buildMergedCustomerData(existing, {
    name: "Rahul",
    mobNumber: "7698382174",
    gender: "Other",
    ageAtRecording: 40,
    reference: "Walk-in",
    notes: "Prefers rimless frames",
  });

  assert.deepEqual(update, {});
});

test("identity match distinguishes same-person vs different-first-name family member", () => {
  const existingPhone = normalizePhone("+91 76983 82174");
  const existingFirst = normalizeFirstName("Rahul Sharma");

  // Same person repeat visit
  assert.equal(
    normalizePhone("7698382174") === existingPhone &&
      normalizeFirstName("rahul") === existingFirst,
    true,
  );

  // Family member sharing the same phone number
  assert.equal(
    normalizePhone("7698382174") === existingPhone &&
      normalizeFirstName("Sunita Sharma") === existingFirst,
    false,
  );
});
