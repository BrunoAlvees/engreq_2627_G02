-- FR-17 (Bruno, 10/12): the last day co-producers can subscribe, change or cancel (US4). Optional.
ALTER TABLE "SubscriptionPeriod" ADD COLUMN "subscriptionDeadline" DATE;
