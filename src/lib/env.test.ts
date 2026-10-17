import { test } from "node:test";
import assert from "node:assert/strict";
import { checkEnvironment } from "./env";

const quiet = (fn: () => void) => {
  const warn = console.warn;
  console.warn = () => {};
  try {
    fn();
  } finally {
    console.warn = warn;
  }
};

test("a production server without its database or auth secret refuses to start", () => {
  assert.throws(() => quiet(() => checkEnvironment({ NODE_ENV: "production", DATABASE_URL: "postgres://x" })), /AUTH_SECRET/);
});

test("development carries on without them", () => {
  assert.doesNotThrow(() => quiet(() => checkEnvironment({ NODE_ENV: "development" })));
});

test("optional settings only warn", () => {
  const warnings: string[] = [];
  const warn = console.warn;
  console.warn = (message: string) => warnings.push(message);
  try {
    checkEnvironment({ NODE_ENV: "production", DATABASE_URL: "postgres://x", AUTH_SECRET: "s", GEMINI_API_KEY: "k" });
  } finally {
    console.warn = warn;
  }
  assert.ok(warnings.some((w) => w.includes("RESEND_API_KEY")));
  assert.ok(!warnings.some((w) => w.includes("GROQ_API_KEY")), "one of the two AI keys is enough");
});
