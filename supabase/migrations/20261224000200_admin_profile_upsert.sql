-- ==============================================================================
-- Migration: Allow Platform Admins to Insert & Update Profiles (CSV Roster Sync)
-- ==============================================================================
GRANT INSERT, UPDATE ON TABLE public.profiles TO authenticated;

DROP POLICY IF EXISTS "Profiles insertable by platform admins" ON public.profiles;
CREATE POLICY "Profiles insertable by platform admins" ON public.profiles
    FOR INSERT TO authenticated
    WITH CHECK (public.is_platform_admin());

DROP POLICY IF EXISTS "Profiles updatable by platform admins" ON public.profiles;
CREATE POLICY "Profiles updatable by platform admins" ON public.profiles
    FOR UPDATE TO authenticated
    USING (public.is_platform_admin())
    WITH CHECK (public.is_platform_admin());
