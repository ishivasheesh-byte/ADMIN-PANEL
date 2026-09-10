-- AlterTable
ALTER TABLE "auto_recharge_settings" ADD COLUMN "razorpay_customer_id" TEXT,
ADD COLUMN "razorpay_payment_method_id" TEXT,
ADD COLUMN "mandate_id" TEXT,
ADD COLUMN "mandate_status" TEXT DEFAULT 'inactive';

-- CreateIndex
CREATE INDEX "auto_recharge_settings_mandate_status_idx" ON "auto_recharge_settings"("mandate_status");
