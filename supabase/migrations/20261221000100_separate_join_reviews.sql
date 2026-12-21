-- Join Requests
DROP POLICY IF EXISTS "Anyone can insert a join request" ON public.join_requests;
CREATE POLICY "Anyone can insert a join request" ON public.join_requests
    FOR INSERT TO anon
    WITH CHECK (
        status = 'Pending'
        AND reviewed_by IS NULL
        AND reviewed_at IS NULL
        AND club_id IS NOT NULL
        AND length(trim(coalesce(student_email, ''))) > 3
        AND length(trim(coalesce(student_name, ''))) > 0
    );

DROP POLICY IF EXISTS "Authenticated officers and admins can insert join requests" ON public.join_requests;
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
        AND lower(student_email) = lower(auth.jwt() ->> 'email')
    );

DROP POLICY IF EXISTS "Join requests viewable by all" ON public.join_requests;
DROP POLICY IF EXISTS "Join requests viewable by applicants, assigned officers, and admins" ON public.join_requests;
CREATE POLICY "Join requests viewable by applicants, assigned officers, and admins" ON public.join_requests
    FOR SELECT TO authenticated
    USING (
        lower(student_email) = lower(auth.jwt() ->> 'email')
        OR public.is_current_user_club_officer_or_admin(club_id)
    );

DROP POLICY IF EXISTS "Join requests updatable by leaders and admins" ON public.join_requests;
DROP POLICY IF EXISTS "Join requests updatable by assigned officers and admins" ON public.join_requests;
CREATE POLICY "Join requests updatable by assigned officers and admins" ON public.join_requests
    FOR UPDATE TO authenticated
    USING (
        status = 'Pending'
        AND lower(student_email) <> lower(auth.jwt() ->> 'email')
        AND public.is_current_user_club_officer_or_admin(club_id)
    )
    WITH CHECK (
        status IN ('Approved', 'Rejected')
        AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL
        AND public.is_current_user_club_officer_or_admin(club_id)
    );

-- Reviewers can change only the decision. The database supplies the audit fields.
REVOKE UPDATE ON public.join_requests FROM PUBLIC, anon, authenticated;
REVOKE UPDATE (id, club_id, club_name, student_name, student_email, major, interest_reason,
               submitted_at, status, reviewed_by, reviewed_at)
    ON public.join_requests FROM PUBLIC, anon, authenticated;
GRANT UPDATE (status) ON public.join_requests TO authenticated;

CREATE OR REPLACE FUNCTION public.record_join_decision()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
BEGIN
    NEW.reviewed_at := statement_timestamp();
    NEW.reviewed_by := coalesce(nullif(auth.jwt() ->> 'sub', ''), auth.jwt() ->> 'email');
    IF NEW.status = 'Approved' THEN
        -- A failed roster insert must roll back the decision too.
        INSERT INTO public.club_memberships (id, club_id, club_name, name, email, major, role, status)
        SELECT 'join-' || NEW.id, NEW.club_id, NEW.club_name, NEW.student_name,
               NEW.student_email, NEW.major, 'Active Member', 'Active'
        WHERE NOT EXISTS (
            SELECT 1 FROM public.club_memberships m
            WHERE m.club_id = NEW.club_id AND lower(m.email) = lower(NEW.student_email)
        );
    END IF;
    RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.record_join_decision() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS record_join_decision ON public.join_requests;
CREATE TRIGGER record_join_decision BEFORE UPDATE OF status ON public.join_requests
    FOR EACH ROW WHEN (OLD.status = 'Pending' AND NEW.status IN ('Approved', 'Rejected'))
    EXECUTE FUNCTION public.record_join_decision();
