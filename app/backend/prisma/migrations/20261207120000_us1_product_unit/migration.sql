-- US1 code review (07/12): every Product gets a base unit; basket lines of the product use it.
-- Products created before this migration get UNIT and should be checked by their producer.
ALTER TABLE "Product" ADD COLUMN "unit" "Unit" NOT NULL DEFAULT 'UNIT';
ALTER TABLE "Product" ALTER COLUMN "unit" DROP DEFAULT;
