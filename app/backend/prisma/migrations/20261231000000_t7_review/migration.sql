-- T7 review (31/12): rejections of farms keep the reason; official AMAP manager.
ALTER TYPE "SupplyStatus" ADD VALUE 'REJECTED';
ALTER TABLE "Supply" ADD COLUMN "rejectionReason" TEXT, ADD COLUMN "rejectedAt" TIMESTAMP(3);
ALTER TABLE "FarmApplication" ADD COLUMN "rejectionReason" TEXT;
ALTER TABLE "AMAPManager" ADD COLUMN "addedById" TEXT, ADD COLUMN "official" BOOLEAN NOT NULL DEFAULT false;
-- Existing data: an AMAP with a single manager has its official one. With more, FAIR names one of them again.
UPDATE "AMAPManager" m SET "official" = true
  WHERE (SELECT count(*) FROM "AMAPManager" x WHERE x."amapId" = m."amapId") = 1;
CREATE UNIQUE INDEX "AMAPManager_one_official" ON "AMAPManager"("amapId") WHERE "official";
