"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireMember } from "@/lib/session";
import { getDictionary } from "@/lib/i18n/server";
import { createHousehold, newInviteCode, normalizeInviteCode } from "@/lib/household";

export type JoinError = "notFound" | "alreadyMember";

// Moves the user, and everything worth keeping from their old household, into another household:
// recipes, templates, pantry, remembered store sections and ingredient names. Categories with the
// same name are merged. The old planner and shopping list are dropped, since the weeks would clash.
async function moveWithRecipes(userId: string, fromId: string, intoId: string) {
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { householdId: intoId } });
    const [fromCategories, intoCategories] = await Promise.all([
      tx.category.findMany({ where: { householdId: fromId }, include: { recipes: { select: { id: true } } } }),
      tx.category.findMany({ where: { householdId: intoId } }),
    ]);
    const byName = new Map(intoCategories.map((c) => [c.name.toLocaleLowerCase(), c.id]));
    let position = intoCategories.length;

    for (const category of fromCategories) {
      const targetId = byName.get(category.name.toLocaleLowerCase());
      if (targetId) {
        await tx.category.update({
          where: { id: targetId },
          data: { recipes: { connect: category.recipes } },
        });
        await tx.category.delete({ where: { id: category.id } });
      } else {
        await tx.category.update({
          where: { id: category.id },
          data: { householdId: intoId, position: position++, isBreakfast: false },
        });
      }
    }

    await tx.recipe.updateMany({ where: { householdId: fromId }, data: { householdId: intoId } });
    await tx.weekTemplate.updateMany({ where: { householdId: fromId }, data: { householdId: intoId } });

    const intoPantry = new Set(
      (await tx.pantryItem.findMany({ where: { householdId: intoId }, select: { name: true } })).map((p) => p.name)
    );
    const fromPantry = await tx.pantryItem.findMany({ where: { householdId: fromId } });
    await tx.pantryItem.createMany({
      data: fromPantry.filter((p) => !intoPantry.has(p.name)).map((p) => ({ householdId: intoId, name: p.name })),
    });

    const intoSections = new Set(
      (await tx.ingredientSection.findMany({ where: { householdId: intoId }, select: { name: true } })).map(
        (s) => s.name
      )
    );
    const fromSections = await tx.ingredientSection.findMany({ where: { householdId: fromId } });
    await tx.ingredientSection.createMany({
      data: fromSections
        .filter((s) => !intoSections.has(s.name))
        .map((s) => ({ householdId: intoId, name: s.name, section: s.section })),
    });

    const intoAliases = new Set(
      (await tx.ingredientAlias.findMany({ where: { householdId: intoId }, select: { alias: true } })).map((a) => a.alias)
    );
    const fromAliases = await tx.ingredientAlias.findMany({ where: { householdId: fromId } });
    await tx.ingredientAlias.createMany({
      data: fromAliases
        .filter((a) => !intoAliases.has(a.alias))
        .map((a) => ({ householdId: intoId, alias: a.alias, name: a.name })),
    });

    // Cascades to the old planner, shopping list, pantry and sections.
    await tx.household.delete({ where: { id: fromId } });
  });
}

export async function joinHousehold(rawCode: string): Promise<{ error: JoinError } | void> {
  const member = await requireMember();
  const household = await prisma.household.findUnique({ where: { inviteCode: normalizeInviteCode(rawCode) } });
  if (!household) return { error: "notFound" };
  if (household.id === member.householdId) return { error: "alreadyMember" };

  const othersInOld = await prisma.user.count({
    where: { householdId: member.householdId, id: { not: member.id } },
  });
  // Alone in the old household: bring its recipes along. Otherwise they stay with the others.
  if (othersInOld === 0) {
    await moveWithRecipes(member.id, member.householdId, household.id);
  } else {
    await prisma.user.update({ where: { id: member.id }, data: { householdId: household.id } });
  }

  revalidatePath("/", "layout");
  redirect("/profile");
}

// Starts a new, empty household; the recipes stay with the remaining members.
export async function leaveHousehold() {
  const member = await requireMember();
  const others = await prisma.user.count({ where: { householdId: member.householdId, id: { not: member.id } } });
  if (others === 0) return;

  const t = await getDictionary();
  const household = await createHousehold(t.categories.defaults);
  await prisma.user.update({ where: { id: member.id }, data: { householdId: household.id } });

  revalidatePath("/", "layout");
  redirect("/profile");
}

// Makes the old code (and links with it) stop working.
export async function regenerateInviteCode() {
  const member = await requireMember();
  await prisma.household.update({ where: { id: member.householdId }, data: { inviteCode: newInviteCode() } });
  revalidatePath("/profile");
}
