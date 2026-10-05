import { randomInt } from "node:crypto";
import { prisma } from "@/lib/prisma";

// No 0/O or 1/I, so a code read out over the phone can't be mistyped.
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 8;

export function newInviteCode(): string {
  return Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
}

export function normalizeInviteCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

// A fresh household with the default categories (the first one supplies breakfasts in the planner).
export async function createHousehold(defaultCategories: string[]) {
  return prisma.household.create({
    data: {
      inviteCode: newInviteCode(),
      categories: {
        create: defaultCategories.map((name, position) => ({ name, position, isBreakfast: position === 0 })),
      },
    },
  });
}
