-- Officers cannot edit profiles directly. Limit the privileged write to a
-- verified club assignment and never accept a platform role from the caller.
create schema if not exists roster_private;
revoke all on schema roster_private from public,anon;
grant usage on schema roster_private to authenticated;
create function roster_private.add_person(p_club text,p_name text,p_email text,p_role text)
returns text language plpgsql security definer set search_path='' as $$
declare
  addr text := lower(trim(p_email));
  club_name_value text;
  person public.profiles%rowtype;
  member public.club_memberships%rowtype;
  emails text[];
  officer boolean := p_role <> 'Active Member';
begin
  if auth.uid() is null or public.is_current_user_club_officer_or_admin(p_club) is not true
     or public.current_user_matches_email(addr) then
    raise exception 'Club access required' using errcode='42501';
  end if;
  if p_role is null or p_role not in ('Active Member','President / Co-Chair','Vice President','Secretary','Treasurer','Social Media Lead')
    or coalesce(length(trim(p_name)),0) not between 1 and 120
    or coalesce(addr,'') !~ '^[a-z0-9._+%-]+@([a-z0-9-]+[.])*cuny[.]edu$' or length(addr)>254
    then raise exception 'Invalid roster details'; end if;
  select name into strict club_name_value from public.clubs where id=p_club and status='Active' for share;
  perform pg_advisory_xact_lock(hashtextextended(public.normalize_cuny_email(addr),0));
  begin
    select p.* into strict person from public.profiles p
    where public.normalize_cuny_email(p.email)=public.normalize_cuny_email(addr)
       or exists(select from public.profile_email_aliases a where a.profile_id=p.id
         and public.normalize_cuny_email(a.alias_email)=public.normalize_cuny_email(addr))
    for update;
  exception when no_data_found then null;
  end;
  if person.role_layer='GUEST' or public.current_user_matches_email(person.email) then
    raise exception 'Record requires admin review';
  end if;
  addr := coalesce(person.email,addr);
  select array_agg(public.normalize_cuny_email(e)) into emails from
    (select addr e union select alias_email from public.profile_email_aliases where profile_id=person.id) t;
  begin
    select m.* into strict member from public.club_memberships m
      where m.club_id=p_club and public.normalize_cuny_email(m.email)=any(emails) for update;
  exception when no_data_found then null;
  end;
  if member.id is not null then
    if member.status is distinct from 'Active' or (member.user_id is not null and member.user_id is distinct from person.id)
      then return 'review'; end if;
    if not officer or member.role not in ('Member','Active Member') then return 'exists'; end if;
  end if;
  if officer then
    if person.id is null then
      insert into public.profiles(id,email,name,role_layer,title,associated_club_id,associated_club_ids,is_platform_admin)
        values(gen_random_uuid()::text,addr,trim(p_name),'LEADER',p_role,p_club,array[p_club],false) returning * into person;
    else
      if person.role_layer='MEMBER' and (person.associated_club_id is not null or cardinality(person.associated_club_ids)>0)
        then return 'review'; end if;
      update public.profiles set role_layer=case when role_layer='MEMBER' then 'LEADER' else role_layer end,
        associated_club_id=coalesce(associated_club_id,p_club),
        associated_club_ids=array(select distinct c from unnest(array_append(array_prepend(associated_club_id,associated_club_ids),p_club)) c where c is not null),
        updated_at=now() where id=person.id;
    end if;
  end if;
  if member.id is null then
    insert into public.club_memberships(id,club_id,club_name,user_id,name,email,role,status)
      values(gen_random_uuid()::text,p_club,club_name_value,person.id,trim(p_name),addr,p_role,'Active');
    return 'added';
  end if;
  update public.club_memberships set role=p_role,user_id=person.id,email=addr where id=member.id;
  return 'promoted';
exception when too_many_rows or unique_violation then return 'review';
end;
$$;
revoke all on function roster_private.add_person(text,text,text,text) from public,anon;
grant execute on function roster_private.add_person(text,text,text,text) to authenticated;
create function public.add_club_roster_person(p_club text,p_name text,p_email text,p_role text)
returns text language sql security invoker set search_path='' as $$
  select roster_private.add_person(p_club,p_name,p_email,p_role)
$$;
revoke all on function public.add_club_roster_person(text,text,text,text) from public,anon;
grant execute on function public.add_club_roster_person(text,text,text,text) to authenticated;

-- A handover is one transaction. Match the exact row shown in the confirmation,
-- then group only equivalent active records in that same club.
create function roster_private.change_person(p_club text,p_id text,p_email text,p_role text,
  p_action text,p_new_name text,p_new_email text)
returns text language plpgsql security definer set search_path='' as $$
declare
  person public.profiles%rowtype;
  old_row public.club_memberships%rowtype;
  identities text[];
  ids text[];
  remaining text[];
  result text;
begin
  if auth.uid() is null or public.is_current_user_club_officer_or_admin(p_club) is not true
     or public.current_user_matches_email(p_email)
     or not exists(select from public.clubs where id=p_club and status='Active') then
    raise exception 'Club access required' using errcode='42501';
  end if;
  if p_action is null or p_action not in ('remove','demote','replace') or p_role is null
    or (p_action='demote' and p_role in ('Active Member','Member')) then return 'review'; end if;
  perform pg_advisory_xact_lock(hashtextextended(public.normalize_cuny_email(p_email),0));
  begin
    select p.* into strict person from public.profiles p
      where public.normalize_cuny_email(p.email)=public.normalize_cuny_email(p_email)
      or exists(select from public.profile_email_aliases a where a.profile_id=p.id
        and public.normalize_cuny_email(a.alias_email)=public.normalize_cuny_email(p_email)) for update;
  exception when no_data_found then null;
  end;
  if public.current_user_matches_email(person.email) or person.role_layer='GUEST' then return 'review'; end if;
  select array_agg(public.normalize_cuny_email(e)) into identities from
    (select p_email e union select person.email union select alias_email from public.profile_email_aliases where profile_id=person.id) t
    where e is not null;
  for old_row in select * from public.club_memberships where club_id=p_club and status='Active'
    and public.normalize_cuny_email(email)=any(identities) order by id for update
  loop
    if old_row.role is distinct from p_role or (old_row.user_id is not null and old_row.user_id is distinct from person.id)
      or (old_row.id=p_id and old_row.email is distinct from p_email) then return 'review'; end if;
    ids := array_append(ids,old_row.id);
  end loop;
  if coalesce(p_id=any(ids),false) is not true then return 'stale'; end if;
  if p_action='replace' then
    if public.normalize_cuny_email(p_new_email)=any(identities) then return 'exists'; end if;
    result := roster_private.add_person(p_club,p_new_name,p_new_email,
      case when p_role='Member' then 'Active Member' else p_role end);
    if result not in ('added','promoted') then return result; end if;
  end if;
  if p_action='remove' or p_role in ('Member','Active Member') then
    delete from public.club_memberships where id=any(ids);
  else
    delete from public.club_memberships where id=any(ids) and id<>p_id;
    update public.club_memberships set role='Active Member' where id=p_id;
  end if;
  if person.id is not null and (person.associated_club_id=p_club or p_club=any(person.associated_club_ids)) then
    select coalesce(array_agg(distinct cid order by cid),'{}'::text[]) into remaining
      from unnest(array_prepend(person.associated_club_id,person.associated_club_ids)) cid
      where cid is not null and cid<>p_club;
    update public.profiles set associated_club_ids=remaining,
      associated_club_id=case when associated_club_id=any(remaining) then associated_club_id else remaining[1] end,
      role_layer=case when role_layer='LEADER' and cardinality(remaining)=0 then 'MEMBER' else role_layer end,
      updated_at=now() where id=person.id;
  end if;
  return 'changed';
exception when too_many_rows then return 'review';
end;
$$;
revoke all on function roster_private.change_person(text,text,text,text,text,text,text) from public,anon;
grant execute on function roster_private.change_person(text,text,text,text,text,text,text) to authenticated;
create function public.change_club_roster_person(p_club text,p_id text,p_email text,p_role text,
  p_action text,p_new_name text,p_new_email text)
returns text language sql security invoker set search_path='' as $$
 select roster_private.change_person(p_club,p_id,p_email,p_role,p_action,p_new_name,p_new_email)
$$;
revoke all on function public.change_club_roster_person(text,text,text,text,text,text,text) from public,anon;
grant execute on function public.change_club_roster_person(text,text,text,text,text,text,text) to authenticated;
