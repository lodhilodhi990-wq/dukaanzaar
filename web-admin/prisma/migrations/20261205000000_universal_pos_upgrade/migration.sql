-- Safe, backward-compatible migration for DukaanZaar Universal AI-Powered POS & SaaS Upgrade

-- 1. Extend Tenant with multi-business, theme, locale, printer, and onboarding fields
ALTER TABLE "Tenant"
  ADD COLUMN IF NOT EXISTS "businessCategoryId" TEXT,
  ADD COLUMN IF NOT EXISTS "businessTypeId" TEXT,
  ADD COLUMN IF NOT EXISTS "enabledModules" JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS "currency" TEXT NOT NULL DEFAULT 'PKR',
  ADD COLUMN IF NOT EXISTS "language" TEXT NOT NULL DEFAULT 'en',
  ADD COLUMN IF NOT EXISTS "theme" TEXT NOT NULL DEFAULT 'blue',
  ADD COLUMN IF NOT EXISTS "uiScale" INTEGER NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS "receiptHeader" TEXT,
  ADD COLUMN IF NOT EXISTS "receiptFooter" TEXT,
  ADD COLUMN IF NOT EXISTS "printerPaperWidth" INTEGER NOT NULL DEFAULT 80,
  ADD COLUMN IF NOT EXISTS "onboardingCompleted" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "aiUsageMonthlyLimit" INTEGER NOT NULL DEFAULT 2000;

-- 2. Extend Product and Variant
ALTER TABLE "Product"
  ADD COLUMN IF NOT EXISTS "subcategory" TEXT,
  ADD COLUMN IF NOT EXISTS "businessTypeId" TEXT,
  ADD COLUMN IF NOT EXISTS "brand" TEXT,
  ADD COLUMN IF NOT EXISTS "model" TEXT,
  ADD COLUMN IF NOT EXISTS "description" TEXT,
  ADD COLUMN IF NOT EXISTS "lowStockLimit" INTEGER NOT NULL DEFAULT 5,
  ADD COLUMN IF NOT EXISTS "supplierId" TEXT,
  ADD COLUMN IF NOT EXISTS "warrantyMonths" INTEGER,
  ADD COLUMN IF NOT EXISTS "customAttributes" JSONB,
  ADD COLUMN IF NOT EXISTS "version" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "aiSuggested" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "verified" BOOLEAN NOT NULL DEFAULT true;

CREATE INDEX IF NOT EXISTS "Product_tenantId_name_idx" ON "Product"("tenantId", "name");

ALTER TABLE "Variant"
  ADD COLUMN IF NOT EXISTS "qrPayload" TEXT,
  ADD COLUMN IF NOT EXISTS "barcodeCode128" TEXT,
  ADD COLUMN IF NOT EXISTS "wholesalePrice" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "unit" TEXT NOT NULL DEFAULT 'pcs',
  ADD COLUMN IF NOT EXISTS "batchNumber" TEXT,
  ADD COLUMN IF NOT EXISTS "expiryDate" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "serialRequired" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "version" INTEGER NOT NULL DEFAULT 1;

CREATE INDEX IF NOT EXISTS "Variant_skuBarcode_idx" ON "Variant"("skuBarcode");
CREATE INDEX IF NOT EXISTS "Variant_qrPayload_idx" ON "Variant"("qrPayload");

-- 3. Universal Business Categories, Types, Modules & Dynamic Field Definitions
CREATE TABLE IF NOT EXISTS "BusinessCategory" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "urduName" TEXT,
  "icon" TEXT,
  "description" TEXT,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BusinessCategory_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "BusinessCategory_code_key" ON "BusinessCategory"("code");

CREATE TABLE IF NOT EXISTS "BusinessType" (
  "id" TEXT NOT NULL,
  "categoryId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "icon" TEXT,
  "description" TEXT,
  "defaultUnits" JSONB NOT NULL DEFAULT '["pcs"]'::jsonb,
  "enabledModules" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "fieldSchema" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "dashboardConfig" JSONB,
  "aiContextPrompt" TEXT,
  "receiptConfig" JSONB,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "version" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BusinessType_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "BusinessType_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "BusinessCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "BusinessType_code_key" ON "BusinessType"("code");
CREATE INDEX IF NOT EXISTS "BusinessType_categoryId_idx" ON "BusinessType"("categoryId");

CREATE TABLE IF NOT EXISTS "BusinessModule" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "icon" TEXT,
  "fields" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "active" BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT "BusinessModule_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "BusinessModule_code_key" ON "BusinessModule"("code");

CREATE TABLE IF NOT EXISTS "BusinessFieldDefinition" (
  "id" TEXT NOT NULL,
  "businessTypeId" TEXT NOT NULL,
  "fieldKey" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "fieldType" TEXT NOT NULL DEFAULT 'text',
  "required" BOOLEAN NOT NULL DEFAULT false,
  "options" JSONB,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "BusinessFieldDefinition_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "BusinessFieldDefinition_businessTypeId_fkey" FOREIGN KEY ("businessTypeId") REFERENCES "BusinessType"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "BusinessFieldDefinition_businessTypeId_fieldKey_key" ON "BusinessFieldDefinition"("businessTypeId", "fieldKey");

-- 4. Universal Product Knowledge Engine
CREATE TABLE IF NOT EXISTS "Brand" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "normalizedName" TEXT NOT NULL,
  "categoryCode" TEXT,
  "verified" BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT "Brand_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "Brand_normalizedName_key" ON "Brand"("normalizedName");

CREATE TABLE IF NOT EXISTS "GlobalProduct" (
  "id" TEXT NOT NULL,
  "globalSku" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "urduName" TEXT,
  "romanUrduAliases" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "altNames" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "categoryCode" TEXT NOT NULL,
  "businessTypeIds" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "productCategory" TEXT NOT NULL,
  "subcategory" TEXT,
  "brand" TEXT,
  "model" TEXT,
  "defaultUnit" TEXT NOT NULL DEFAULT 'pcs',
  "variants" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "attributes" JSONB,
  "manufacturerBarcode" TEXT,
  "imageRef" TEXT,
  "searchKeywords" TEXT NOT NULL,
  "dataSource" TEXT NOT NULL DEFAULT 'CURATED_PK_RETAIL',
  "verificationStatus" TEXT NOT NULL DEFAULT 'VERIFIED',
  "catalogueVersion" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "GlobalProduct_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "GlobalProduct_globalSku_key" ON "GlobalProduct"("globalSku");
CREATE INDEX IF NOT EXISTS "GlobalProduct_categoryCode_idx" ON "GlobalProduct"("categoryCode");
CREATE INDEX IF NOT EXISTS "GlobalProduct_verificationStatus_idx" ON "GlobalProduct"("verificationStatus");
CREATE INDEX IF NOT EXISTS "GlobalProduct_manufacturerBarcode_idx" ON "GlobalProduct"("manufacturerBarcode");

CREATE TABLE IF NOT EXISTS "CatalogueVersion" (
  "id" TEXT NOT NULL,
  "version" INTEGER NOT NULL,
  "publishedBy" TEXT NOT NULL,
  "notes" TEXT,
  "totalCategories" INTEGER NOT NULL DEFAULT 25,
  "totalTypes" INTEGER NOT NULL DEFAULT 150,
  "totalProducts" INTEGER NOT NULL DEFAULT 0,
  "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CatalogueVersion_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "CatalogueVersion_version_key" ON "CatalogueVersion"("version");

-- 5. Tenant-Scoped Identifiers, Batches, Stock Movements, Serial Items, Label Jobs, AI Proposals, Devices
CREATE TABLE IF NOT EXISTS "ProductIdentifier" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "variantId" TEXT NOT NULL,
  "identifierType" TEXT NOT NULL,
  "identifierValue" TEXT NOT NULL,
  "sku" TEXT NOT NULL,
  "serialNumber" TEXT,
  "batchNumber" TEXT,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ProductIdentifier_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ProductIdentifier_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ProductIdentifier_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ProductIdentifier_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "Variant"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "ProductIdentifier_identifierValue_key" ON "ProductIdentifier"("identifierValue");
CREATE INDEX IF NOT EXISTS "ProductIdentifier_tenantId_idx" ON "ProductIdentifier"("tenantId");
CREATE INDEX IF NOT EXISTS "ProductIdentifier_variantId_idx" ON "ProductIdentifier"("variantId");
CREATE INDEX IF NOT EXISTS "ProductIdentifier_tenantId_sku_idx" ON "ProductIdentifier"("tenantId", "sku");

CREATE TABLE IF NOT EXISTS "InventoryBatch" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "variantId" TEXT NOT NULL,
  "batchNumber" TEXT NOT NULL,
  "expiryDate" TIMESTAMP(3),
  "quantity" INTEGER NOT NULL DEFAULT 0,
  "costPrice" INTEGER NOT NULL DEFAULT 0,
  "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "InventoryBatch_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "InventoryBatch_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "InventoryBatch_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "Variant"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "InventoryBatch_tenantId_variantId_idx" ON "InventoryBatch"("tenantId", "variantId");

CREATE TABLE IF NOT EXISTS "StockMovement" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "branchId" TEXT,
  "variantId" TEXT NOT NULL,
  "movementType" TEXT NOT NULL,
  "delta" INTEGER NOT NULL,
  "balanceAfter" INTEGER NOT NULL,
  "referenceId" TEXT,
  "actor" TEXT,
  "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StockMovement_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "StockMovement_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "StockMovement_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "Variant"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "StockMovement_tenantId_createdAt_idx" ON "StockMovement"("tenantId", "createdAt");
CREATE INDEX IF NOT EXISTS "StockMovement_variantId_idx" ON "StockMovement"("variantId");

CREATE TABLE IF NOT EXISTS "SerialItem" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "variantId" TEXT NOT NULL,
  "serialNumber" TEXT NOT NULL,
  "imei" TEXT,
  "status" TEXT NOT NULL DEFAULT 'IN_STOCK',
  "saleId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SerialItem_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SerialItem_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "SerialItem_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "Variant"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "SerialItem_tenantId_serialNumber_key" ON "SerialItem"("tenantId", "serialNumber");
CREATE INDEX IF NOT EXISTS "SerialItem_variantId_idx" ON "SerialItem"("variantId");

CREATE TABLE IF NOT EXISTS "LabelPrintJob" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "format" TEXT NOT NULL,
  "layout" TEXT NOT NULL,
  "totalLabels" INTEGER NOT NULL,
  "items" JSONB NOT NULL,
  "printedBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "LabelPrintJob_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "LabelPrintJob_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "LabelPrintJob_tenantId_createdAt_idx" ON "LabelPrintJob"("tenantId", "createdAt");

CREATE TABLE IF NOT EXISTS "AiProposal" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "userId" TEXT,
  "source" TEXT NOT NULL DEFAULT 'TEXT',
  "provider" TEXT NOT NULL DEFAULT 'OFFLINE_RULE_ENGINE',
  "promptText" TEXT NOT NULL,
  "intent" TEXT NOT NULL,
  "proposalJson" JSONB NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "executedRef" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AiProposal_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AiProposal_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "AiProposal_tenantId_createdAt_idx" ON "AiProposal"("tenantId", "createdAt");

CREATE TABLE IF NOT EXISTS "Device" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "branchId" TEXT,
  "deviceName" TEXT NOT NULL,
  "platform" TEXT NOT NULL,
  "deviceKey" TEXT NOT NULL,
  "lastSyncCursor" TEXT,
  "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Device_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Device_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "Device_deviceKey_key" ON "Device"("deviceKey");
CREATE INDEX IF NOT EXISTS "Device_tenantId_idx" ON "Device"("tenantId");

-- 6. Apply PostgreSQL Row-Level Security to all new tenant-scoped tables
DO $$
DECLARE
  tbl TEXT;
  new_tenant_tables TEXT[] := ARRAY[
    'ProductIdentifier', 'InventoryBatch', 'StockMovement',
    'SerialItem', 'LabelPrintJob', 'AiProposal', 'Device'
  ];
BEGIN
  FOREACH tbl IN ARRAY new_tenant_tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_policy ON %I;', tbl);
    EXECUTE format(
      'CREATE POLICY tenant_isolation_policy ON %I USING (
        current_setting(''app.current_tenant_id'', true) IS NULL
        OR current_setting(''app.current_tenant_id'', true) = ''''
        OR "tenantId" = current_setting(''app.current_tenant_id'', true)
      ) WITH CHECK (
        current_setting(''app.current_tenant_id'', true) IS NULL
        OR current_setting(''app.current_tenant_id'', true) = ''''
        OR "tenantId" = current_setting(''app.current_tenant_id'', true)
      );',
      tbl
    );
  END LOOP;
END $$;
