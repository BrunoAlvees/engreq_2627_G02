-- FR-08: applications of farms not on the platform yet.
CREATE TYPE "FarmApplicationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

CREATE TYPE "FarmingMethod" AS ENUM ('ORGANIC', 'NOT_ORGANIC');

CREATE TABLE "FarmApplication" (
    "id" TEXT NOT NULL,
    "personId" TEXT NOT NULL,
    "amapId" TEXT NOT NULL,
    "farmName" TEXT NOT NULL,
    "region" "Region" NOT NULL,
    "mainProducts" TEXT NOT NULL,
    "farmingMethod" "FarmingMethod" NOT NULL,
    "status" "FarmApplicationStatus" NOT NULL DEFAULT 'PENDING',
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" TIMESTAMP(3),
    CONSTRAINT "FarmApplication_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "FarmApplication_amapId_status_idx" ON "FarmApplication"("amapId", "status");
CREATE INDEX "FarmApplication_personId_idx" ON "FarmApplication"("personId");
CREATE UNIQUE INDEX "FarmApplication_one_pending_per_person" ON "FarmApplication"("personId") WHERE "status" = 'PENDING';

ALTER TABLE "FarmApplication" ADD CONSTRAINT "FarmApplication_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FarmApplication" ADD CONSTRAINT "FarmApplication_amapId_fkey" FOREIGN KEY ("amapId") REFERENCES "AMAP"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
