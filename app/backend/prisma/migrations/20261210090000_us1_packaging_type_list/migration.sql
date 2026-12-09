-- US1 (Bruno, 09/12): packaging types become a list that producers can add to, instead of a fixed enum.
-- The column keeps its values (BAG, BOX...), which become the ids of the six packaging types created here.

-- The enum and the new table share the name "PackagingType", so the enum goes first.
ALTER TABLE "SimpleOffer" ALTER COLUMN "packagingType" TYPE TEXT USING "packagingType"::text;
DROP TYPE "PackagingType";

CREATE TABLE "PackagingType" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    CONSTRAINT "PackagingType_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PackagingType_name_key" ON "PackagingType"("name");

INSERT INTO "PackagingType" ("id", "name") VALUES
    ('BAG', 'saco'), ('BOX', 'caixa'), ('TRAY', 'cuvete'), ('JAR', 'frasco'), ('BOTTLE', 'garrafa'), ('NET', 'rede');

ALTER TABLE "SimpleOffer" ADD CONSTRAINT "SimpleOffer_packagingType_fkey"
    FOREIGN KEY ("packagingType") REFERENCES "PackagingType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
