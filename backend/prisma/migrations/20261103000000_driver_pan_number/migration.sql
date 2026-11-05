ALTER TABLE "drivers" ADD COLUMN IF NOT EXISTS "pan_number" VARCHAR(20);
CREATE UNIQUE INDEX IF NOT EXISTS "drivers_pan_number_key" ON "drivers"("pan_number");
ALTER TABLE "vehicles" ADD COLUMN IF NOT EXISTS "insurance_provider" VARCHAR(120);
ALTER TABLE "vehicles" ADD COLUMN IF NOT EXISTS "insurance_policy_number" VARCHAR(80);
ALTER TABLE "vehicles" ADD COLUMN IF NOT EXISTS "insurance_expiry_date" DATE;
