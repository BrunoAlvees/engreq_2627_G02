-- T7 (AC13, AC14): the link between a farm and an AMAP gets a status instead of the `active` flag.
CREATE TYPE "SupplyStatus" AS ENUM ('APPLIED', 'INVITED', 'ACTIVE', 'INACTIVE');

ALTER TABLE "Supply" ADD COLUMN "status" "SupplyStatus" NOT NULL DEFAULT 'ACTIVE',
ADD COLUMN "application" TEXT;

-- The links made before T7 keep their meaning: active stays ACTIVE, inactive becomes INACTIVE.
UPDATE "Supply" SET "status" = 'INACTIVE' WHERE "active" = false;

ALTER TABLE "Supply" DROP COLUMN "active";
