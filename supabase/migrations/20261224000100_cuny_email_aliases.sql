-- ==============================================================================
-- Migration: CUNY Student Email Normalization & Admin-Approved Email Aliases
-- ==============================================================================
-- 1. Treats @login.cuny.edu, @cuny.edu, and @stu-mail.sps.cuny.edu with the same
--    local-part as the same identity during RLS and role checks.
-- 2. Adds public.profile_email_aliases so platform admins (or the system) can
--    link a second email variation (e.g. staff emails without numbers) to a profile.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.profile_email_aliases (
    alias_email TEXT PRIMARY KEY,
    profile_id TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    approved_by TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profile_email_aliases_profile
    ON public.profile_email_aliases(profile_id);

CREATE OR REPLACE FUNCTION public.normalize_cuny_email(raw_email TEXT)
RETURNS TEXT
LANGUAGE SQL
IMMUTABLE
SET search_path = ''
AS $$
    SELECT CASE
        WHEN raw_email IS NULL OR position('@' IN trim(raw_email)) = 0 THEN lower(trim(coalesce(raw_email, '')))
        WHEN split_part(lower(trim(raw_email)), '@', 2) IN ('login.cuny.edu', 'cuny.edu', 'stu-mail.sps.cuny.edu')
            THEN split_part(lower(trim(raw_email)), '@', 1) || '@login.cuny.edu'
        ELSE lower(trim(raw_email))
    END;
$$;

CREATE OR REPLACE FUNCTION public.current_user_matches_email(target_email TEXT)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    WITH jwt_identity AS (
        SELECT public.normalize_cuny_email(auth.jwt() ->> 'email') AS norm_jwt
    ),
    matched_profiles AS (
        SELECT p.id, p.email
        FROM public.profiles AS p, jwt_identity AS j
        WHERE j.norm_jwt <> ''
          AND (
              public.normalize_cuny_email(p.email) = j.norm_jwt
              OR EXISTS (
                  SELECT 1
                  FROM public.profile_email_aliases AS a
                  WHERE a.profile_id = p.id
                    AND public.normalize_cuny_email(a.alias_email) = j.norm_jwt
              )
          )
    )
    SELECT auth.role() = 'authenticated'
       AND (SELECT norm_jwt FROM jwt_identity) <> ''
       AND (
           public.normalize_cuny_email(target_email) = (SELECT norm_jwt FROM jwt_identity)
           OR EXISTS (
               SELECT 1
               FROM matched_profiles AS mp
               WHERE public.normalize_cuny_email(mp.email) = public.normalize_cuny_email(target_email)
           )
           OR EXISTS (
               SELECT 1
               FROM public.profile_email_aliases AS a
               JOIN matched_profiles AS mp ON mp.id = a.profile_id
               WHERE public.normalize_cuny_email(a.alias_email) = public.normalize_cuny_email(target_email)
           )
       );
$$;

REVOKE ALL ON FUNCTION public.normalize_cuny_email(TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.current_user_matches_email(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.normalize_cuny_email(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_user_matches_email(TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.is_current_user_platform_admin()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.profiles AS profile
        WHERE public.current_user_matches_email(profile.email)
          AND (profile.is_platform_admin IS TRUE OR profile.role_layer = 'ADMIN')
    );
$$;

CREATE OR REPLACE FUNCTION public.is_current_user_club_leader(target_club_id TEXT)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.profiles AS profile
        WHERE public.current_user_matches_email(profile.email)
          AND profile.role_layer = 'LEADER'
          AND (
              profile.associated_club_id = target_club_id
              OR target_club_id = ANY(COALESCE(profile.associated_club_ids, ARRAY[]::TEXT[]))
          )
    );
$$;

CREATE OR REPLACE FUNCTION public.is_platform_admin()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT auth.role() = 'authenticated'
       AND nullif(trim(coalesce(auth.jwt() ->> 'email', '')), '') IS NOT NULL
       AND EXISTS (
           SELECT 1
           FROM public.profiles AS profile
           WHERE public.current_user_matches_email(profile.email)
             AND (profile.is_platform_admin IS TRUE OR upper(coalesce(profile.role_layer, '')) = 'ADMIN')
       );
$$;

CREATE OR REPLACE FUNCTION public.is_current_user_club_officer_or_admin(target_club_id TEXT)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT auth.role() = 'authenticated'
       AND nullif(trim(coalesce(auth.jwt() ->> 'email', '')), '') IS NOT NULL
       AND (
           public.is_platform_admin()
           OR public.is_current_user_club_leader(target_club_id)
           OR EXISTS (
               SELECT 1
               FROM public.club_memberships AS membership
               WHERE public.current_user_matches_email(membership.email)
                 AND membership.club_id = target_club_id
                 AND lower(coalesce(membership.status, '')) = 'active'
                 AND membership.role IN (
                     'President / Co-Chair',
                     'Vice President',
                     'Treasurer',
                     'Secretary',
                     'Social Media Lead',
                     'Faculty Advisor'
                 )
           )
       );
$$;

ALTER TABLE public.profile_email_aliases ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.profile_email_aliases FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON TABLE public.profile_email_aliases TO authenticated;

DROP POLICY IF EXISTS "Email aliases viewable by owners and platform admins" ON public.profile_email_aliases;
CREATE POLICY "Email aliases viewable by owners and platform admins" ON public.profile_email_aliases
    FOR SELECT TO authenticated
    USING (
        public.current_user_matches_email(alias_email)
        OR public.is_platform_admin()
    );

DROP POLICY IF EXISTS "Email aliases insertable by platform admins" ON public.profile_email_aliases;
CREATE POLICY "Email aliases insertable by platform admins" ON public.profile_email_aliases
    FOR INSERT TO authenticated
    WITH CHECK (public.is_platform_admin());

DROP POLICY IF EXISTS "Email aliases deletable by platform admins" ON public.profile_email_aliases;
CREATE POLICY "Email aliases deletable by platform admins" ON public.profile_email_aliases
    FOR DELETE TO authenticated
    USING (public.is_platform_admin());

DROP POLICY IF EXISTS "Profiles are viewable by owners and platform admins" ON public.profiles;
CREATE POLICY "Profiles are viewable by owners and platform admins" ON public.profiles
    FOR SELECT TO authenticated
    USING (
        public.current_user_matches_email(email)
        OR public.is_current_user_platform_admin()
    );

DROP POLICY IF EXISTS "Memberships are viewable by members, assigned leaders, and admins" ON public.club_memberships;
CREATE POLICY "Memberships are viewable by members, assigned leaders, and admins" ON public.club_memberships
    FOR SELECT TO authenticated
    USING (
        public.current_user_matches_email(email)
        OR public.is_current_user_platform_admin()
        OR public.is_current_user_club_leader(club_id)
    );

DROP POLICY IF EXISTS "Applicants submit only their own pending requests" ON public.join_requests;
CREATE POLICY "Applicants submit only their own pending requests" ON public.join_requests
    FOR INSERT TO authenticated
    WITH CHECK (
        status = 'Pending'
        AND reviewed_by IS NULL
        AND reviewed_at IS NULL
        AND club_id IS NOT NULL
        AND length(trim(coalesce(student_email, ''))) > 3
        AND length(trim(coalesce(student_name, ''))) > 0
        AND public.current_user_matches_email(student_email)
    );

DROP POLICY IF EXISTS "Join requests viewable by applicants, assigned officers, and admins" ON public.join_requests;
CREATE POLICY "Join requests viewable by applicants, assigned officers, and admins" ON public.join_requests
    FOR SELECT TO authenticated
    USING (
        public.current_user_matches_email(student_email)
        OR public.is_current_user_club_officer_or_admin(club_id)
    );

DROP POLICY IF EXISTS "Join requests updatable by assigned officers and admins" ON public.join_requests;
CREATE POLICY "Join requests updatable by assigned officers and admins" ON public.join_requests
    FOR UPDATE TO authenticated
    USING (
        status = 'Pending'
        AND NOT public.current_user_matches_email(student_email)
        AND public.is_current_user_club_officer_or_admin(club_id)
    )
    WITH CHECK (
        status IN ('Approved', 'Rejected')
        AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL
        AND public.is_current_user_club_officer_or_admin(club_id)
    );

CREATE OR REPLACE FUNCTION public.record_join_decision()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
BEGIN
    NEW.reviewed_at := statement_timestamp();
    NEW.reviewed_by := coalesce(nullif(auth.jwt() ->> 'sub', ''), auth.jwt() ->> 'email');
    IF NEW.status = 'Approved' THEN
        INSERT INTO public.club_memberships (id, club_id, club_name, name, email, major, role, status)
        SELECT 'join-' || NEW.id, NEW.club_id, NEW.club_name, NEW.student_name,
               NEW.student_email, NEW.major, 'Active Member', 'Active'
        WHERE NOT EXISTS (
            SELECT 1 FROM public.club_memberships m
            WHERE m.club_id = NEW.club_id
              AND public.normalize_cuny_email(m.email) = public.normalize_cuny_email(NEW.student_email)
        );
    END IF;
    RETURN NEW;
END;
$$;
