import { test } from "node:test";
import assert from "node:assert/strict";
import { bestOffers, listTotals, priceOffer, toNeed, unitPrice, type PricedProduct } from "./pricing";

function product(overrides: Partial<PricedProduct>): PricedProduct {
  return {
    id: "p",
    chain: "lidl",
    name: "",
    price: 1,
    promoPrice: null,
    packAmount: null,
    packUnit: null,
    packApprox: false,
    ...overrides,
  };
}

const close = (actual: number | null, expected: number) =>
  assert.ok(actual !== null && Math.abs(actual - expected) < 1e-9, `expected ${expected}, got ${actual}`);

test("toNeed converts recipe quantities to grams, millilitres or pieces", () => {
  assert.deepEqual(toNeed(500, "гр"), { amount: 500, unit: "g" });
  assert.deepEqual(toNeed(1.5, "кг"), { amount: 1500, unit: "g" });
  assert.deepEqual(toNeed(2, "с.л."), { amount: 30, unit: "ml" });
  assert.deepEqual(toNeed(3, ""), { amount: 3, unit: "pcs" });
  assert.equal(toNeed(0, "гр"), null);
  assert.equal(toNeed(1, "кофа"), null);
});

test("unitPrice uses the promo price and the pack size", () => {
  assert.deepEqual(unitPrice(product({ price: 2, promoPrice: 1.5, packAmount: 500, packUnit: "g" })), {
    price: 0.003,
    unit: "g",
  });
  assert.deepEqual(unitPrice(product({ price: 4, packUnit: "kg" })), { price: 0.004, unit: "g" });
  assert.equal(unitPrice(product({ price: 4 })), null);
});

test("priceOffer buys whole packs", () => {
  const flour = product({ price: 1.2, packAmount: 1000, packUnit: "g" });
  const offer = priceOffer(flour, { amount: 1500, unit: "g" }, null);
  assert.equal(offer.packs, 2);
  close(offer.cost, 2.4);
  close(offer.usedCost, 1.8);
});

test("priceOffer lets a need slightly over one pack count as that pack", () => {
  const bag = product({ price: 1, packAmount: 1000, packUnit: "g" });
  assert.equal(priceOffer(bag, { amount: 1020, unit: "g" }, null).packs, 1);
});

test("priceOffer charges the exact weight for goods sold by the kilo", () => {
  const offer = priceOffer(product({ price: 5, packUnit: "kg" }), { amount: 300, unit: "g" }, null);
  assert.equal(offer.packs, null);
  close(offer.cost, 1.5);
});

test("priceOffer converts pieces through the weight per piece", () => {
  const onions = product({ price: 1, packUnit: "kg" });
  close(priceOffer(onions, { amount: 2, unit: "pcs" }, 150).cost, 0.3);
  assert.equal(priceOffer(onions, { amount: 2, unit: "pcs" }, null).cost, null);
});

test("priceOffer assumes one pack when the size is unknown", () => {
  const offer = priceOffer(product({ price: 3 }), { amount: 100, unit: "g" }, null);
  assert.equal(offer.packs, 1);
  assert.equal(offer.cost, 3);
});

test("bestOffers picks the cheapest product for the need in each chain", () => {
  const small = product({ id: "small", price: 1, packAmount: 500, packUnit: "g" });
  const big = product({ id: "big", price: 1.6, packAmount: 1000, packUnit: "g" });
  const kaufland = product({ id: "k", chain: "kaufland", price: 1.5, packAmount: 1000, packUnit: "g" });
  const best = bestOffers([small, big, kaufland], { amount: 400, unit: "g" }, null);
  assert.equal(best.lidl?.product.id, "small");
  assert.equal(best.kaufland?.product.id, "k");
  // Needing a kilo, the big bag beats two small ones.
  assert.equal(bestOffers([small, big], { amount: 1000, unit: "g" }, null).lidl?.product.id, "big");
});

test("listTotals adds up per chain, cheapest overall and with deals", () => {
  const offer = (cost: number | null) => ({ product: product({}), cost, packs: 1, usedCost: cost });
  const totals = listTotals([
    { offers: { lidl: offer(2), kaufland: offer(3) } },
    { offers: { lidl: offer(5), kaufland: offer(4) }, deal: offer(1) },
    { offers: {} },
  ]);
  assert.deepEqual(totals.perChain.lidl, { total: 7, items: 2 });
  assert.deepEqual(totals.perChain.kaufland, { total: 7, items: 2 });
  assert.deepEqual(totals.combined, { total: 6, items: 2 });
  assert.deepEqual(totals.withDeals, { total: 3, items: 2 });
  assert.equal(totals.unpriced, 1);
  assert.equal(totals.itemCount, 3);
});
