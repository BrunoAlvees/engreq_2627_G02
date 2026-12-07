-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "SubscriptionPeriodStatus" AS ENUM ('DRAFT', 'OPEN');

-- CreateTable
CREATE TABLE "AMAP" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "AMAP_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SubscriptionPeriod" (
    "id" TEXT NOT NULL,
    "amapId" TEXT NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "status" "SubscriptionPeriodStatus" NOT NULL DEFAULT 'DRAFT',

    CONSTRAINT "SubscriptionPeriod_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "SubscriptionPeriod" ADD CONSTRAINT "SubscriptionPeriod_amapId_fkey" FOREIGN KEY ("amapId") REFERENCES "AMAP"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

