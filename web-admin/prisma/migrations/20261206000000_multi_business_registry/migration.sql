-- Additive, backward-compatible migration for Multi-Business Registry v3.0.0
ALTER TABLE "Tenant"
  ADD COLUMN IF NOT EXISTS "additionalCategoryIds" JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS "additionalBusinessTypeIds" JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS "businessConfig" JSONB,
  ADD COLUMN IF NOT EXISTS "idempotencyKey" TEXT,
  ADD COLUMN IF NOT EXISTS "registryVersion" TEXT NOT NULL DEFAULT '3.0.0',
  ADD COLUMN IF NOT EXISTS "maxStaff" INTEGER NOT NULL DEFAULT 5,
  ADD COLUMN IF NOT EXISTS "discountPkr" INTEGER NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX IF NOT EXISTS "Tenant_idempotencyKey_key" ON "Tenant"("idempotencyKey");

CREATE TABLE IF NOT EXISTS "category_change_requests" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "requestedByEmail" TEXT NOT NULL,
  "primaryCategoryId" TEXT NOT NULL,
  "primaryBusinessTypeId" TEXT NOT NULL,
  "additionalCategoryIds" JSONB NOT NULL DEFAULT '[]',
  "additionalBusinessTypeIds" JSONB NOT NULL DEFAULT '[]',
  "requestedModules" JSONB NOT NULL DEFAULT '[]',
  "reason" TEXT,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "reviewedByEmail" TEXT,
  "reviewNote" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "category_change_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "category_change_requests_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "category_change_requests_tenantId_status_idx" ON "category_change_requests"("tenantId", "status");

ALTER TABLE "category_change_requests" ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'category_change_requests' AND policyname = 'tenant_isolation_category_change_requests'
  ) THEN
    CREATE POLICY "tenant_isolation_category_change_requests" ON "category_change_requests"
      USING ("tenantId" = current_setting('app.current_tenant_id', true) OR current_setting('app.current_tenant_id', true) = '');
  END IF;
END $$;
