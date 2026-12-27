-- CreateEnum
CREATE TYPE "JoiningRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- AlterTable
ALTER TABLE "CoProducer" ADD COLUMN     "joinedOn" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "leftOn" DATE;

-- AlterTable
ALTER TABLE "Person" ADD COLUMN     "phone" TEXT;

-- CreateTable
CREATE TABLE "JoiningRequest" (
    "id" TEXT NOT NULL,
    "personId" TEXT NOT NULL,
    "amapId" TEXT NOT NULL,
    "status" "JoiningRequestStatus" NOT NULL DEFAULT 'PENDING',
    "termsAcceptedAt" TIMESTAMP(3) NOT NULL,
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" TIMESTAMP(3),
    "decidedById" TEXT,

    CONSTRAINT "JoiningRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PasswordResetToken" (
    "id" TEXT NOT NULL,
    "personId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),

    CONSTRAINT "PasswordResetToken_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "JoiningRequest_amapId_status_idx" ON "JoiningRequest"("amapId", "status");

-- CreateIndex
CREATE INDEX "JoiningRequest_personId_idx" ON "JoiningRequest"("personId");

-- CreateIndex
CREATE INDEX "PasswordResetToken_personId_idx" ON "PasswordResetToken"("personId");

-- AddForeignKey
ALTER TABLE "JoiningRequest" ADD CONSTRAINT "JoiningRequest_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JoiningRequest" ADD CONSTRAINT "JoiningRequest_amapId_fkey" FOREIGN KEY ("amapId") REFERENCES "AMAP"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PasswordResetToken" ADD CONSTRAINT "PasswordResetToken_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
