-- Proposal P6 (US2 step 5b, 09/12): the farm's contact email and which producers supply which AMAP.
-- AlterTable
ALTER TABLE "Producer" ADD COLUMN     "email" TEXT;

-- CreateTable
CREATE TABLE "Supply" (
    "producerId" TEXT NOT NULL,
    "amapId" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Supply_pkey" PRIMARY KEY ("producerId","amapId")
);

-- AddForeignKey
ALTER TABLE "Supply" ADD CONSTRAINT "Supply_producerId_fkey" FOREIGN KEY ("producerId") REFERENCES "Producer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Supply" ADD CONSTRAINT "Supply_amapId_fkey" FOREIGN KEY ("amapId") REFERENCES "AMAP"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

