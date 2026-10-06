// Latin letters that look like Cyrillic ones; the data mixes them ("Kайма" with a Latin K).
const LOOKALIKES: Record<string, string> = {
  a: "а",
  b: "в",
  c: "с",
  e: "е",
  h: "н",
  k: "к",
  m: "м",
  o: "о",
  p: "р",
  t: "т",
  x: "х",
  y: "у",
};

// Lowercase, spaces collapsed, and Latin look-alikes inside Cyrillic words made Cyrillic, so
// "Kайма" and "кайма" match. Fully Latin words (brands like "Barilla") are left as they are.
export function searchName(name: string): string {
  return name
    .toLocaleLowerCase("bg")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .map((word) =>
      /[Ѐ-ӿ]/.test(word) ? [...word].map((ch) => LOOKALIKES[ch] ?? ch).join("") : word
    )
    .join(" ");
}

export type PackSize = { amount: number; unit: "g" | "ml" | "pcs" } | { amount: 1; unit: "kg" };
export type ParsedPack = PackSize & { approx: boolean };

const NUMBER = String.raw`(\d+(?:[.,]\d+)?)`;
const NOT_LETTER = String.raw`(?![\p{L}])`;
const UNITS: Record<string, { unit: "g" | "ml" | "pcs"; factor: number }> = {
  кг: { unit: "g", factor: 1000 },
  kg: { unit: "g", factor: 1000 },
  г: { unit: "g", factor: 1 },
  гр: { unit: "g", factor: 1 },
  g: { unit: "g", factor: 1 },
  gr: { unit: "g", factor: 1 },
  л: { unit: "ml", factor: 1000 },
  l: { unit: "ml", factor: 1000 },
  мл: { unit: "ml", factor: 1 },
  ml: { unit: "ml", factor: 1 },
  бр: { unit: "pcs", factor: 1 },
  броя: { unit: "pcs", factor: 1 },
};
const UNIT_PATTERN = Object.keys(UNITS)
  .sort((a, b) => b.length - a.length)
  .join("|");

const num = (s: string) => parseFloat(s.replace(",", "."));

// Pack size from a product name: "Брашно 1 кг" -> 1000 g, "Сирене 2x350g" -> 700 g,
// "Бял боб (ОНТ 400g)" -> 400 g drained, "Домати на кг" -> sold per kg,
// "Пиле, ок. 1,4 кг" -> sold per kg. Returns null when the name doesn't say.
export function parsePackSize(name: string): ParsedPack | null {
  const text = name.toLocaleLowerCase("bg").replace(/\s+/g, " ");

  // Drained weight of tins and jars is what a recipe uses.
  const drained = new RegExp(String.raw`(?:онт|oht|ohт|онt)\.?\s*${NUMBER}\s*(${UNIT_PATTERN})${NOT_LETTER}`, "u").exec(
    text
  );
  if (drained) {
    const u = UNITS[drained[2]];
    return { amount: num(drained[1]) * u.factor, unit: u.unit, approx: false };
  }

  // "2x350g", "6х1,5л" (Latin x or Cyrillic х).
  const multi = new RegExp(String.raw`(\d+)\s*[xх×]\s*${NUMBER}\s*(${UNIT_PATTERN})${NOT_LETTER}`, "u").exec(text);
  if (multi) {
    const u = UNITS[multi[3]];
    return { amount: Number(multi[1]) * num(multi[2]) * u.factor, unit: u.unit, approx: false };
  }

  // "500 г", "1кг-плик", "ок. 0,7 кг", "~6кг". The last one wins: in "ракия 21г. 0,7л" the
  // first is the age, and in "Боб 425мл/410 г" the weight comes last.
  const singles = [
    ...text.matchAll(new RegExp(String.raw`(около\s*|ок\.?\s*|~\s*)?${NUMBER}\s*(${UNIT_PATTERN})\.?${NOT_LETTER}`, "gu")),
  ];
  const single = singles.at(-1);
  if (single) {
    const u = UNITS[single[3]];
    // "Пиле, ок. 1,4 кг", "Пилешко филе около 2кг": a rough weight means the price is per kg.
    if (single[1] && u.unit === "g") return { amount: 1, unit: "kg", approx: false };
    return { amount: num(single[2]) * u.factor, unit: u.unit, approx: Boolean(single[1]) };
  }

  // "Домати на кг", "Свинска плешка без кост, кг", "Кренвирши, кг. насип."
  if (new RegExp(String.raw`(^|[\s,.(/])(?:на\s+)?(?:кг|kg)\.?${NOT_LETTER}`, "u").test(text)) {
    return { amount: 1, unit: "kg", approx: false };
  }
  return null;
}
