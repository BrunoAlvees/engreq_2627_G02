-- Task T7, code review (27/12): who decided a joining request is a Person; one pending request per person and AMAP;
-- joining dates of the co-producers created before T7.
-- AddForeignKey
ALTER TABLE "JoiningRequest" ADD CONSTRAINT "JoiningRequest_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "Person"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Code review (T7): at most one PENDING joining request per person and AMAP, also when two are sent at once.
CREATE UNIQUE INDEX "JoiningRequest_one_pending" ON "JoiningRequest"("personId", "amapId") WHERE "status" = 'PENDING';

-- Code review (T7): the co-producers who existed before T7 got the day of the previous migration as their joining
-- date. The best known approximation is the day of their first subscription (US4), when they have one.
UPDATE "CoProducer" c
SET "joinedOn" = s.first::date
FROM (SELECT "coProducerId", MIN("createdAt") AS first FROM "Subscription" GROUP BY "coProducerId") s
WHERE s."coProducerId" = c."id" AND s.first::date < c."joinedOn";
