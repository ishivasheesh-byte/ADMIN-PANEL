-- CreateTable
CREATE TABLE "auto_recharge_settings" (
    "id" TEXT NOT NULL,
    "driver_id" TEXT NOT NULL,
    "is_enabled" BOOLEAN NOT NULL DEFAULT false,
    "threshold" DOUBLE PRECISION NOT NULL DEFAULT 100,
    "recharge_amount" DOUBLE PRECISION NOT NULL DEFAULT 500,
    "last_recharged_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "auto_recharge_settings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "auto_recharge_settings_driver_id_key" ON "auto_recharge_settings"("driver_id");

-- CreateIndex
CREATE INDEX "auto_recharge_settings_is_enabled_idx" ON "auto_recharge_settings"("is_enabled");

-- AddForeignKey
ALTER TABLE "auto_recharge_settings" ADD CONSTRAINT "auto_recharge_settings_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
