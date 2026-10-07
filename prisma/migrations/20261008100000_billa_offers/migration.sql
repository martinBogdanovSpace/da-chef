-- AlterTable
ALTER TABLE "IngredientMatch" ADD COLUMN     "offersCheckedAt" TIMESTAMP(3),
ADD COLUMN     "offerIds" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "cardOnly" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "offerNote" TEXT,
ADD COLUMN     "validFrom" TIMESTAMP(3),
ADD COLUMN     "validTo" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "Product_chain_validTo_idx" ON "Product"("chain", "validTo");

