-- CreateEnum
CREATE TYPE "PackagingType" AS ENUM ('BAG', 'BOX', 'TRAY', 'JAR', 'BOTTLE', 'NET');

-- AlterTable
ALTER TABLE "SimpleOffer" ADD COLUMN     "packagingType" "PackagingType";

-- CreateTable
CREATE TABLE "Photo" (
    "id" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Photo_pkey" PRIMARY KEY ("id")
);

