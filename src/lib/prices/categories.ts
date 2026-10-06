// Product type codes used in the "Колко струва" open data (column "Категория").
// Labels are read off the products in each code; codes not seen yet get a generic label.
export type CategoryKind = "ingredient" | "baby" | "snack" | "drink" | "nonfood";

const LABELS: Record<number, string> = {
  1: "Бял хляб",
  2: "Хляб Добруджа",
  3: "Ръжен и пълнозърнест хляб",
  4: "Типов хляб",
  5: "Точени кори",
  6: "Прясно мляко",
  7: "Кисело мляко",
  8: "Краве сирене (едро)",
  9: "Краве сирене",
  10: "Кашкавал (едро)",
  11: "Кашкавал",
  12: "Краве масло",
  13: "Извара (насипна)",
  14: "Извара",
  15: "Цяло пиле",
  16: "Пилешко и пуешко филе",
  17: "Пилешки бут",
  18: "Свинска плешка",
  19: "Свински бут",
  20: "Свинско бонфиле",
  21: "Свински врат",
  22: "Свинско за готвене",
  25: "Кайма",
  26: "Кренвирши и наденици",
  27: "Шунка, колбаси и салами",
  28: "Луканка и сушени меса",
  29: "Скумрия и замразена риба",
  30: "Пъстърва и прясна риба",
  31: "Яйца M",
  32: "Яйца L",
  33: "Боб",
  34: "Леща",
  35: "Ориз",
  36: "Макаронени изделия",
  37: "Спагети",
  38: "Захар",
  39: "Сол",
  40: "Брашно тип 500",
  41: "Брашно екстра",
  42: "Олио",
  43: "Маслиново масло",
  44: "Винен оцет",
  45: "Ябълков оцет",
  46: "Боб (консерва)",
  47: "Грах (консерва)",
  48: "Домати (консерва)",
  49: "Лютеница",
  50: "Лимони",
  51: "Портокали",
  52: "Банани",
  53: "Ябълки",
  54: "Домати",
  55: "Лук",
  56: "Моркови",
  57: "Зеле",
  58: "Краставици",
  59: "Чесън",
  60: "Гъби",
  61: "Картофи",
  62: "Маслини",
  63: "Бебешки каши",
  64: "Бебешки пюрета",
  65: "Адаптирано мляко",
  66: "Бисквити",
  67: "Кроасани",
  68: "Баници и закуски",
  69: "Шоколад",
  70: "Мляно кафе",
  71: "Кафе на зърна",
  72: "Чай",
  73: "Минерална вода",
  74: "Бира",
  75: "Бяло вино",
  76: "Червено вино",
  77: "Ракия",
  78: "Цигари",
  79: "Препарати за съдове",
  80: "Четки за зъби",
  81: "Паста за зъби",
  82: "Шампоан",
  83: "Сапун",
  84: "Мокри кърпи",
  85: "Тоалетна хартия",
};

export function categoryKind(code: number): CategoryKind {
  if (code >= 1 && code <= 62) return "ingredient";
  if (code <= 65) return "baby";
  if (code <= 69) return "snack";
  if (code <= 77) return "drink";
  return "nonfood"; // 78+: tobacco, household, cosmetics, pharmacy
}

export function categoryLabel(code: number): string {
  return LABELS[code] ?? `Категория ${code}`;
}

// Wholesale counter goods (cheese and kashkaval by the bucket or wheel, loose cottage cheese):
// always priced per kg, whatever weight the name mentions, and too big to match recipes to.
export const WHOLESALE_CATEGORIES = new Set([8, 10, 13]);

// Fresh meat, poultry, fish, fruit and vegetables: with no size in the name, the price is per kg.
const SOLD_BY_WEIGHT = new Set([15, 16, 17, 18, 19, 20, 21, 22, 25, 29, 30, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61]);

// Pack size implied by the category when the name doesn't give one (or, for wholesale, always).
export function categoryPack(code: number, nameHasSize: boolean): { amount: 1; unit: "kg" } | null {
  if (WHOLESALE_CATEGORIES.has(code)) return { amount: 1, unit: "kg" };
  if (!nameHasSize && SOLD_BY_WEIGHT.has(code)) return { amount: 1, unit: "kg" };
  return null;
}

// Products we keep: anything you might cook with, eat or drink. Baby food, tobacco,
// household goods, cosmetics and pharmacy items are left out of the import.
export function isKeptCategory(code: number): boolean {
  const kind = categoryKind(code);
  return kind === "ingredient" || kind === "snack" || kind === "drink";
}
