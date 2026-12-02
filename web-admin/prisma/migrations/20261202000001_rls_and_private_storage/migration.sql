-- Tenant-Level Database Isolation (PostgreSQL Row-Level Security)
-- Application sets `SET LOCAL app.current_tenant_id = '<tenantId>'` or uses service-role Prisma client with explicit tenantId filters.
-- When `app.current_tenant_id` is set to a non-empty value, RLS strictly restricts rows to that tenant.

DO $$
DECLARE
  tbl TEXT;
  tenant_tables TEXT[] := ARRAY[
    'Branch', 'User', 'Product', 'OutboxEvent', 'Sale', 'SaleReturn',
    'Expense', 'Customer', 'UdhaarLedger', 'TenantSupplier', 'PurchaseOrder',
    'SupplierInvoice', 'SupplierPayment', 'RentPayment', 'AuditLog',
    'SupportTicket', 'WhatsAppSession', 'WhatsAppMessageLog'
  ];
BEGIN
  FOREACH tbl IN ARRAY tenant_tables LOOP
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

-- Private Product & Tenant Media Storage Bucket (Supabase Storage)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'storage' AND table_name = 'buckets'
  ) THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES (
      'tenant-media',
      'tenant-media',
      false,
      5242880,
      ARRAY['image/png', 'image/jpeg', 'image/webp', 'application/pdf']
    )
    ON CONFLICT (id) DO UPDATE SET
      public = false,
      file_size_limit = 5242880;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'storage' AND table_name = 'objects'
  ) THEN
    DROP POLICY IF EXISTS "Tenant private media read" ON storage.objects;
    DROP POLICY IF EXISTS "Tenant private media write" ON storage.objects;

    CREATE POLICY "Tenant private media read"
    ON storage.objects FOR SELECT
    TO authenticated
    USING (
      bucket_id = 'tenant-media'
      AND (storage.foldername(name))[1] = 'tenant'
      AND (storage.foldername(name))[2] = COALESCE(auth.jwt() ->> 'tenant_id', '')
    );

    CREATE POLICY "Tenant private media write"
    ON storage.objects FOR INSERT
    TO authenticated
    WITH CHECK (
      bucket_id = 'tenant-media'
      AND (storage.foldername(name))[1] = 'tenant'
      AND (storage.foldername(name))[2] = COALESCE(auth.jwt() ->> 'tenant_id', '')
    );
  END IF;
END $$;
