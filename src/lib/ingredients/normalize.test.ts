import { test } from "node:test";
import assert from "node:assert/strict";
import { ingredientLabel, lowerFirst, normalizeUnit, splitIngredient } from "./normalize";

test("normalizeUnit gives each unit its usual spelling", () => {
  assert.equal(normalizeUnit("грама"), "гр");
  assert.equal(normalizeUnit(" ЧЛ "), "ч.л.");
  assert.equal(normalizeUnit("супена  лъжица"), "с.л.");
  assert.equal(normalizeUnit("tablespoons"), "tbsp");
  assert.equal(normalizeUnit("кофа"), "кофа");
});

test("lowerFirst lowercases a capitalised first word only", () => {
  assert.equal(lowerFirst("Лук"), "лук");
  assert.equal(lowerFirst("Пилешко филе"), "пилешко филе");
  assert.equal(lowerFirst("КФМ сирене"), "КФМ сирене");
  assert.equal(lowerFirst("McCain картофки"), "McCain картофки");
});

test("splitIngredient moves a unit written in the name into the unit", () => {
  assert.deepEqual(splitIngredient({ name: "ч.л. чесън, пресован", quantity: 1, unit: "" }), {
    name: "чесън",
    quantity: 1,
    unit: "ч.л.",
    note: "пресован",
  });
  assert.equal(splitIngredient({ name: "супена лъжица захар", quantity: 2, unit: "" }).unit, "с.л.");
});

test("splitIngredient leaves the name alone when the unit field is filled", () => {
  assert.equal(splitIngredient({ name: "глава лук", quantity: 1, unit: "бр" }).name, "глава лук");
});

test("splitIngredient turns brackets, commas and 'or' into notes", () => {
  assert.deepEqual(splitIngredient({ name: "Ориз (бял, дългозърнест)", quantity: 200, unit: "гр" }), {
    name: "ориз",
    quantity: 200,
    unit: "гр",
    note: "бял, дългозърнест",
  });
  assert.equal(splitIngredient({ name: "пилешки бульон или вода", quantity: 1, unit: "л" }).note, "или вода");
});

test("splitIngredient moves 'to taste' endings into the note", () => {
  const salt = splitIngredient({ name: "сол на вкус", quantity: 0, unit: "" });
  assert.equal(salt.name, "сол");
  assert.equal(salt.note, "на вкус");
});

test("splitIngredient keeps an existing note after the new ones", () => {
  assert.equal(splitIngredient({ name: "лук, нарязан", quantity: 1, unit: "бр", note: "червен" }).note, "нарязан, червен");
});

test("splitIngredient never leaves the name empty", () => {
  assert.equal(splitIngredient({ name: "(по желание)", quantity: 0, unit: "" }).name, "(по желание)");
});

test("ingredientLabel adds the note in brackets", () => {
  assert.equal(ingredientLabel("лук", "нарязан"), "лук (нарязан)");
  assert.equal(ingredientLabel("лук", null), "лук");
});
