-- CreateTable
CREATE TABLE "PeriodOffer" (
    "id" TEXT NOT NULL,
    "producerId" TEXT NOT NULL,
    "periodId" TEXT NOT NULL,

    CONSTRAINT "PeriodOffer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PeriodOfferLine" (
    "id" TEXT NOT NULL,
    "periodOfferId" TEXT NOT NULL,
    "simpleOfferId" TEXT,
    "basketId" TEXT,

    CONSTRAINT "PeriodOfferLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PeriodOfferLineDate" (
    "lineId" TEXT NOT NULL,
    "deliveryDateId" TEXT NOT NULL,

    CONSTRAINT "PeriodOfferLineDate_pkey" PRIMARY KEY ("lineId","deliveryDateId")
);

-- CreateTable
CREATE TABLE "PaymentOption" (
    "id" TEXT NOT NULL,
    "periodOfferId" TEXT NOT NULL,
    "method" TEXT NOT NULL,
    "instalments" INTEGER NOT NULL,

    CONSTRAINT "PaymentOption_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PeriodOffer_producerId_periodId_key" ON "PeriodOffer"("producerId", "periodId");

-- AddForeignKey
ALTER TABLE "PeriodOffer" ADD CONSTRAINT "PeriodOffer_producerId_fkey" FOREIGN KEY ("producerId") REFERENCES "Producer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PeriodOffer" ADD CONSTRAINT "PeriodOffer_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "SubscriptionPeriod"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PeriodOfferLine" ADD CONSTRAINT "PeriodOfferLine_periodOfferId_fkey" FOREIGN KEY ("periodOfferId") REFERENCES "PeriodOffer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PeriodOfferLine" ADD CONSTRAINT "PeriodOfferLine_simpleOfferId_fkey" FOREIGN KEY ("simpleOfferId") REFERENCES "SimpleOffer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PeriodOfferLine" ADD CONSTRAINT "PeriodOfferLine_basketId_fkey" FOREIGN KEY ("basketId") REFERENCES "Basket"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PeriodOfferLineDate" ADD CONSTRAINT "PeriodOfferLineDate_lineId_fkey" FOREIGN KEY ("lineId") REFERENCES "PeriodOfferLine"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PeriodOfferLineDate" ADD CONSTRAINT "PeriodOfferLineDate_deliveryDateId_fkey" FOREIGN KEY ("deliveryDateId") REFERENCES "DeliveryDate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentOption" ADD CONSTRAINT "PaymentOption_periodOfferId_fkey" FOREIGN KEY ("periodOfferId") REFERENCES "PeriodOffer"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- A line points to exactly one catalogue item: a simple offer or a basket (Prisma cannot express this check).
ALTER TABLE "PeriodOfferLine" ADD CONSTRAINT "PeriodOfferLine_one_offer_check"
    CHECK (("simpleOfferId" IS NULL) <> ("basketId" IS NULL));
