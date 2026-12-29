-- ==============================================================================
-- CUNY SPS Club Social Hub — Stakeholder Expansion Migration
-- Adds: Universal Calendar + Zoom, Club Micro-site fields, Media/Video (.vtt)
-- & Minutes Storage, Admin Support Tickets, and Brightspace-style Forum
-- Preserves: 3-Layer RBAC, existing SECURITY DEFINER helpers, optimistic locking
-- ==============================================================================

-- 1. HELPER: Active Club Member / Advisor / Officer / Admin check
CREATE OR REPLACE FUNCTION public.is_current_user_club_member(target_club_id TEXT)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT auth.role() = 'authenticated'
       AND nullif(trim(coalesce(auth.jwt() ->> 'email', '')), '') IS NOT NULL
       AND (
           public.is_current_user_club_officer_or_admin(target_club_id)
           OR EXISTS (
               SELECT 1
               FROM public.club_memberships AS membership
               WHERE public.current_user_matches_email(membership.email)
                 AND membership.club_id = target_club_id
                 AND lower(coalesce(membership.status, '')) = 'active'
           )
       );
$$;

REVOKE ALL ON FUNCTION public.is_current_user_club_member(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_current_user_club_member(TEXT) TO authenticated;

-- 2. CLUBS MICRO-SITE FIELDS & OFFICER UPDATE POLICY
ALTER TABLE public.clubs
    ADD COLUMN IF NOT EXISTS tagline TEXT,
    ADD COLUMN IF NOT EXISTS meeting_schedule TEXT,
    ADD COLUMN IF NOT EXISTS contact_email TEXT,
    ADD COLUMN IF NOT EXISTS logo_url TEXT,
    ADD COLUMN IF NOT EXISTS accent_color TEXT DEFAULT '#0033A1',
    ADD COLUMN IF NOT EXISTS instagram_url TEXT;

GRANT UPDATE (
    name, description, faculty_advisor, instagram_handle, instagram_url,
    discord_url, website_url, tagline, meeting_schedule, contact_email,
    logo_url, accent_color, updated_at
) ON public.clubs TO authenticated;

DROP POLICY IF EXISTS "Clubs updatable by assigned officers and admins" ON public.clubs;
CREATE POLICY "Clubs updatable by assigned officers and admins" ON public.clubs
    FOR UPDATE TO authenticated
    USING (public.is_current_user_club_officer_or_admin(id))
    WITH CHECK (public.is_current_user_club_officer_or_admin(id));

-- 3. UNIVERSAL CALENDAR EVENTS (with native Zoom integration)
CREATE TABLE IF NOT EXISTS public.club_events (
    id TEXT PRIMARY KEY,
    club_id TEXT NOT NULL REFERENCES public.clubs(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT,
    event_date DATE NOT NULL,
    start_time TEXT NOT NULL,
    format TEXT NOT NULL DEFAULT 'Virtual' CHECK (format IN ('Virtual', 'In-Person', 'Hybrid')),
    location TEXT NOT NULL,
    zoom_url TEXT,
    zoom_passcode TEXT,
    external_url TEXT,
    source TEXT NOT NULL DEFAULT 'hub' CHECK (source IN ('hub', 'openlab_ical')),
    is_public BOOLEAN NOT NULL DEFAULT TRUE,
    approval_status TEXT NOT NULL DEFAULT 'Approved' CHECK (
        approval_status IN ('Approved', 'Pending Student Life Review', 'Declined')
    ),
    created_by TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_club_events_club_date ON public.club_events(club_id, event_date);
CREATE INDEX IF NOT EXISTS idx_club_events_date ON public.club_events(event_date);

ALTER TABLE public.club_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.club_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.club_events TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.club_events TO authenticated;

DROP POLICY IF EXISTS "Public or member-scoped club events are viewable" ON public.club_events;
CREATE POLICY "Public or member-scoped club events are viewable" ON public.club_events
    FOR SELECT
    USING (
        (is_public IS TRUE AND approval_status = 'Approved')
        OR public.is_current_user_club_member(club_id)
    );

DROP POLICY IF EXISTS "Club officers and admins can manage events" ON public.club_events;
CREATE POLICY "Club officers and admins can manage events" ON public.club_events
    FOR ALL TO authenticated
    USING (public.is_current_user_club_officer_or_admin(club_id))
    WITH CHECK (public.is_current_user_club_officer_or_admin(club_id));

-- 4. CLUB MEDIA (Videos with .vtt captions + Photo Galleries + Flyers)
CREATE TABLE IF NOT EXISTS public.club_media (
    id TEXT PRIMARY KEY,
    club_id TEXT NOT NULL REFERENCES public.clubs(id) ON DELETE CASCADE,
    media_type TEXT NOT NULL CHECK (media_type IN ('video', 'photo', 'flyer', 'training_video')),
    title TEXT NOT NULL,
    description TEXT,
    alt_text TEXT NOT NULL CHECK (length(trim(alt_text)) > 0),
    storage_path TEXT,
    external_url TEXT,
    caption_vtt_path TEXT,
    album_name TEXT,
    event_id TEXT REFERENCES public.club_events(id) ON DELETE SET NULL,
    uploaded_by TEXT NOT NULL,
    is_public BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT club_media_source_check CHECK (storage_path IS NOT NULL OR external_url IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_club_media_club_type ON public.club_media(club_id, media_type);

ALTER TABLE public.club_media ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.club_media FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.club_media TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.club_media TO authenticated;

DROP POLICY IF EXISTS "Club media viewable by public or club members" ON public.club_media;
CREATE POLICY "Club media viewable by public or club members" ON public.club_media
    FOR SELECT
    USING (
        is_public IS TRUE
        OR public.is_current_user_club_member(club_id)
    );

DROP POLICY IF EXISTS "Club officers and admins can manage media" ON public.club_media;
CREATE POLICY "Club officers and admins can manage media" ON public.club_media
    FOR ALL TO authenticated
    USING (public.is_current_user_club_officer_or_admin(club_id))
    WITH CHECK (public.is_current_user_club_officer_or_admin(club_id));

-- 5. CLUB DOCUMENTS & MEETING MINUTES
CREATE TABLE IF NOT EXISTS public.club_documents (
    id TEXT PRIMARY KEY,
    club_id TEXT NOT NULL REFERENCES public.clubs(id) ON DELETE CASCADE,
    doc_type TEXT NOT NULL CHECK (doc_type IN ('minutes', 'agenda', 'constitution', 'flyer', 'other')),
    title TEXT NOT NULL,
    meeting_date DATE,
    storage_path TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    file_size_bytes BIGINT,
    visibility TEXT NOT NULL DEFAULT 'members' CHECK (visibility IN ('public', 'members', 'officers')),
    uploaded_by TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_club_documents_club_type ON public.club_documents(club_id, doc_type);

ALTER TABLE public.club_documents ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.club_documents FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.club_documents TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.club_documents TO authenticated;

DROP POLICY IF EXISTS "Club documents viewable by visibility tier" ON public.club_documents;
CREATE POLICY "Club documents viewable by visibility tier" ON public.club_documents
    FOR SELECT
    USING (
        visibility = 'public'
        OR (visibility = 'members' AND public.is_current_user_club_member(club_id))
        OR (visibility = 'officers' AND public.is_current_user_club_officer_or_admin(club_id))
    );

DROP POLICY IF EXISTS "Club officers and admins can manage documents" ON public.club_documents;
CREATE POLICY "Club officers and admins can manage documents" ON public.club_documents
    FOR ALL TO authenticated
    USING (public.is_current_user_club_officer_or_admin(club_id))
    WITH CHECK (public.is_current_user_club_officer_or_admin(club_id));

-- 6. ADMIN SUPPORT TICKETS & TASK DASHBOARD (Team Call #5 Action Item #23)
CREATE TABLE IF NOT EXISTS public.support_tickets (
    id TEXT PRIMARY KEY,
    club_id TEXT REFERENCES public.clubs(id) ON DELETE SET NULL,
    requester_name TEXT NOT NULL,
    requester_email TEXT NOT NULL,
    assigned_admin_email TEXT,
    category TEXT NOT NULL CHECK (
        category IN ('Event Approval', 'Zoom Request', 'Budget & Reimbursement', 'Roster & Access', 'General Question')
    ),
    subject TEXT NOT NULL,
    description TEXT NOT NULL,
    priority TEXT NOT NULL DEFAULT 'Normal' CHECK (priority IN ('Low', 'Normal', 'High')),
    status TEXT NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'In Progress', 'Resolved', 'Closed')),
    admin_notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_support_tickets_status ON public.support_tickets(status);
CREATE INDEX IF NOT EXISTS idx_support_tickets_club ON public.support_tickets(club_id);

ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.support_tickets FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.support_tickets TO authenticated;

DROP POLICY IF EXISTS "Tickets viewable by requester, club officers, and admins" ON public.support_tickets;
CREATE POLICY "Tickets viewable by requester, club officers, and admins" ON public.support_tickets
    FOR SELECT TO authenticated
    USING (
        public.current_user_matches_email(requester_email)
        OR public.is_platform_admin()
        OR (club_id IS NOT NULL AND public.is_current_user_club_officer_or_admin(club_id))
    );

DROP POLICY IF EXISTS "Authenticated users can submit their own tickets" ON public.support_tickets;
CREATE POLICY "Authenticated users can submit their own tickets" ON public.support_tickets
    FOR INSERT TO authenticated
    WITH CHECK (
        status = 'Open'
        AND public.current_user_matches_email(requester_email)
    );

DROP POLICY IF EXISTS "Admins can update tickets" ON public.support_tickets;
CREATE POLICY "Admins can update tickets" ON public.support_tickets
    FOR UPDATE TO authenticated
    USING (public.is_platform_admin())
    WITH CHECK (public.is_platform_admin());

-- 7. BRIGHTSPACE-STYLE DISCUSSION FORUM (Club-scoped or Campus-wide)
CREATE TABLE IF NOT EXISTS public.forum_threads (
    id TEXT PRIMARY KEY,
    club_id TEXT REFERENCES public.clubs(id) ON DELETE CASCADE,
    category TEXT NOT NULL DEFAULT 'Discussion' CHECK (
        category IN ('Question', 'Discussion', 'Resource Share', 'Event Ideas')
    ),
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    author_name TEXT NOT NULL,
    author_email TEXT NOT NULL,
    is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
    is_locked BOOLEAN NOT NULL DEFAULT FALSE,
    is_resolved BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.forum_replies (
    id TEXT PRIMARY KEY,
    thread_id TEXT NOT NULL REFERENCES public.forum_threads(id) ON DELETE CASCADE,
    parent_reply_id TEXT REFERENCES public.forum_replies(id) ON DELETE CASCADE,
    body TEXT NOT NULL,
    author_name TEXT NOT NULL,
    author_email TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_forum_threads_club ON public.forum_threads(club_id, is_pinned DESC, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_forum_replies_thread ON public.forum_replies(thread_id, created_at ASC);

ALTER TABLE public.forum_threads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.forum_replies ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.forum_threads, public.forum_replies FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.forum_threads TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.forum_replies TO authenticated;

DROP POLICY IF EXISTS "Forum threads viewable by authenticated members" ON public.forum_threads;
CREATE POLICY "Forum threads viewable by authenticated members" ON public.forum_threads
    FOR SELECT TO authenticated
    USING (
        club_id IS NULL
        OR public.is_current_user_club_member(club_id)
    );

DROP POLICY IF EXISTS "Authenticated members can create forum threads" ON public.forum_threads;
CREATE POLICY "Authenticated members can create forum threads" ON public.forum_threads
    FOR INSERT TO authenticated
    WITH CHECK (
        public.current_user_matches_email(author_email)
        AND is_pinned IS FALSE
        AND is_locked IS FALSE
        AND (club_id IS NULL OR public.is_current_user_club_member(club_id))
    );

DROP POLICY IF EXISTS "Authors, club officers, and admins can update forum threads" ON public.forum_threads;
CREATE POLICY "Authors, club officers, and admins can update forum threads" ON public.forum_threads
    FOR UPDATE TO authenticated
    USING (
        public.current_user_matches_email(author_email)
        OR public.is_platform_admin()
        OR (club_id IS NOT NULL AND public.is_current_user_club_officer_or_admin(club_id))
    );

DROP POLICY IF EXISTS "Authors, club officers, and admins can delete forum threads" ON public.forum_threads;
CREATE POLICY "Authors, club officers, and admins can delete forum threads" ON public.forum_threads
    FOR DELETE TO authenticated
    USING (
        public.current_user_matches_email(author_email)
        OR public.is_platform_admin()
        OR (club_id IS NOT NULL AND public.is_current_user_club_officer_or_admin(club_id))
    );

DROP POLICY IF EXISTS "Forum replies viewable when parent thread is viewable" ON public.forum_replies;
CREATE POLICY "Forum replies viewable when parent thread is viewable" ON public.forum_replies
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.forum_threads t
            WHERE t.id = thread_id
              AND (t.club_id IS NULL OR public.is_current_user_club_member(t.club_id))
        )
    );

DROP POLICY IF EXISTS "Authenticated members can reply to unlocked threads" ON public.forum_replies;
CREATE POLICY "Authenticated members can reply to unlocked threads" ON public.forum_replies
    FOR INSERT TO authenticated
    WITH CHECK (
        public.current_user_matches_email(author_email)
        AND EXISTS (
            SELECT 1 FROM public.forum_threads t
            WHERE t.id = thread_id
              AND t.is_locked IS FALSE
              AND (t.club_id IS NULL OR public.is_current_user_club_member(t.club_id))
        )
    );

DROP POLICY IF EXISTS "Authors, club officers, and admins can delete forum replies" ON public.forum_replies;
CREATE POLICY "Authors, club officers, and admins can delete forum replies" ON public.forum_replies
    FOR DELETE TO authenticated
    USING (
        public.current_user_matches_email(author_email)
        OR public.is_platform_admin()
        OR EXISTS (
            SELECT 1 FROM public.forum_threads t
            WHERE t.id = thread_id
              AND t.club_id IS NOT NULL
              AND public.is_current_user_club_officer_or_admin(t.club_id)
        )
    );

-- 8. SUPABASE STORAGE BUCKETS & RLS POLICIES
-- Path convention: {club_id}/{filename} so (storage.foldername(name))[1] = club_id
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
    (
        'club-media',
        'club-media',
        TRUE,
        52428800, -- 50 MB cap for free-tier safety
        ARRAY['video/mp4', 'video/webm', 'text/vtt', 'image/jpeg', 'image/png', 'image/webp']
    ),
    (
        'club-documents',
        'club-documents',
        FALSE, -- Private bucket; accessed via signed URLs
        26214400, -- 25 MB cap
        ARRAY[
            'application/pdf',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'text/markdown',
            'text/plain'
        ]
    )
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public read for club-media" ON storage.objects;
CREATE POLICY "Public read for club-media" ON storage.objects
    FOR SELECT
    USING (bucket_id = 'club-media');

DROP POLICY IF EXISTS "Club officers can upload/manage club-media" ON storage.objects;
CREATE POLICY "Club officers can upload/manage club-media" ON storage.objects
    FOR ALL TO authenticated
    USING (
        bucket_id = 'club-media'
        AND public.is_current_user_club_officer_or_admin((storage.foldername(name))[1])
    )
    WITH CHECK (
        bucket_id = 'club-media'
        AND public.is_current_user_club_officer_or_admin((storage.foldername(name))[1])
    );

DROP POLICY IF EXISTS "Members and advisors can read club-documents" ON storage.objects;
CREATE POLICY "Members and advisors can read club-documents" ON storage.objects
    FOR SELECT TO authenticated
    USING (
        bucket_id = 'club-documents'
        AND public.is_current_user_club_member((storage.foldername(name))[1])
    );

DROP POLICY IF EXISTS "Club officers can upload/manage club-documents" ON storage.objects;
CREATE POLICY "Club officers can upload/manage club-documents" ON storage.objects
    FOR ALL TO authenticated
    USING (
        bucket_id = 'club-documents'
        AND public.is_current_user_club_officer_or_admin((storage.foldername(name))[1])
    )
    WITH CHECK (
        bucket_id = 'club-documents'
        AND public.is_current_user_club_officer_or_admin((storage.foldername(name))[1])
    );
