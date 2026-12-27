-- CreateEnum
CREATE TYPE "NotificationEvent" AS ENUM ('PERIOD_OPENED', 'OFFER_CREATED', 'SUBSCRIPTION_CREATED', 'SUBSCRIPTION_CHANGED', 'SUBSCRIPTION_CANCELLED', 'PAYMENT_RECORDED', 'AMOUNTS_CALCULATED', 'COMPOSITION_PUBLISHED', 'DELIVERY_CHANGED', 'JOINING_REQUESTED', 'JOINING_DECIDED', 'PASSWORD_LINK', 'ACCOUNT_INVITATION', 'OTHER');

-- CreateEnum
CREATE TYPE "NotificationStatus" AS ENUM ('SENT', 'FAILED');

-- CreateEnum
CREATE TYPE "NotificationFailure" AS ENUM ('NO_EMAIL_ADDRESS', 'SEND_ERROR');

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "seq" SERIAL NOT NULL,
    "event" "NotificationEvent" NOT NULL,
    "amapId" TEXT,
    "recipient" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "NotificationStatus" NOT NULL,
    "failure" "NotificationFailure",

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Notification_recipient_createdAt_idx" ON "Notification"("recipient", "createdAt");

-- CreateIndex
CREATE INDEX "Notification_amapId_createdAt_idx" ON "Notification"("amapId", "createdAt");
