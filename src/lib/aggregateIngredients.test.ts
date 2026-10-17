import { test } from "node:test";
import assert from "node:assert/strict";
import { aggregateIngredients } from "./aggregateIngredients";

test("adds up the same ingredient, ignoring case and spacing", () => {
  assert.deepEqual(
    aggregateIngredients([
      { name: "Лук", quantity: 2, unit: "бр" },
      { name: " лук ", quantity: 1, unit: "бр." },
    ]),
    [{ name: "Лук", quantity: 3, unit: "бр" }]
  );
});

test("converts grams and kilograms so they add up", () => {
  assert.deepEqual(
    aggregateIngredients([
      { name: "брашно", quantity: 500, unit: "гр" },
      { name: "брашно", quantity: 1, unit: "кг" },
    ]),
    [{ name: "брашно", quantity: 1.5, unit: "кг" }]
  );
});

test("keeps small amounts in the small unit", () => {
  assert.deepEqual(
    aggregateIngredients([
      { name: "мляко", quantity: 250, unit: "мл" },
      { name: "мляко", quantity: 0.5, unit: "л" },
    ]),
    [{ name: "мляко", quantity: 750, unit: "мл" }]
  );
});

test("writes converted units in the alphabet the recipe used", () => {
  assert.deepEqual(aggregateIngredients([{ name: "flour", quantity: 1200, unit: "g" }]), [
    { name: "flour", quantity: 1.2, unit: "kg" },
  ]);
});

test("keeps different kinds of units on separate lines", () => {
  const result = aggregateIngredients([
    { name: "олио", quantity: 2, unit: "с.л." },
    { name: "олио", quantity: 100, unit: "мл" },
  ]);
  assert.equal(result.length, 2);
});

test("keeps different spellings of the same unit together", () => {
  assert.deepEqual(
    aggregateIngredients([
      { name: "сол", quantity: 1, unit: "чл" },
      { name: "сол", quantity: 1, unit: "ч.л." },
    ]),
    [{ name: "сол", quantity: 2, unit: "ч.л." }]
  );
});

test("sorts by name", () => {
  const names = aggregateIngredients([
    { name: "чесън", quantity: 1, unit: "бр" },
    { name: "домати", quantity: 1, unit: "бр" },
  ]).map((i) => i.name);
  assert.deepEqual(names, ["домати", "чесън"]);
});
