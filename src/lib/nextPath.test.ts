import { test } from "node:test";
import assert from "node:assert/strict";
import { safeNextPath } from "./nextPath";

test("safeNextPath keeps same-site paths", () => {
  assert.equal(safeNextPath("/join/ABCD2345"), "/join/ABCD2345");
  assert.equal(safeNextPath("/recipes?tab=fav#top"), "/recipes?tab=fav#top");
});

test("safeNextPath rejects other sites", () => {
  for (const next of ["//evil.com", "/\\evil.com", "/\t/evil.com", "/\\/evil.com", "https://evil.com", "evil.com", ""]) {
    assert.equal(safeNextPath(next), "/recipes", next);
  }
  assert.equal(safeNextPath(null, "/planner"), "/planner");
});
