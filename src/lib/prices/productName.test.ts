import { test } from "node:test";
import assert from "node:assert/strict";
import { parsePackSize, searchName } from "./productName";

test("searchName makes Latin look-alikes in Cyrillic words Cyrillic", () => {
  assert.equal(searchName("Kайма  Свинска"), "кайма свинска");
  assert.equal(searchName("Barilla Спагети"), "barilla спагети");
});

test("parsePackSize reads simple weights and volumes", () => {
  assert.deepEqual(parsePackSize("Брашно 1 кг"), { amount: 1000, unit: "g", approx: false });
  assert.deepEqual(parsePackSize("Кисело мляко 400г"), { amount: 400, unit: "g", approx: false });
  assert.deepEqual(parsePackSize("Олио 1,5 л"), { amount: 1500, unit: "ml", approx: false });
  assert.deepEqual(parsePackSize("Яйца 10 бр"), { amount: 10, unit: "pcs", approx: false });
});

test("parsePackSize multiplies multipacks", () => {
  assert.deepEqual(parsePackSize("Сирене 2x350g"), { amount: 700, unit: "g", approx: false });
  assert.deepEqual(parsePackSize("Вода 6х1,5л"), { amount: 9000, unit: "ml", approx: false });
});

test("parsePackSize prefers the drained weight of tins", () => {
  assert.deepEqual(parsePackSize("Бял боб 800г (ОНТ 400g)"), { amount: 400, unit: "g", approx: false });
});

test("parsePackSize takes the last size in the name", () => {
  assert.deepEqual(parsePackSize("Ракия 21г. 0,7л"), { amount: 700, unit: "ml", approx: false });
  assert.deepEqual(parsePackSize("Боб 425мл/410 г"), { amount: 410, unit: "g", approx: false });
});

test("parsePackSize treats rough and per-kilo weights as sold by the kilo", () => {
  assert.deepEqual(parsePackSize("Пиле, ок. 1,4 кг"), { amount: 1, unit: "kg", approx: false });
  assert.deepEqual(parsePackSize("Домати на кг"), { amount: 1, unit: "kg", approx: false });
  assert.deepEqual(parsePackSize("Свинска плешка без кост, кг"), { amount: 1, unit: "kg", approx: false });
});

test("parsePackSize returns null when the name has no size", () => {
  assert.equal(parsePackSize("Магданоз връзка"), null);
});
