// Scaled quantities get fewer decimals the bigger they are (333.33 гр → 333, 1.25 кг → 1.3),
// so the numbers stay readable in the kitchen; exact values keep up to two decimals.
export function formatQuantity(quantity: number, intlLocale: string, exact = true): string {
  const digits = exact ? 2 : quantity >= 10 ? 0 : quantity >= 1 ? 1 : 2;
  return new Intl.NumberFormat(intlLocale, { maximumFractionDigits: digits }).format(quantity);
}

const DAY_MS = 24 * 60 * 60 * 1000;

// "днес", "вчера", "преди 3 дни", "преди 2 седмици"... in the given locale.
export function formatDaysAgo(date: Date, intlLocale: string, now = new Date()): string {
  const days = Math.max(0, Math.floor((now.getTime() - date.getTime()) / DAY_MS));
  const rtf = new Intl.RelativeTimeFormat(intlLocale, { numeric: "auto" });
  if (days < 7) return rtf.format(-days, "day");
  if (days < 60) return rtf.format(-Math.floor(days / 7), "week");
  if (days < 365) return rtf.format(-Math.floor(days / 30), "month");
  return rtf.format(-Math.floor(days / 365), "year");
}

// What the recipe page says about when a recipe was last cooked.
export function describeLastCooked(lastCookedAt: Date | null, intlLocale: string) {
  if (!lastCookedAt) return { label: null, today: false };
  const now = new Date();
  return {
    label: formatDaysAgo(lastCookedAt, intlLocale, now),
    today: now.getTime() - lastCookedAt.getTime() < DAY_MS,
  };
}
