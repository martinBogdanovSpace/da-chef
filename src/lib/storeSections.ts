// Store sections in walking order; labels live in the dictionary (shopping.sections).
export const STORE_SECTIONS = [
  "produce",
  "bakery",
  "meat",
  "dairy",
  "pantry",
  "spices",
  "canned",
  "frozen",
  "drinks",
  "other",
] as const;

export type StoreSection = (typeof STORE_SECTIONS)[number];

export function isStoreSection(value: unknown): value is StoreSection {
  return typeof value === "string" && (STORE_SECTIONS as readonly string[]).includes(value);
}

export function sectionOrder(section: string): number {
  const index = (STORE_SECTIONS as readonly string[]).indexOf(section);
  return index === -1 ? STORE_SECTIONS.length : index;
}

export function itemKey(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLocaleLowerCase();
}
