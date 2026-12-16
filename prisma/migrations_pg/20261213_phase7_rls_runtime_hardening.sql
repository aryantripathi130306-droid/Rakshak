-- ─────────────────────────────────────────────────────────────────────────────
-- prisma/migrations_pg/20261213_phase7_rls_runtime_hardening.sql
-- Rakshak v3.0 — Phase 7 PostgreSQL RLS Runtime Enforcement & Timestamp Fix
--
-- 1. Fixes UTC vs TIMESTAMPTZ comparison bug in set_authenticated_tenant_context
--    ("expiresAt" > (NOW() AT TIME ZONE 'UTC')).
-- 2. Allows SYS_ADMIN/ADMIN with null departmentId to establish admin context
--    after strict Officer + OfficerSession validation.
-- 3. Drops obsolete 2-argument set_authenticated_tenant_context(TEXT, TEXT) overload.
-- 4. Updates Case, Evidence, and AuditLog RLS SELECT policies so rakshak_app_user
--    honors active AccessGrants and department-scoped AuditLog reads.
-- ─────────────────────────────────────────────────────────────────────────────

BEGIN;

-- 1. Drop obsolete 2-argument unauthenticated overload
DROP FUNCTION IF EXISTS set_authenticated_tenant_context(TEXT, TEXT);

-- 2. Fix 3-argument Tenant Context Setter (UTC-safe expiry + admin null-dept support)
CREATE OR REPLACE FUNCTION set_authenticated_tenant_context(
    p_officer_id TEXT,
    p_department_id TEXT,
    p_session_token TEXT
) RETURNS VOID AS $$
DECLARE
    v_assigned_dept TEXT;
    v_status TEXT;
    v_role TEXT;
    v_is_admin BOOLEAN := FALSE;
    v_session_valid BOOLEAN := FALSE;
    v_effective_dept TEXT;
BEGIN
    IF p_officer_id IS NULL OR length(trim(p_officer_id)) = 0 THEN
        RAISE EXCEPTION 'Access Denied: Officer identity required';
    END IF;

    SELECT "departmentId", "status", "role" INTO v_assigned_dept, v_status, v_role
    FROM public."Officer"
    WHERE "id" = trim(p_officer_id);

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Access Denied: Officer record not found';
    END IF;

    IF v_status <> 'ACTIVE' THEN
        RAISE EXCEPTION 'Access Denied: Officer account is inactive or suspended';
    END IF;

    IF v_role IN ('SYS_ADMIN', 'ADMIN') THEN
        v_is_admin := TRUE;
    END IF;

    IF v_is_admin THEN
        v_effective_dept := COALESCE(NULLIF(trim(v_assigned_dept), ''), NULLIF(trim(p_department_id), ''), '*');
    ELSE
        IF p_department_id IS NULL OR v_assigned_dept IS NULL OR v_assigned_dept <> trim(p_department_id) THEN
            RAISE EXCEPTION 'Access Denied: Officer does not belong to specified department';
        END IF;
        v_effective_dept := trim(p_department_id);
    END IF;

    -- Validate OfficerSession using UTC timestamp comparison matching Prisma TIMESTAMP(3)
    v_session_valid := FALSE;
    IF p_session_token IS NOT NULL AND length(trim(p_session_token)) > 0 THEN
        PERFORM 1
        FROM public."OfficerSession"
        WHERE "token" = trim(p_session_token)
          AND "officerId" = trim(p_officer_id)
          AND "revoked" = FALSE
          AND "expiresAt" > (NOW() AT TIME ZONE 'UTC');
        IF FOUND THEN
            v_session_valid := TRUE;
        END IF;
    END IF;

    IF v_session_valid IS NOT TRUE THEN
        RAISE EXCEPTION 'Access Denied: Invalid, expired, or non-existent session token';
    END IF;

    INSERT INTO private_auth.session_context (backend_pid, officer_id, department_id, is_platform_admin, established_at, expires_at)
    VALUES (pg_backend_pid(), trim(p_officer_id), v_effective_dept, v_is_admin, NOW(), NOW() + INTERVAL '1 hour')
    ON CONFLICT (backend_pid) DO UPDATE
    SET officer_id = EXCLUDED.officer_id,
        department_id = EXCLUDED.department_id,
        is_platform_admin = EXCLUDED.is_platform_admin,
        established_at = NOW(),
        expires_at = EXCLUDED.expires_at;

    PERFORM set_config('app.current_department_id', v_effective_dept, true);
    PERFORM set_config('app.is_platform_admin', CASE WHEN v_is_admin THEN 'true' ELSE 'false' END, true);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, private_auth, pg_temp;

GRANT EXECUTE ON FUNCTION set_authenticated_tenant_context(TEXT, TEXT, TEXT) TO rakshak_app_user, rakshak_admin_user;

-- 3. Update Case RLS policy to support active AccessGrants on SELECT while keeping strict home-dept writes
DROP POLICY IF EXISTS "p_case_tenant_isolation" ON "Case";
CREATE POLICY "p_case_tenant_isolation" ON "Case"
  FOR ALL
  TO PUBLIC
  USING (
    (is_verified_platform_admin() = TRUE)
    OR
    (get_verified_department_id() IS NOT NULL AND "departmentId" = get_verified_department_id())
    OR
    (
      get_verified_department_id() IS NOT NULL AND EXISTS (
        SELECT 1 FROM "AccessGrant" ag
        WHERE ag."granteeDepartmentId" = get_verified_department_id()
          AND ag."targetDepartmentId" = "Case"."departmentId"
          AND (ag."targetCaseId" IS NULL OR ag."targetCaseId" = "Case"."id")
          AND ag."status" = 'ACTIVE'
          AND ag."revokedAt" IS NULL
          AND ag."expiresAt" > (NOW() AT TIME ZONE 'UTC')
      )
    )
  )
  WITH CHECK (
    (is_verified_platform_admin() = TRUE)
    OR
    (get_verified_department_id() IS NOT NULL AND "departmentId" = get_verified_department_id())
  );

-- 4. Update Evidence RLS policy to mirror Case read/write boundaries
DROP POLICY IF EXISTS "p_evidence_tenant_isolation" ON "Evidence";
CREATE POLICY "p_evidence_tenant_isolation" ON "Evidence"
  FOR ALL
  TO PUBLIC
  USING (
    (is_verified_platform_admin() = TRUE)
    OR
    EXISTS (
      SELECT 1 FROM "Case" c
      WHERE c.id = "Evidence"."caseId"
    )
  )
  WITH CHECK (
    (is_verified_platform_admin() = TRUE)
    OR
    EXISTS (
      SELECT 1 FROM "Case" c
      WHERE c.id = "Evidence"."caseId"
        AND (
          is_verified_platform_admin() = TRUE
          OR (get_verified_department_id() IS NOT NULL AND c."departmentId" = get_verified_department_id())
        )
    )
  );

-- 5. Update AuditLog SELECT policy to allow verified platform admins and same-department officers
DROP POLICY IF EXISTS p_auditlog_select ON "AuditLog";
CREATE POLICY p_auditlog_select ON "AuditLog"
  FOR SELECT
  TO rakshak_app_user, rakshak_admin_user, rakshak_test_admin
  USING (
    (is_verified_platform_admin() = TRUE)
    OR
    (
      get_verified_department_id() IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM "Officer" o
        WHERE o.id = "AuditLog"."officerId"
          AND o."departmentId" = get_verified_department_id()
      )
    )
  );

COMMIT;
