-- US8: what was published is kept apart from the producer's lines.
ALTER TABLE "BasketCompositionLine" ADD COLUMN "published" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "BasketCompositionLine" DROP CONSTRAINT "BasketCompositionLine_pkey",
  ADD CONSTRAINT "BasketCompositionLine_pkey" PRIMARY KEY ("compositionId", "productId", "published");

-- Compositions already published: the current lines are the closest record of what was sent.
INSERT INTO "BasketCompositionLine" ("compositionId", "productId", "amount", "unit", "position", "published")
SELECT l."compositionId", l."productId", l."amount", l."unit", l."position", true
FROM "BasketCompositionLine" l
JOIN "BasketComposition" c ON c."id" = l."compositionId"
WHERE c."publishedAt" IS NOT NULL;

ALTER TABLE "BasketComposition" DROP COLUMN "changedAt";
