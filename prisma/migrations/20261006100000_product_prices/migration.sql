-- CreateTable
CREATE TABLE "Product" (
    "id" TEXT NOT NULL,
    "chain" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "searchName" TEXT NOT NULL,
    "category" INTEGER NOT NULL,
    "price" DOUBLE PRECISION NOT NULL,
    "promoPrice" DOUBLE PRECISION,
    "packAmount" DOUBLE PRECISION,
    "packUnit" TEXT,
    "packApprox" BOOLEAN NOT NULL DEFAULT false,
    "priceDate" TIMESTAMP(3) NOT NULL,
    "firstSeen" TIMESTAMP(3) NOT NULL,
    "lastSeen" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Product_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PriceImport" (
    "chain" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "rows" INTEGER NOT NULL,
    "products" INTEGER NOT NULL,
    "importedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PriceImport_pkey" PRIMARY KEY ("chain","date")
);

-- CreateIndex
CREATE INDEX "Product_category_idx" ON "Product"("category");

-- CreateIndex
CREATE UNIQUE INDEX "Product_chain_code_key" ON "Product"("chain", "code");
