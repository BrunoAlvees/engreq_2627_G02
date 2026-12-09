-- US3 payment options (Bruno, 09/12): the producer says WHEN the co-producer pays, not with what.
-- Existing options: 1 instalment becomes "upfront", more become "monthly" with the same number.
CREATE TYPE "PaymentSchedule" AS ENUM ('UPFRONT', 'MONTHLY', 'PER_DELIVERY');

ALTER TABLE "PaymentOption" ADD COLUMN "schedule" "PaymentSchedule";
UPDATE "PaymentOption" SET "schedule" = CASE WHEN "instalments" > 1 THEN 'MONTHLY'::"PaymentSchedule" ELSE 'UPFRONT'::"PaymentSchedule" END;
UPDATE "PaymentOption" SET "instalments" = 1 WHERE "schedule" = 'UPFRONT';
ALTER TABLE "PaymentOption" ALTER COLUMN "schedule" SET NOT NULL;
ALTER TABLE "PaymentOption" DROP COLUMN "method";
