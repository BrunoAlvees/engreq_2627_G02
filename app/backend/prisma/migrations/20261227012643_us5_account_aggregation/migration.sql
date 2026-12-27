-- CreateTable
CREATE TABLE "AMAPPayment" (
    "id" TEXT NOT NULL,
    "periodId" TEXT NOT NULL,
    "coProducerId" TEXT,
    "producerId" TEXT,
    "amountCents" INTEGER NOT NULL,
    "method" TEXT NOT NULL,
    "paidAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AMAPPayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PeriodCalculation" (
    "periodId" TEXT NOT NULL,
    "calculatedAt" TIMESTAMP(3) NOT NULL,
    "paymentsWithAggregation" INTEGER NOT NULL DEFAULT 0,
    "paymentsWithoutAggregation" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "PeriodCalculation_pkey" PRIMARY KEY ("periodId")
);

-- CreateTable
CREATE TABLE "AccountStatement" (
    "id" TEXT NOT NULL,
    "periodId" TEXT NOT NULL,
    "holderKind" TEXT NOT NULL,
    "holderId" TEXT NOT NULL,
    "holderName" TEXT NOT NULL,
    "previousBalanceCents" INTEGER NOT NULL,
    "periodAmountCents" INTEGER NOT NULL,
    "paymentsCents" INTEGER NOT NULL,
    "balanceCents" INTEGER NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "AccountStatement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AMAPPayment_periodId_idx" ON "AMAPPayment"("periodId");

-- CreateIndex
CREATE INDEX "AccountStatement_periodId_idx" ON "AccountStatement"("periodId");

-- AddForeignKey
ALTER TABLE "AMAPPayment" ADD CONSTRAINT "AMAPPayment_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "SubscriptionPeriod"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AMAPPayment" ADD CONSTRAINT "AMAPPayment_coProducerId_fkey" FOREIGN KEY ("coProducerId") REFERENCES "CoProducer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AMAPPayment" ADD CONSTRAINT "AMAPPayment_producerId_fkey" FOREIGN KEY ("producerId") REFERENCES "Producer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PeriodCalculation" ADD CONSTRAINT "PeriodCalculation_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "SubscriptionPeriod"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountStatement" ADD CONSTRAINT "AccountStatement_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "PeriodCalculation"("periodId") ON DELETE CASCADE ON UPDATE CASCADE;

-- A payment through the AMAP has exactly one holder (a co-producer paid the AMAP, or the AMAP paid a producer) and a
-- positive amount (US5 Sprint 2; Prisma has no CHECK constraints, so they are written here by hand).
ALTER TABLE "AMAPPayment" ADD CONSTRAINT "AMAPPayment_one_holder" CHECK (("coProducerId" IS NULL) <> ("producerId" IS NULL));
ALTER TABLE "AMAPPayment" ADD CONSTRAINT "AMAPPayment_amount_positive" CHECK ("amountCents" > 0);
