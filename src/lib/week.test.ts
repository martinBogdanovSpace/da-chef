import { test } from "node:test";
import assert from "node:assert/strict";
import { addDays, getWeekStart, parseWeekStartParam, weekStartParam } from "./week";

test("getWeekStart returns midnight UTC on that week's Monday", () => {
  // 2026-10-17 is a Saturday.
  assert.equal(getWeekStart(new Date("2026-10-17T15:30:00Z")).toISOString(), "2026-10-12T00:00:00.000Z");
  assert.equal(getWeekStart(new Date("2026-10-12T00:00:00Z")).toISOString(), "2026-10-12T00:00:00.000Z");
});

test("getWeekStart treats Sunday as the end of the week", () => {
  assert.equal(getWeekStart(new Date("2026-10-18T23:59:00Z")).toISOString(), "2026-10-12T00:00:00.000Z");
});

test("getWeekStart works across months and years", () => {
  assert.equal(getWeekStart(new Date("2027-01-01T10:00:00Z")).toISOString(), "2026-12-28T00:00:00.000Z");
});

test("addDays doesn't change the date it's given", () => {
  const start = new Date("2026-10-12T00:00:00Z");
  assert.equal(addDays(start, 6).toISOString(), "2026-10-18T00:00:00.000Z");
  assert.equal(start.toISOString(), "2026-10-12T00:00:00.000Z");
});

test("week params round-trip and snap to Monday", () => {
  assert.equal(weekStartParam(new Date("2026-10-12T00:00:00Z")), "2026-10-12");
  assert.equal(parseWeekStartParam("2026-10-15").toISOString(), "2026-10-12T00:00:00.000Z");
});

test("parseWeekStartParam falls back to this week for bad input", () => {
  assert.equal(parseWeekStartParam("not-a-date").toISOString(), getWeekStart(new Date()).toISOString());
  assert.equal(parseWeekStartParam(undefined).toISOString(), getWeekStart(new Date()).toISOString());
});
