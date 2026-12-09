-- CreateEnum
CREATE TYPE "FarmPermission" AS ENUM ('CATALOGUE', 'OFFER', 'DELIVERIES', 'MEMBERS');

-- CreateTable
CREATE TABLE "Person" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,

    CONSTRAINT "Person_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FAIRAdministrator" (
    "personId" TEXT NOT NULL,

    CONSTRAINT "FAIRAdministrator_pkey" PRIMARY KEY ("personId")
);

-- CreateTable
CREATE TABLE "AMAPManager" (
    "id" TEXT NOT NULL,
    "personId" TEXT NOT NULL,
    "amapId" TEXT NOT NULL,

    CONSTRAINT "AMAPManager_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CoProducer" (
    "id" TEXT NOT NULL,
    "personId" TEXT NOT NULL,
    "amapId" TEXT NOT NULL,

    CONSTRAINT "CoProducer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FarmRole" (
    "id" TEXT NOT NULL,
    "producerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "permissions" "FarmPermission"[],

    CONSTRAINT "FarmRole_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FarmMember" (
    "id" TEXT NOT NULL,
    "personId" TEXT NOT NULL,
    "producerId" TEXT NOT NULL,

    CONSTRAINT "FarmMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "personId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_FarmMemberToFarmRole" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_FarmMemberToFarmRole_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE UNIQUE INDEX "Person_email_key" ON "Person"("email");

-- CreateIndex
CREATE UNIQUE INDEX "AMAPManager_personId_amapId_key" ON "AMAPManager"("personId", "amapId");

-- CreateIndex
CREATE UNIQUE INDEX "CoProducer_personId_amapId_key" ON "CoProducer"("personId", "amapId");

-- CreateIndex
CREATE UNIQUE INDEX "FarmRole_producerId_name_key" ON "FarmRole"("producerId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "FarmMember_personId_producerId_key" ON "FarmMember"("personId", "producerId");

-- CreateIndex
CREATE INDEX "Session_personId_idx" ON "Session"("personId");

-- CreateIndex
CREATE INDEX "_FarmMemberToFarmRole_B_index" ON "_FarmMemberToFarmRole"("B");

-- AddForeignKey
ALTER TABLE "FAIRAdministrator" ADD CONSTRAINT "FAIRAdministrator_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AMAPManager" ADD CONSTRAINT "AMAPManager_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AMAPManager" ADD CONSTRAINT "AMAPManager_amapId_fkey" FOREIGN KEY ("amapId") REFERENCES "AMAP"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoProducer" ADD CONSTRAINT "CoProducer_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoProducer" ADD CONSTRAINT "CoProducer_amapId_fkey" FOREIGN KEY ("amapId") REFERENCES "AMAP"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FarmRole" ADD CONSTRAINT "FarmRole_producerId_fkey" FOREIGN KEY ("producerId") REFERENCES "Producer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FarmMember" ADD CONSTRAINT "FarmMember_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FarmMember" ADD CONSTRAINT "FarmMember_producerId_fkey" FOREIGN KEY ("producerId") REFERENCES "Producer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_FarmMemberToFarmRole" ADD CONSTRAINT "_FarmMemberToFarmRole_A_fkey" FOREIGN KEY ("A") REFERENCES "FarmMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_FarmMemberToFarmRole" ADD CONSTRAINT "_FarmMemberToFarmRole_B_fkey" FOREIGN KEY ("B") REFERENCES "FarmRole"("id") ON DELETE CASCADE ON UPDATE CASCADE;

