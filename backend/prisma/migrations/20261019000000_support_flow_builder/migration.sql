ALTER TABLE "support_tickets"
  ADD COLUMN IF NOT EXISTS "admin_notes" TEXT,
  ADD COLUMN IF NOT EXISTS "resolution_summary" TEXT;

CREATE TABLE IF NOT EXISTS "support_flow_nodes" (
  "id" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "message_text" TEXT NOT NULL,
  "is_root" BOOLEAN NOT NULL DEFAULT false,
  "trigger_keywords" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "action_type" TEXT NOT NULL DEFAULT 'NONE',
  "action_category" TEXT,
  "default_priority" TEXT,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "is_published" BOOLEAN NOT NULL DEFAULT false,
  "options" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "support_flow_nodes_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "idx_support_flow_category_active"
  ON "support_flow_nodes"("category", "is_active");
