-- AlterTable
ALTER TABLE "MealPlan" ADD COLUMN     "isLeftover" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "slot" INTEGER NOT NULL DEFAULT 2;

-- CreateTable
CREATE TABLE "WeekTemplate" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "entries" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WeekTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "WeekTemplate_userId_idx" ON "WeekTemplate"("userId");

-- AddForeignKey
ALTER TABLE "WeekTemplate" ADD CONSTRAINT "WeekTemplate_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
