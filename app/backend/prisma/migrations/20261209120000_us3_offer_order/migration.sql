-- Code review of US3 (P1): keep the order in which the producer sent the lines and the payment options.
-- Their ids are random UUIDs, so ordering by id gave a random order in PostgreSQL.
ALTER TABLE "PeriodOfferLine" ADD COLUMN "position" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "PaymentOption" ADD COLUMN "position" INTEGER NOT NULL DEFAULT 0;
