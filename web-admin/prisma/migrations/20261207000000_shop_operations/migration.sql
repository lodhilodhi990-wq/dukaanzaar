-- Additive migration for Repair Job Cards & Restaurant KOT / Table Operations
CREATE TABLE IF NOT EXISTS "shop_operations" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "customerName" TEXT,
  "customerPhone" TEXT,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "amountPkr" INTEGER NOT NULL DEFAULT 0,
  "advancePkr" INTEGER NOT NULL DEFAULT 0,
  "detailsJson" JSONB NOT NULL DEFAULT '{}',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "shop_operations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "shop_operations_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "shop_operations_tenantId_type_status_idx" ON "shop_operations"("tenantId", "type", "status");

ALTER TABLE "shop_operations" ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'shop_operations' AND policyname = 'tenant_isolation_shop_operations'
  ) THEN
    CREATE POLICY "tenant_isolation_shop_operations" ON "shop_operations"
      USING ("tenantId" = current_setting('app.current_tenant_id', true) OR current_setting('app.current_tenant_id', true) = '');
  END IF;
END $$;
