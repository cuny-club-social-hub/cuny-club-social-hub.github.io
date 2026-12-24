-- ==============================================================================
-- CUNY SPS Club Social & Student Organization Platform
-- Supabase / PostgreSQL Production Schema & Real-Time Sync Setup
-- ==============================================================================
-- Supports 3-Layer Access Control:
--   Layer 1: Authenticated Club Members (Member Hub, club-scoped forums & RSVPs)
--   Layer 2: Club Leaders / Executives (Scoped to assigned club roster, events, budget & collab requests)
--   Layer 3: Student Association & Platform Admins (Parsh, Anthony - Governance, approvals, CSV reports)
-- ==============================================================================

-- 1. CLUBS CATALOG TABLE
CREATE TABLE IF NOT EXISTS public.clubs (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    short_code TEXT,
    category TEXT NOT NULL,
    description TEXT,
    faculty_advisor TEXT,
    status TEXT DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive', 'Probationary')),
    instagram_handle TEXT,
    discord_url TEXT,
    website_url TEXT,
    semester_budget_allocated NUMERIC(10, 2) DEFAULT 500.00 CHECK (semester_budget_allocated >= 0 AND semester_budget_allocated <= 500.00),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. USERS & PROFILES TABLE
CREATE TABLE IF NOT EXISTS public.profiles (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    role_layer TEXT NOT NULL DEFAULT 'MEMBER' CHECK (role_layer IN ('GUEST', 'MEMBER', 'LEADER', 'ADMIN')),
    title TEXT,
    department_or_major TEXT,
    associated_club_id TEXT REFERENCES public.clubs(id) ON DELETE SET NULL,
    associated_club_ids TEXT[] DEFAULT ARRAY[]::TEXT[],
    is_platform_admin BOOLEAN DEFAULT FALSE,
    avatar_initials TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2B. ADMIN-APPROVED EMAIL ALIASES (e.g. staff email variants without numbers)
CREATE TABLE IF NOT EXISTS public.profile_email_aliases (
    alias_email TEXT PRIMARY KEY,
    profile_id TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    approved_by TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. CLUB MEMBERSHIPS (ROSTER DIRECTORY)
CREATE TABLE IF NOT EXISTS public.club_memberships (
    id TEXT PRIMARY KEY,
    club_id TEXT NOT NULL REFERENCES public.clubs(id) ON DELETE CASCADE,
    club_name TEXT NOT NULL,
    user_id TEXT REFERENCES public.profiles(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    major TEXT,
    role TEXT NOT NULL CHECK (role IN (
        'President / Co-Chair',
        'Vice President',
        'Treasurer',
        'Secretary',
        'Social Media Lead',
        'Active Member',
        'Member',
        'Faculty Advisor'
    )),
    joined_date DATE DEFAULT CURRENT_DATE,
    status TEXT DEFAULT 'Active' CHECK (status IN ('Active', 'Alumni', 'Pending', 'Inactive')),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.club_memberships
    DROP CONSTRAINT IF EXISTS club_memberships_status_check;
ALTER TABLE public.club_memberships
    ADD CONSTRAINT club_memberships_status_check
    CHECK (status IN ('Active', 'Alumni', 'Pending', 'Inactive'));

-- 4. STUDENT JOIN CLUB REQUESTS (Layer 1 -> Layer 2/3)
CREATE TABLE IF NOT EXISTS public.join_requests (
    id TEXT PRIMARY KEY,
    club_id TEXT NOT NULL REFERENCES public.clubs(id) ON DELETE CASCADE,
    club_name TEXT NOT NULL,
    student_name TEXT NOT NULL,
    student_email TEXT NOT NULL,
    major TEXT NOT NULL,
    interest_reason TEXT NOT NULL,
    submitted_at TIMESTAMPTZ DEFAULT NOW(),
    status TEXT DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected')),
    reviewed_by TEXT,
    reviewed_at TIMESTAMPTZ
);

-- 5. CLUB BUDGET REQUESTS (Layer 2 -> Layer 3, $500 Semester Cap)
CREATE TABLE IF NOT EXISTS public.budget_requests (
    id TEXT PRIMARY KEY,
    club_id TEXT NOT NULL REFERENCES public.clubs(id) ON DELETE CASCADE,
    club_name TEXT NOT NULL,
    submitted_by TEXT NOT NULL,
    submitter_email TEXT NOT NULL,
    title TEXT NOT NULL,
    amount NUMERIC(10, 2) NOT NULL CHECK (amount > 0 AND amount <= 500.00),
    category TEXT NOT NULL CHECK (category IN (
        'Event Supplies & Refreshments',
        'Guest Speaker Honorarium',
        'Software & Compute Licenses',
        'Marketing & Merchandise',
        'Conference & Competition Travel'
    )),
    justification TEXT NOT NULL,
    intended_event_date DATE,
    submitted_at TIMESTAMPTZ DEFAULT NOW(),
    status TEXT DEFAULT 'Submitted' CHECK (status IN ('Submitted', 'Under Review', 'Approved', 'Rejected')),
    admin_decision_notes TEXT,
    reviewed_by TEXT,
    reviewed_at TIMESTAMPTZ
);

-- 6. CROSS-CLUB COLLABORATION REQUESTS (Club -> Club)
CREATE TABLE IF NOT EXISTS public.collaboration_requests (
    id TEXT PRIMARY KEY,
    initiating_club_id TEXT NOT NULL REFERENCES public.clubs(id) ON DELETE CASCADE,
    initiating_club_name TEXT NOT NULL,
    target_club_id TEXT NOT NULL REFERENCES public.clubs(id) ON DELETE CASCADE,
    target_club_name TEXT NOT NULL,
    submitted_by TEXT NOT NULL,
    submitter_email TEXT NOT NULL,
    event_title TEXT NOT NULL,
    proposed_date DATE NOT NULL,
    proposed_format TEXT DEFAULT 'Hybrid' CHECK (proposed_format IN (
        'Virtual (Zoom)',
        'In-Person (Manhattan Campus)',
        'Hybrid'
    )),
    pitch_description TEXT NOT NULL,
    expected_attendees INTEGER DEFAULT 30,
    submitted_at TIMESTAMPTZ DEFAULT NOW(),
    status TEXT DEFAULT 'Pending' CHECK (status IN ('Pending', 'Accepted', 'Declined')),
    response_notes TEXT,
    responded_by TEXT,
    responded_at TIMESTAMPTZ
);

-- 7. INDEXES FOR PERFORMANCE
CREATE INDEX IF NOT EXISTS idx_profile_email_aliases_profile ON public.profile_email_aliases(profile_id);
CREATE INDEX IF NOT EXISTS idx_memberships_club ON public.club_memberships(club_id);
CREATE INDEX IF NOT EXISTS idx_memberships_email ON public.club_memberships(email);
CREATE INDEX IF NOT EXISTS idx_join_requests_club ON public.join_requests(club_id);
CREATE INDEX IF NOT EXISTS idx_join_requests_status ON public.join_requests(status);
CREATE INDEX IF NOT EXISTS idx_budget_requests_club ON public.budget_requests(club_id);
CREATE INDEX IF NOT EXISTS idx_budget_requests_status ON public.budget_requests(status);
CREATE INDEX IF NOT EXISTS idx_collab_initiating ON public.collaboration_requests(initiating_club_id);
CREATE INDEX IF NOT EXISTS idx_collab_target ON public.collaboration_requests(target_club_id);

-- Canonicalizes the 3 interchangeable CUNY student email domains (@login.cuny.edu,
-- @cuny.edu, @stu-mail.sps.cuny.edu) to a single canonical key while preserving other domains.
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

-- Returns true if target_email belongs to the authenticated user either via canonical
-- CUNY student domain normalization or via an admin-approved row in profile_email_aliases.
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

-- SECURITY DEFINER helpers read trusted role metadata without recursive RLS checks.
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

REVOKE ALL ON FUNCTION public.is_current_user_platform_admin() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_current_user_club_leader(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_current_user_platform_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_current_user_club_leader(TEXT) TO authenticated;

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

REVOKE ALL ON FUNCTION public.is_platform_admin() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_current_user_club_officer_or_admin(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_platform_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_current_user_club_officer_or_admin(TEXT) TO authenticated;

-- 8. ROW LEVEL SECURITY (RLS) POLICIES
ALTER TABLE public.clubs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profile_email_aliases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.club_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.join_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.budget_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collaboration_requests ENABLE ROW LEVEL SECURITY;

-- Defense in depth: remove table privileges before assigning the minimum required by the policies below.
REVOKE ALL ON TABLE
    public.profiles,
    public.profile_email_aliases,
    public.club_memberships,
    public.join_requests
FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE ON TABLE public.profiles TO authenticated;
GRANT SELECT, INSERT, DELETE ON TABLE public.profile_email_aliases TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.club_memberships TO authenticated;
GRANT INSERT ON TABLE public.join_requests TO anon, authenticated;
GRANT SELECT ON TABLE public.join_requests TO authenticated;

-- Clubs catalog
DROP POLICY IF EXISTS "Clubs are viewable by everyone" ON public.clubs;
CREATE POLICY "Clubs are viewable by everyone" ON public.clubs
    FOR SELECT USING (true);

-- Profiles
DROP POLICY IF EXISTS "Profiles are viewable by everyone" ON public.profiles;
DROP POLICY IF EXISTS "Profiles are viewable by authenticated users" ON public.profiles;
DROP POLICY IF EXISTS "Profiles are viewable by owners and platform admins" ON public.profiles;
CREATE POLICY "Profiles are viewable by owners and platform admins" ON public.profiles
    FOR SELECT TO authenticated
    USING (
        public.current_user_matches_email(email)
        OR public.is_current_user_platform_admin()
    );

DROP POLICY IF EXISTS "Profiles insertable by platform admins" ON public.profiles;
CREATE POLICY "Profiles insertable by platform admins" ON public.profiles
    FOR INSERT TO authenticated
    WITH CHECK (public.is_platform_admin());

DROP POLICY IF EXISTS "Profiles updatable by platform admins" ON public.profiles;
CREATE POLICY "Profiles updatable by platform admins" ON public.profiles
    FOR UPDATE TO authenticated
    USING (public.is_platform_admin())
    WITH CHECK (public.is_platform_admin());

-- Profile Email Aliases (admin/system managed only)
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

-- Club Memberships (Read, Insert, Update, Delete for roster management)
DROP POLICY IF EXISTS "Memberships are viewable by everyone" ON public.club_memberships;
DROP POLICY IF EXISTS "Memberships are viewable by authenticated users" ON public.club_memberships;
DROP POLICY IF EXISTS "Memberships are viewable by members, assigned leaders, and admins" ON public.club_memberships;
CREATE POLICY "Memberships are viewable by members, assigned leaders, and admins" ON public.club_memberships
    FOR SELECT TO authenticated
    USING (
        public.current_user_matches_email(email)
        OR public.is_current_user_platform_admin()
        OR public.is_current_user_club_leader(club_id)
    );

DROP POLICY IF EXISTS "Memberships can be inserted" ON public.club_memberships;
DROP POLICY IF EXISTS "Memberships can be updated" ON public.club_memberships;
CREATE POLICY "Memberships can be inserted" ON public.club_memberships
    FOR INSERT TO authenticated
    WITH CHECK (public.is_current_user_club_officer_or_admin(club_id));

CREATE POLICY "Memberships can be updated" ON public.club_memberships
    FOR UPDATE TO authenticated
    USING (public.is_current_user_club_officer_or_admin(club_id))
    WITH CHECK (public.is_current_user_club_officer_or_admin(club_id));

DROP POLICY IF EXISTS "Memberships can be deleted" ON public.club_memberships;
CREATE POLICY "Memberships can be deleted" ON public.club_memberships
    FOR DELETE TO authenticated
    USING (public.is_platform_admin());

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
        AND public.current_user_matches_email(student_email)
    );

DROP POLICY IF EXISTS "Join requests viewable by all" ON public.join_requests;
DROP POLICY IF EXISTS "Join requests viewable by applicants, assigned officers, and admins" ON public.join_requests;
CREATE POLICY "Join requests viewable by applicants, assigned officers, and admins" ON public.join_requests
    FOR SELECT TO authenticated
    USING (
        public.current_user_matches_email(student_email)
        OR public.is_current_user_club_officer_or_admin(club_id)
    );

DROP POLICY IF EXISTS "Join requests updatable by leaders and admins" ON public.join_requests;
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
            WHERE m.club_id = NEW.club_id
              AND public.normalize_cuny_email(m.email) = public.normalize_cuny_email(NEW.student_email)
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

-- Budget Requests
REVOKE UPDATE ON public.budget_requests FROM PUBLIC, anon, authenticated;
GRANT UPDATE (amount, status, admin_decision_notes, reviewed_by, reviewed_at)
    ON public.budget_requests TO authenticated;

DROP POLICY IF EXISTS "Budget requests are viewable by everyone" ON public.budget_requests;
DROP POLICY IF EXISTS "Budget requests viewable by assigned officers and admins" ON public.budget_requests;
CREATE POLICY "Budget requests viewable by assigned officers and admins" ON public.budget_requests
    FOR SELECT TO authenticated
    USING (
        public.is_platform_admin()
        OR public.is_current_user_club_officer_or_admin(club_id)
    );

DROP POLICY IF EXISTS "Anyone can submit a budget request" ON public.budget_requests;
CREATE POLICY "Anyone can submit a budget request" ON public.budget_requests
    FOR INSERT TO anon, authenticated
    WITH CHECK (
        status = 'Submitted'
        AND admin_decision_notes IS NULL
        AND reviewed_by IS NULL
        AND reviewed_at IS NULL
    );

DROP POLICY IF EXISTS "Budget requests can be updated by admins" ON public.budget_requests;
DROP POLICY IF EXISTS "Budget requests can be reviewed by platform admins" ON public.budget_requests;
CREATE POLICY "Budget requests can be reviewed by platform admins" ON public.budget_requests
    FOR UPDATE TO authenticated
    USING (public.is_platform_admin())
    WITH CHECK (
        public.is_platform_admin()
        AND status IN ('Under Review', 'Approved', 'Rejected')
    );

-- Collaboration Requests
REVOKE UPDATE ON public.collaboration_requests FROM PUBLIC, anon, authenticated;
GRANT UPDATE (status, response_notes, responded_by, responded_at)
    ON public.collaboration_requests TO authenticated;

DROP POLICY IF EXISTS "Collab requests viewable by everyone" ON public.collaboration_requests;
DROP POLICY IF EXISTS "Collab requests viewable by participating club officers and admins" ON public.collaboration_requests;
CREATE POLICY "Collab requests viewable by participating club officers and admins" ON public.collaboration_requests
    FOR SELECT TO authenticated
    USING (
        public.is_platform_admin()
        OR public.is_current_user_club_officer_or_admin(initiating_club_id)
        OR public.is_current_user_club_officer_or_admin(target_club_id)
    );

DROP POLICY IF EXISTS "Anyone can submit a collab request" ON public.collaboration_requests;
CREATE POLICY "Anyone can submit a collab request" ON public.collaboration_requests
    FOR INSERT TO anon, authenticated
    WITH CHECK (
        status = 'Pending'
        AND response_notes IS NULL
        AND responded_by IS NULL
        AND responded_at IS NULL
    );

DROP POLICY IF EXISTS "Collab requests can be updated" ON public.collaboration_requests;
DROP POLICY IF EXISTS "Collab requests can be reviewed by target club officers and admins" ON public.collaboration_requests;
CREATE POLICY "Collab requests can be reviewed by target club officers and admins" ON public.collaboration_requests
    FOR UPDATE TO authenticated
    USING (public.is_current_user_club_officer_or_admin(target_club_id))
    WITH CHECK (
        public.is_current_user_club_officer_or_admin(target_club_id)
        AND status IN ('Accepted', 'Declined')
    );

-- 9. REAL-TIME SUBSCRIPTIONS (Cross-Device Live Sync)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND tablename = 'join_requests'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.join_requests;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND tablename = 'budget_requests'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.budget_requests;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND tablename = 'collaboration_requests'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.collaboration_requests;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND tablename = 'club_memberships'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.club_memberships;
    END IF;
END $$;

-- 10. SEED DATA: ALL 35 RECOGNIZED CUNY SPS CLUBS, PROFILES & VERIFIED EXECUTIVE BOARDS
INSERT INTO public.clubs (id, name, short_code, category, description, faculty_advisor, semester_budget_allocated)
VALUES
    ('club-animal-advocacy', 'Animal Advocacy Club', 'AAC', 'Advocacy & Community', 'Advocating for animal welfare, humane education, ethical stewardship, and compassionate community initiatives across CUNY SPS.', NULL, 500.00),
    ('club-anime', 'Anime Club', 'ANIME', 'Arts, Media & Creative', 'A welcoming, inclusive community where CUNY SPS students connect over anime, manga, watch parties, and creative fandom discussions.', NULL, 500.00),
    ('club-ai', 'Artificial Intelligence Club', 'AI-CLUB', 'Academic & Technology', 'Student-led organization dedicated to helping CUNY SPS students of all backgrounds explore artificial intelligence, hands-on technical projects, and ethical innovation.', NULL, 500.00),
    ('club-arts-crafts', 'Arts and Crafts Club', 'CRAFTS', 'Arts, Media & Creative', 'Creative community for DIY workshops, sketching, fiber arts, digital illustration, and stress-relief craft socials.', NULL, 500.00),
    ('club-bsu', 'Black Student Union', 'BSU', 'Identity, Faith & Cultural', 'Empowering Black and African diaspora students at CUNY SPS through leadership development, cultural celebration, mentorship, and advocacy.', NULL, 500.00),
    ('club-book', 'Book Club', 'BOOK', 'Arts, Media & Creative', 'Monthly virtual and hybrid reading discussions spanning contemporary fiction, memoirs, social sciences, and student recommendations.', NULL, 500.00),
    ('club-christian-fellowship', 'Christian Fellowship Club', 'CFC', 'Identity, Faith & Cultural', 'Fellowship, spiritual reflection, community service, and supportive dialogue welcoming CUNY SPS students of all backgrounds.', NULL, 500.00),
    ('club-creative-writing', 'Creative Writing Club', 'CWC', 'Arts, Media & Creative', 'Peer critique circles, poetry slams, short-story prompts, and literary publishing workshops for aspiring writers.', NULL, 500.00),
    ('club-delta-alpha-pi', 'Delta Alpha Pi Honor Society', 'DAPi', 'Honor Societies', 'International honor society recognizing high-achieving college students with disabilities while advancing leadership and campus accessibility.', NULL, 500.00),
    ('club-disability-access', 'Disability and Access Coalition', 'DAC', 'Advocacy & Community', 'Student advocacy group championing universal design, assistive technology awareness, and inclusive student experiences at CUNY SPS.', NULL, 500.00),
    ('club-film-tv', 'Film & Television Club', 'FILM', 'Arts, Media & Creative', 'Screenings, cinematography breakdowns, screenwriting discussions, and media criticism for cinema and television enthusiasts.', NULL, 500.00),
    ('club-green', 'Green Club', 'GREEN', 'Advocacy & Community', 'Environmental sustainability, climate literacy, urban ecology initiatives, and NYC green-space volunteer events.', NULL, 500.00),
    ('club-hian', 'Health Information and Administration Network (HIAN) Leadership', 'HIAN', 'Academic & Professional', 'Professional network connecting Health Information Management and Health Services Administration students with healthcare leaders.', NULL, 500.00),
    ('club-human-relations-soc', 'Human Relations and Sociology Club', 'HRSC', 'Academic & Professional', 'Exploring organizational dynamics, social research, workplace equity, and community sociology through panels and peer exchange.', NULL, 500.00),
    ('club-jsu', 'Jewish Student Union', 'JSU', 'Identity, Faith & Cultural', 'Cultural fellowship, holiday celebrations, interfaith dialogue, and supportive student community for Jewish students and allies at CUNY SPS.', NULL, 500.00),
    ('club-latinx', 'Latinx Student Union', 'LSU', 'Identity, Faith & Cultural', 'Celebrating Latinx heritage, academic persistence, cultural programming, and community solidarity across CUNY SPS.', NULL, 500.00),
    ('club-makeup-beauty', 'Makeup and Beauty Club', 'MBC', 'Social & Special Interest', 'Creative expression, skincare education, artistry tutorials, and inclusive beauty industry conversations.', NULL, 500.00),
    ('club-melo', 'Management and Entrepreneur Leadership Organization (MELO)', 'MELO', 'Academic & Professional', 'Business strategy, startup pitch nights, executive leadership workshops, and alumni mentorship for management students.', NULL, 500.00),
    ('club-mental-health', 'Mental Health Club', 'MHC', 'Wellness & Peer Support', 'Destigmatizing mental wellness, mindfulness workshops, and peer support programming tailored for online and adult learners.', NULL, 500.00),
    ('club-museum-studies', 'Museum Studies Club', 'MSC', 'Academic & Professional', 'Curatorial dialogue, museum accessibility, archival preservation, and cultural institution tours across New York City.', NULL, 500.00),
    ('club-msa', 'Muslim Student Association (MSA)', 'MSA', 'Identity, Faith & Cultural', 'CUNY SPS Muslim Student Association fostering spiritual fellowship, cultural dialogue, community service, and inclusive campus events for Muslim students and allies.', NULL, 500.00),
    ('club-neurodiversity', 'Neurodiversity Club', 'NEURO', 'Wellness & Peer Support', 'Peer community celebrating neurodivergent learners through sensory-friendly study spaces, executive-function tools, and advocacy.', NULL, 500.00),
    ('club-parent', 'Parent Club', 'PARENT', 'Advocacy & Community', 'Supporting parenting students and family caregivers at CUNY SPS with peer resource sharing, family-friendly meetups, and advocacy.', NULL, 500.00),
    ('club-photography', 'Photography Club', 'PHOTO', 'Arts, Media & Creative', 'Visual storytelling, photo walks across NYC, lighting critiques, and digital editing workshops for all experience levels.', NULL, 500.00),
    ('club-psychology', 'Psychology Club', 'PSYCH', 'Academic & Professional', 'Academic colloquia, graduate school preparation, behavioral research spotlights, and community mental health initiatives.', NULL, 500.00),
    ('club-retail-therapy', 'Retail Therapy Roundtable Club', 'RTRC', 'Social & Special Interest', 'Exploring consumer trends, merchandising, e-commerce strategy, and personal style in relaxed roundtable conversations.', NULL, 500.00),
    ('club-shrm', 'SHRM Student Chapter', 'SHRM', 'Academic & Professional', 'Society for Human Resource Management student chapter offering HR certification prep, talent strategy panels, and career networking.', NULL, 500.00),
    ('club-sigma-beta-delta', 'Sigma Beta Delta Honor Society', 'SBD', 'Honor Societies', 'International honor society recognizing academic excellence among undergraduate and graduate business, management, and administration students.', NULL, 500.00),
    ('club-social-impact', 'Social Impact & Activism Club', 'SIAC', 'Advocacy & Community', 'Driving civic awareness, housing and disability justice dialogue, environmental advocacy, and changemaker workshops across CUNY.', NULL, 500.00),
    ('club-sasu', 'South Asian Student Union', 'SASU', 'Identity, Faith & Cultural', 'Building community among South Asian students and allies through cultural showcases, chai chats, and peer mentorship.', NULL, 500.00),
    ('club-stock-market', 'Stock Market and Investors Club', 'SMIC', 'Academic & Professional', 'Financial literacy workshops, market analysis discussions, portfolio basics, and investing conversations for CUNY SPS students.', NULL, 500.00),
    ('club-svo', 'Student Veterans Organization', 'SVO', 'Advocacy & Community', 'Peer support, academic transition resources, career advocacy, and camaraderie for military-connected and veteran CUNY SPS students.', NULL, 500.00),
    ('club-study-lounge', 'Study Lounge Club', 'LOUNGE', 'Social & Special Interest', 'Co-working Pomodoro sessions, finals accountability circles, and cross-major peer study meetups for online students.', NULL, 500.00),
    ('club-women-stem', 'Women in STEM Club', 'WSTEM', 'Academic & Technology', 'Advancing women and non-binary scholars in computing, data, health informatics, and quantitative sciences via mentorship and build nights.', NULL, 500.00),
    ('club-youth-studies', 'Youth Studies Club', 'YSC', 'Academic & Professional', 'Connecting Youth Studies and Education scholars around youth advocacy, community programming, and research colloquia.', NULL, 500.00)
ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    short_code = EXCLUDED.short_code,
    category = EXCLUDED.category,
    description = EXCLUDED.description,
    faculty_advisor = EXCLUDED.faculty_advisor,
    semester_budget_allocated = EXCLUDED.semester_budget_allocated;

-- Profiles: Platform Admins & Executive Board Members (placeholder seed data — manage real accounts directly in Supabase)
INSERT INTO public.profiles (id, email, name, role_layer, title, department_or_major, associated_club_id, associated_club_ids, is_platform_admin, avatar_initials)
VALUES
    ('admin-1', 'admin.one@login.cuny.edu', 'Platform Admin One', 'ADMIN', 'Student Association Co-Chair / Platform Admin', 'Student Association Executive Board', NULL, ARRAY[]::TEXT[], TRUE, 'A1'),
    ('admin-2', 'admin.two@login.cuny.edu', 'Platform Admin Two', 'ADMIN', 'Student Life Systems Admin', 'Office of Student Life', NULL, ARRAY[]::TEXT[], TRUE, 'A2'),
    ('usr-leader-1', 'club.president01@login.cuny.edu', 'Club President One', 'LEADER', 'AI Club & MSA President', 'CUNY SPS Student', 'club-ai', ARRAY['club-ai', 'club-msa'], FALSE, 'P1'),
    ('usr-leader-2', 'club.officer02@login.cuny.edu', 'Club Officer Two', 'LEADER', 'AI Club Secretary & MSA Treasurer', 'CUNY SPS Student', 'club-ai', ARRAY['club-ai', 'club-msa'], FALSE, 'O2'),
    ('usr-leader-3', 'club.treasurer03@login.cuny.edu', 'Club Treasurer Three', 'LEADER', 'AI Club Treasurer', 'CUNY SPS Student', 'club-ai', ARRAY['club-ai'], FALSE, 'T3'),
    ('usr-leader-4', 'club.vp04@login.cuny.edu', 'Club Vice President Four', 'LEADER', 'MSA Vice President', 'CUNY SPS Student', 'club-msa', ARRAY['club-msa'], FALSE, 'V4'),
    ('usr-leader-5', 'club.secretary05@login.cuny.edu', 'Club Secretary Five', 'LEADER', 'MSA Secretary', 'CUNY SPS Student', 'club-msa', ARRAY['club-msa'], FALSE, 'S5'),
    ('usr-leader-6', 'club.marketing06@login.cuny.edu', 'Club Marketing Lead Six', 'LEADER', 'MSA Marketing Lead & Social Media Coordinator', 'CUNY SPS Student', 'club-msa', ARRAY['club-msa'], FALSE, 'M6')
ON CONFLICT (email) DO UPDATE SET
    name = EXCLUDED.name,
    role_layer = EXCLUDED.role_layer,
    title = EXCLUDED.title,
    associated_club_id = EXCLUDED.associated_club_id,
    associated_club_ids = EXCLUDED.associated_club_ids,
    is_platform_admin = EXCLUDED.is_platform_admin;

-- Club Memberships: Initial Placeholder Executive & Member Rosters
INSERT INTO public.club_memberships (id, club_id, club_name, name, email, role, status)
VALUES
    ('mem-ai-001', 'club-ai', 'Artificial Intelligence Club', 'Club President One', 'club.president01@login.cuny.edu', 'President / Co-Chair', 'Active'),
    ('mem-ai-002', 'club-ai', 'Artificial Intelligence Club', 'Club Officer Two', 'club.officer02@login.cuny.edu', 'Secretary', 'Active'),
    ('mem-ai-003', 'club-ai', 'Artificial Intelligence Club', 'Club Treasurer Three', 'club.treasurer03@login.cuny.edu', 'Treasurer', 'Active'),
    ('mem-msa-001', 'club-msa', 'Muslim Student Association (MSA)', 'Club President One', 'club.president01@login.cuny.edu', 'President / Co-Chair', 'Active'),
    ('mem-msa-002', 'club-msa', 'Muslim Student Association (MSA)', 'Club Vice President Four', 'club.vp04@login.cuny.edu', 'Vice President', 'Active'),
    ('mem-msa-003', 'club-msa', 'Muslim Student Association (MSA)', 'Club Secretary Five', 'club.secretary05@login.cuny.edu', 'Secretary', 'Active'),
    ('mem-msa-004', 'club-msa', 'Muslim Student Association (MSA)', 'Club Officer Two', 'club.officer02@login.cuny.edu', 'Treasurer', 'Active'),
    ('mem-msa-005', 'club-msa', 'Muslim Student Association (MSA)', 'Club Marketing Lead Six', 'club.marketing06@login.cuny.edu', 'Social Media Lead', 'Active'),
    ('mem-demo-ai-001', 'club-ai', 'Artificial Intelligence Club', 'CUNY Student Member', 'student.member@login.cuny.edu', 'Member', 'Active')
ON CONFLICT (id) DO UPDATE SET
    club_name = EXCLUDED.club_name,
    name = EXCLUDED.name,
    email = EXCLUDED.email,
    role = EXCLUDED.role,
    status = EXCLUDED.status;
