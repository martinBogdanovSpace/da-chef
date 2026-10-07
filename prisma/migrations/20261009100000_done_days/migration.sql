-- CreateTable
CREATE TABLE "DoneDay" (
    "householdId" TEXT NOT NULL,
    "weekStartDate" TIMESTAMP(3) NOT NULL,
    "dayOfWeek" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DoneDay_pkey" PRIMARY KEY ("householdId","weekStartDate","dayOfWeek")
);

-- AddForeignKey
ALTER TABLE "DoneDay" ADD CONSTRAINT "DoneDay_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE CASCADE ON UPDATE CASCADE;
