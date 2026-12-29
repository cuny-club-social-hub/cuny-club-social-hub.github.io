-- Keep the profile directory private. Only portal users need the ticket routing list.
create function public.hub_ticket_admins()
returns table(name text,email text,title text)
language sql stable security definer set search_path='' as $$
 select p.name,p.email,p.title from public.profiles p
 where (p.is_platform_admin or p.role_layer='ADMIN') and
 (exists(select from public.profiles u where public.current_user_matches_email(u.email))
 or exists(select from public.club_memberships m where public.current_user_matches_email(m.email) and lower(m.status)='active'))
 order by p.name
$$;
revoke all on function public.hub_ticket_admins() from public,anon;
grant execute on function public.hub_ticket_admins() to authenticated;

-- Do not grant budget or standing changes to club officers.
create function public.hub_governance(target text, inactive boolean, cap numeric, advisor text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if public.is_platform_admin() is not true then raise exception 'Admin required'; end if;
 update public.clubs set status=case when inactive is null then status when inactive then 'Inactive' else 'Active' end,
 semester_budget_allocated=coalesce(cap,semester_budget_allocated),
 faculty_advisor=coalesce(advisor,faculty_advisor),updated_at=now() where id=target;
 if not found then raise exception 'Unknown club'; end if;
end $$;
revoke all on function public.hub_governance(text,boolean,numeric,text) from public,anon;
grant execute on function public.hub_governance(text,boolean,numeric,text) to authenticated;

-- Guest policies must not call membership functions restricted to authenticated users.
alter policy "Club documents viewable by visibility tier" on public.club_documents to authenticated;
create policy "Guest public documents" on public.club_documents for select to anon using (visibility='public');
alter policy "Club media viewable by public or club members" on public.club_media to authenticated;
create policy "Guest public media" on public.club_media for select to anon using (is_public);
alter policy "Public or member-scoped club events are viewable" on public.club_events to authenticated;
create policy "Guest public events" on public.club_events for select to anon using (is_public and approval_status='Approved');

-- A file may be signed only when the matching document row passes its own RLS.
drop policy "Members and advisors can read club-documents" on storage.objects;
create policy "Read visible club files" on storage.objects for select to anon,authenticated using (
 bucket_id='club-documents' and exists(select from public.club_documents d
 where d.storage_path=objects.name and d.club_id=split_part(objects.name,'/',1))
);
create unique index club_document_path_unique on public.club_documents(storage_path);
alter policy "Club officers and admins can manage documents" on public.club_documents
 with check (public.is_current_user_club_officer_or_admin(club_id) and split_part(storage_path,'/',1)=club_id);

alter table public.forum_threads add column reported boolean not null default false;
alter policy "Authors, club officers, and admins can update forum threads" on public.forum_threads
 using (public.is_platform_admin() or public.is_current_user_club_officer_or_admin(club_id))
 with check (public.is_platform_admin() or public.is_current_user_club_officer_or_admin(club_id));
create function public.hub_report_thread(target text) returns void
language plpgsql security definer set search_path='' as $$
begin
 update public.forum_threads set reported=true where id=target and public.is_current_user_club_member(club_id);
 if not found then raise exception 'Thread unavailable'; end if;
end $$;
revoke all on function public.hub_report_thread(text) from public,anon;
grant execute on function public.hub_report_thread(text) to authenticated;

-- Store only fields deliberately published by officers. Preserve untouched links.
alter table public.clubs add column hub_profile jsonb not null default '{}';
create function public.hub_public_page(target text,details jsonb,instagram text,heading text,schedule text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if public.is_current_user_club_officer_or_admin(target) is not true then raise exception 'Officer required'; end if;
 update public.clubs set hub_profile=hub_profile || details,instagram_url=instagram,
 tagline=coalesce(heading,tagline),meeting_schedule=coalesce(schedule,meeting_schedule),updated_at=now()
 where id=target;
 if not found then raise exception 'Unknown club'; end if;
end $$;
revoke all on function public.hub_public_page(text,jsonb,text,text,text) from public,anon;
grant execute on function public.hub_public_page(text,jsonb,text,text,text) to authenticated;

-- Optional self-check published with a training recording. No student answers stored.
alter table public.club_media add column knowledge_check jsonb;
