-- Households: recipes, categories, planner, shopping list and templates move from a user to a household.
-- Every existing user gets a household of their own (with the same id), so all data keeps its owner.

-- CreateTable
CREATE TABLE "Household" (
    "id" TEXT NOT NULL,
    "inviteCode" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Household_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Household_inviteCode_key" ON "Household"("inviteCode");

INSERT INTO "Household" ("id", "inviteCode")
SELECT "id", upper(substr(md5(random()::text || "id"), 1, 8)) FROM "User";

-- Users
ALTER TABLE "User" ADD COLUMN "householdId" TEXT;
UPDATE "User" SET "householdId" = "id";
ALTER TABLE "User" ALTER COLUMN "householdId" SET NOT NULL;
CREATE INDEX "User_householdId_idx" ON "User"("householdId");
ALTER TABLE "User" ADD CONSTRAINT "User_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Recipes keep userId as the author and gain the household, public flag and nutrition estimate.
ALTER TABLE "Recipe" ADD COLUMN "householdId" TEXT,
ADD COLUMN "isPublic" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "nutrition" JSONB;
UPDATE "Recipe" SET "householdId" = "userId";
ALTER TABLE "Recipe" ALTER COLUMN "householdId" SET NOT NULL;
CREATE INDEX "Recipe_householdId_idx" ON "Recipe"("householdId");
CREATE INDEX "Recipe_isPublic_idx" ON "Recipe"("isPublic");
ALTER TABLE "Recipe" ADD CONSTRAINT "Recipe_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Category
ALTER TABLE "Category" ADD COLUMN "householdId" TEXT;
UPDATE "Category" SET "householdId" = "userId";
ALTER TABLE "Category" ALTER COLUMN "householdId" SET NOT NULL;
ALTER TABLE "Category" DROP CONSTRAINT "Category_userId_fkey";
DROP INDEX "Category_userId_idx";
ALTER TABLE "Category" DROP COLUMN "userId";
CREATE INDEX "Category_householdId_idx" ON "Category"("householdId");
ALTER TABLE "Category" ADD CONSTRAINT "Category_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- MealPlan
ALTER TABLE "MealPlan" ADD COLUMN "householdId" TEXT;
UPDATE "MealPlan" SET "householdId" = "userId";
ALTER TABLE "MealPlan" ALTER COLUMN "householdId" SET NOT NULL;
ALTER TABLE "MealPlan" DROP CONSTRAINT "MealPlan_userId_fkey";
DROP INDEX "MealPlan_userId_weekStartDate_dayOfWeek_idx";
ALTER TABLE "MealPlan" DROP COLUMN "userId";
CREATE INDEX "MealPlan_householdId_weekStartDate_dayOfWeek_idx" ON "MealPlan"("householdId", "weekStartDate", "dayOfWeek");
ALTER TABLE "MealPlan" ADD CONSTRAINT "MealPlan_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ShoppingListItem (also gains its store section)
ALTER TABLE "ShoppingListItem" ADD COLUMN "householdId" TEXT,
ADD COLUMN "section" TEXT NOT NULL DEFAULT 'other';
UPDATE "ShoppingListItem" SET "householdId" = "userId";
ALTER TABLE "ShoppingListItem" ALTER COLUMN "householdId" SET NOT NULL;
ALTER TABLE "ShoppingListItem" DROP CONSTRAINT "ShoppingListItem_userId_fkey";
DROP INDEX "ShoppingListItem_userId_weekStartDate_idx";
ALTER TABLE "ShoppingListItem" DROP COLUMN "userId";
CREATE INDEX "ShoppingListItem_householdId_weekStartDate_idx" ON "ShoppingListItem"("householdId", "weekStartDate");
ALTER TABLE "ShoppingListItem" ADD CONSTRAINT "ShoppingListItem_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- WeekTemplate
ALTER TABLE "WeekTemplate" ADD COLUMN "householdId" TEXT;
UPDATE "WeekTemplate" SET "householdId" = "userId";
ALTER TABLE "WeekTemplate" ALTER COLUMN "householdId" SET NOT NULL;
ALTER TABLE "WeekTemplate" DROP CONSTRAINT "WeekTemplate_userId_fkey";
DROP INDEX "WeekTemplate_userId_idx";
ALTER TABLE "WeekTemplate" DROP COLUMN "userId";
CREATE INDEX "WeekTemplate_householdId_idx" ON "WeekTemplate"("householdId");
ALTER TABLE "WeekTemplate" ADD CONSTRAINT "WeekTemplate_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateTable
CREATE TABLE "PantryItem" (
    "id" TEXT NOT NULL,
    "householdId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PantryItem_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PantryItem_householdId_name_key" ON "PantryItem"("householdId", "name");
ALTER TABLE "PantryItem" ADD CONSTRAINT "PantryItem_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateTable
CREATE TABLE "IngredientSection" (
    "householdId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "section" TEXT NOT NULL,

    CONSTRAINT "IngredientSection_pkey" PRIMARY KEY ("householdId","name")
);
ALTER TABLE "IngredientSection" ADD CONSTRAINT "IngredientSection_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE CASCADE ON UPDATE CASCADE;
