-- CreateTable
CREATE TABLE "DeliveryDate" (
    "id" TEXT NOT NULL,
    "periodId" TEXT NOT NULL,
    "date" DATE NOT NULL,

    CONSTRAINT "DeliveryDate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DeliveryDate_periodId_date_key" ON "DeliveryDate"("periodId", "date");

-- AddForeignKey
ALTER TABLE "DeliveryDate" ADD CONSTRAINT "DeliveryDate_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "SubscriptionPeriod"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
