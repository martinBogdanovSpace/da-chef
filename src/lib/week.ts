// Normalizes any date to midnight UTC on the Monday of that week.
export function getWeekStart(date: Date): Date {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay(); // 0 = Sunday ... 6 = Saturday
  const diffToMonday = day === 0 ? -6 : 1 - day;
  d.setUTCDate(d.getUTCDate() + diffToMonday);
  return d;
}

export function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}

export function weekStartParam(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function parseWeekStartParam(value: string | undefined): Date {
  if (value) {
    const parsed = new Date(`${value}T00:00:00.000Z`);
    if (!Number.isNaN(parsed.getTime())) return getWeekStart(parsed);
  }
  return getWeekStart(new Date());
}

// Week dates are stored as UTC midnight, so format them in UTC to avoid off-by-one days.
function formatShortDate(date: Date, intlLocale: string): string {
  return date.toLocaleDateString(intlLocale, { month: "short", day: "numeric", timeZone: "UTC" });
}

export function formatWeekRange(weekStart: Date, intlLocale: string): string {
  return `${formatShortDate(weekStart, intlLocale)} – ${formatShortDate(addDays(weekStart, 6), intlLocale)}`;
}

export function formatDayDate(weekStart: Date, dayOfWeek: number, intlLocale: string): string {
  return formatShortDate(addDays(weekStart, dayOfWeek), intlLocale);
}
