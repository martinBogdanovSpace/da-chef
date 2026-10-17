import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeEmail } from "./authInput";

test("normalizeEmail trims and lowercases", () => {
  assert.equal(normalizeEmail("  Ivan@Example.COM "), "ivan@example.com");
});

test("normalizeEmail rejects things that aren't emails", () => {
  assert.equal(normalizeEmail("ivan"), null);
  assert.equal(normalizeEmail("ivan@example"), null);
  assert.equal(normalizeEmail("iv an@example.com"), null);
  assert.equal(normalizeEmail(42), null);
  assert.equal(normalizeEmail(`${"a".repeat(250)}@x.com`), null);
});
