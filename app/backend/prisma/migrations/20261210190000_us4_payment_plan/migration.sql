-- US4 (Bruno, 10/12): payments made to the farm outside the app, recorded by the AMAP management.
ALTER TABLE "Payment" ADD COLUMN "method" TEXT NOT NULL DEFAULT 'STRIPE';
ALTER TABLE "Payment" ALTER COLUMN "checkoutSessionId" DROP NOT NULL;
