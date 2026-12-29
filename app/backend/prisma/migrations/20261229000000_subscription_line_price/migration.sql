-- The price agreed when subscribing stays on the line: a later catalogue price change no longer changes what is owed.
ALTER TABLE "SubscriptionLine" ADD COLUMN "referencePriceCents" INTEGER;

-- Existing lines: the best price known is the current catalogue one.
UPDATE "SubscriptionLine" l SET "referencePriceCents" = o."referencePriceCents" FROM "SimpleOffer" o WHERE l."simpleOfferId" = o."id";
UPDATE "SubscriptionLine" l SET "referencePriceCents" = b."referencePriceCents" FROM "Basket" b WHERE l."basketId" = b."id";

ALTER TABLE "SubscriptionLine" ALTER COLUMN "referencePriceCents" SET NOT NULL;
