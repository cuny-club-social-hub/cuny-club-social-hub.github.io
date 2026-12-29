-- One transaction for the two independent sources of portal permissions.
-- Invoker rights keep the existing table privileges and RLS policies in force.
create function public.revoke_roster_access(
  p_action text, p_record_id text, p_email text, p_club_id text
) returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  target public.profiles%rowtype;
  remaining text[];
  identities text[];
  target_admin boolean;
  profile_ids text[];
  changed integer;
begin
  if auth.uid() is null or public.is_platform_admin() is not true then
    raise exception 'Administrator required' using errcode = '42501';
  end if;
  if p_action is null or p_action not in ('member','leader','graduate','admin')
     or (p_action = 'admin') <> (p_club_id is null)
     or nullif(trim(p_email),'') is null
     or public.current_user_matches_email(p_email) then
    raise exception 'Invalid roster change';
  end if;

  -- Resolve the approved identity, including alternate CUNY domains and aliases.
  select array_agg(p.id) into profile_ids from public.profiles p
  where public.normalize_cuny_email(p.email) = public.normalize_cuny_email(p_email)
     or exists (select 1 from public.profile_email_aliases a where a.profile_id=p.id
       and public.normalize_cuny_email(a.alias_email)=public.normalize_cuny_email(p_email));
  if cardinality(profile_ids)>1 then raise exception 'Ambiguous identity'; end if;
  select * into target from public.profiles where id=profile_ids[1] for update;
  if target.id is not null and public.current_user_matches_email(target.email) then
    raise exception 'Cannot change your own access';
  end if;
  if p_action <> 'member' and (target.id is null or target.id <> p_record_id
      or p_record_id is null or target.email is distinct from p_email) then
    raise exception 'Profile changed';
  end if;

  target_admin := target.is_platform_admin is true or target.role_layer='ADMIN';
  select coalesce(array_agg(distinct cid order by cid), '{}'::text[]) into remaining
    from unnest(array_prepend(target.associated_club_id,target.associated_club_ids)) cid
    where cid is not null and cid is distinct from p_club_id;

  if p_action = 'admin' then
    if target_admin is not true then raise exception 'Admin assignment changed'; end if;
    update public.profiles set is_platform_admin=false,
      role_layer=case when cardinality(remaining)>0 then 'LEADER' else 'MEMBER' end,
      updated_at=now() where id=target.id;
    if not found then raise exception 'Admin update failed'; end if;
    return true;
  end if;

  select array_agg(public.normalize_cuny_email(email)) into identities from (
    select p_email as email union select target.email
    union select alias_email from public.profile_email_aliases where profile_id=target.id
  ) emails where email is not null;

  if p_action = 'member' then
    delete from public.club_memberships where id=p_record_id and club_id=p_club_id
      and email=p_email and (user_id is null or user_id=target.id);
    if not found then raise exception 'Membership changed'; end if;
    if exists (select from public.club_memberships where club_id=p_club_id
       and public.normalize_cuny_email(email)=any(identities) and status='Active') then
      raise exception 'Duplicate membership';
    end if;
  else
    if (target_admin or target.role_layer='LEADER') is not true
      or coalesce(p_club_id=target.associated_club_id or p_club_id=any(target.associated_club_ids),false) is not true
    then raise exception 'Leader assignment changed'; end if;
    update public.club_memberships set role='Active Member',
      status=case when p_action='graduate' then 'Alumni' else status end
      where club_id=p_club_id and public.normalize_cuny_email(email)=any(identities)
        and status='Active' and (user_id is null or user_id=target.id);
    get diagnostics changed = row_count;
    if changed>1 or exists (select from public.club_memberships where club_id=p_club_id
       and public.normalize_cuny_email(email)=any(identities) and status='Active'
       and (role not in ('Member','Active Member') or p_action='graduate')) then
      raise exception 'Membership conflict';
    end if;
  end if;

  if target.id is not null and (target.associated_club_id=p_club_id or p_club_id=any(target.associated_club_ids)) then
    update public.profiles set associated_club_ids=remaining,
      associated_club_id=case when target.associated_club_id=any(remaining)
        then target.associated_club_id else remaining[1] end,
      role_layer=case when not target_admin and role_layer='LEADER' and cardinality(remaining)=0
        then 'MEMBER' else role_layer end, updated_at=now()
    where id=target.id;
    if not found then raise exception 'Profile update failed'; end if;
  end if;
  return true;
end;
$$;
revoke all on function public.revoke_roster_access(text,text,text,text) from public, anon;
grant execute on function public.revoke_roster_access(text,text,text,text) to authenticated;
