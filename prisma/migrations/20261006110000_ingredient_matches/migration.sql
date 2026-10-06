-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "packSource" TEXT;

-- CreateTable
CREATE TABLE "IngredientMatch" (
    "householdId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" INTEGER,
    "productIds" TEXT[],
    "gramsPerPiece" DOUBLE PRECISION,
    "manual" BOOLEAN NOT NULL DEFAULT false,
    "matchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IngredientMatch_pkey" PRIMARY KEY ("householdId","name")
);

-- AddForeignKey
ALTER TABLE "IngredientMatch" ADD CONSTRAINT "IngredientMatch_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Sizes the import already read from product names.
UPDATE "Product" SET "packSource" = 'name' WHERE "packUnit" IS NOT NULL;
