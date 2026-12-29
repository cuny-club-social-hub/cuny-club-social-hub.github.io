-- psql -X -v ON_ERROR_STOP=1 -d EMPTY_LOCAL_TEST_DATABASE -f tests/rosterAccess.sql
-- Requires an empty, disposable Postgres instance. All changes roll back.
\set ON_ERROR_STOP on
begin;
create role authenticated;
create role anon;
create schema auth;
grant usage on schema auth to authenticated;
create function auth.uid() returns uuid language sql as $$select '00000000-0000-0000-0000-000000000001'::uuid$$;
create function auth.role() returns text language sql as $$select 'authenticated'::text$$;
create function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('email',current_setting('fixture.email'))$$;
create table profiles(id text primary key,email text,role_layer text,name text,
  title text,associated_club_id text,associated_club_ids text[],is_platform_admin boolean,updated_at timestamptz);
create table club_memberships(id text primary key,club_id text,club_name text,name text,email text,
  user_id text,role text,status text default 'Active');
create table join_requests(status text, reviewed_by text, reviewed_at timestamptz, club_id text, student_email text, student_name text);
create table clubs(id text,name text,category text,status text default 'Active');
\ir ../supabase/migrations/20261224000100_cuny_email_aliases.sql
\ir ../supabase/migrations/20261229062046_revoke_roster_access.sql
\ir ../supabase/migrations/20261229063620_add_club_roster_person.sql
grant select,update,delete on all tables in schema public to authenticated;
alter table profiles enable row level security;
alter table club_memberships enable row level security;
create policy admin_profiles on profiles for update to authenticated using (public.is_platform_admin());
create policy update_members on club_memberships for update to authenticated using (public.is_current_user_club_officer_or_admin(club_id));
create policy admin_members on club_memberships for delete to authenticated using (public.is_platform_admin());
insert into clubs(id,name,category) values ('a','A','Test'),('b','B','Test');
insert into profiles(id,email,name,role_layer,associated_club_id,associated_club_ids,is_platform_admin) values
 ('root','root@cuny.edu','Tester','ADMIN',null,'{}',true),
 ('dual-id','dual@cuny.edu','Dual','ADMIN','a','{a,b}',true),
 ('other','other@cuny.edu','Other','LEADER','a','{a}',false);
insert into profile_email_aliases(alias_email,profile_id) values ('alias@cuny.edu','dual-id');
insert into club_memberships(id,club_id,club_name,name,email,role) values
 ('1','a','A','Dual','alias@login.cuny.edu','Treasurer'),
 ('2','b','B','Dual','dual@login.cuny.edu','Secretary'),
 ('3','a','A','Other','other@cuny.edu','Secretary'),
 ('4','a','A','Other','other@login.cuny.edu','Secretary');
-- Run in an isolated fixture database, inside the setup transaction.
set local role authenticated;
set local fixture.email='other@cuny.edu';
do $$begin
  begin
    perform public.revoke_roster_access('admin','dual-id','dual@cuny.edu',null);
    assert false, 'Non-admin change allowed';
  exception when insufficient_privilege then null; end;
end$$;
do $$begin
  assert public.add_club_roster_person('a','Student','test@cuny.edu','Active Member')='added';
  assert public.add_club_roster_person('a','Student','test@login.cuny.edu','Active Member')='exists';
  assert public.add_club_roster_person('a','Student','test@login.cuny.edu','Treasurer')='promoted';
  assert public.add_club_roster_person('a','Student','test@login.cuny.edu','Secretary')='exists';
  assert public.add_club_roster_person('a','Second','second@cuny.edu','Secretary')='added';
  begin
    perform public.add_club_roster_person('b','Unauthorized','outside@cuny.edu','Treasurer');
    assert false;
  exception when insufficient_privilege then null; end;
  begin
    perform public.add_club_roster_person('a','Invalid','admin@cuny.edu','ADMIN');
    assert false;
  exception when raise_exception then null; end;
end$$;
set local fixture.email='test@login.cuny.edu';
do $$begin
  assert public.is_current_user_club_leader('a');
  assert not public.is_current_user_club_leader('b');
  assert not public.is_platform_admin();
  assert (select count(*) from club_memberships where public.normalize_cuny_email(email)='test@login.cuny.edu')=1;
end$$;
set local fixture.email='root@login.cuny.edu';
do $$begin
  begin
    perform public.revoke_roster_access('admin','root','root@cuny.edu',null);
    assert false, 'Self-removal allowed';
  exception when raise_exception then null; end;
  begin
    perform public.revoke_roster_access('member','3','other@cuny.edu','a');
    assert false, 'Duplicate membership allowed';
  exception when raise_exception then null; end;
  assert exists(select from club_memberships where id='3'), 'Partial removal';
  begin
    perform public.revoke_roster_access('leader','dual-id','other@cuny.edu','a');
    assert false, 'Stale record allowed';
  exception when raise_exception then null; end;
  assert public.revoke_roster_access('admin','dual-id','dual@cuny.edu',null);
  assert exists(select from profiles where id='dual-id' and not is_platform_admin and role_layer='LEADER' and associated_club_ids='{a,b}');
  assert public.revoke_roster_access('leader','dual-id','dual@cuny.edu','a');
  assert exists(select from club_memberships where id='1' and status='Active' and role='Active Member');
  assert exists(select from profiles where id='dual-id' and associated_club_id='b' and associated_club_ids='{b}');
  assert public.revoke_roster_access('member','2','dual@login.cuny.edu','b');
  assert not exists(select from club_memberships where id='2');
  assert exists(select from profiles where id='dual-id' and role_layer='MEMBER' and associated_club_id is null);
  delete from club_memberships where id='4';
  assert public.revoke_roster_access('graduate','other','other@cuny.edu','a');
  assert exists(select from club_memberships where id='3' and status='Alumni' and role='Active Member');
end$$;
set local fixture.email='dual@cuny.edu';
do $$begin
  assert not public.is_platform_admin();
  assert not public.is_current_user_club_officer_or_admin('a');
  assert not public.is_current_user_club_officer_or_admin('b');
end$$;
reset role;
insert into club_memberships(id,club_id,club_name,name,email,role) values
 ('5','a','A','Third','third@cuny.edu','Secretary'),
 ('6','a','A','Third','third@login.cuny.edu','Secretary'),
 ('7','a','A','Fourth','fourth@cuny.edu','Secretary'),
 ('8','a','A','Fourth','fourth@login.cuny.edu','Treasurer'),
 ('9','a','A','Fifth','fifth@login.cuny.edu','Member');
set local role authenticated;
set local fixture.email='test@cuny.edu';
do $$declare k text; begin
  begin
    perform public.change_club_roster_person('b','5','third@cuny.edu','Secretary','remove','','');
    assert false;
  exception when insufficient_privilege then null; end;
  assert public.change_club_roster_person('a','7','fourth@cuny.edu','Secretary','remove','','')='review';
  assert (select count(*) from club_memberships where id in ('7','8'))=2;
  assert public.change_club_roster_person('a','5','third@cuny.edu','Secretary','remove','','')='changed';
  assert not exists(select from club_memberships where id in ('5','6'));
  select id into strict k from club_memberships where email='second@cuny.edu';
  assert public.change_club_roster_person('a',k,'second@cuny.edu','Secretary','replace','Third','fourth@cuny.edu')='review';
  assert exists(select from club_memberships where id=k and role='Secretary');
  assert public.change_club_roster_person('a',k,'second@cuny.edu','Secretary','replace','Next','next@cuny.edu')='changed';
  assert exists(select from club_memberships where id=k and role='Active Member');
  assert exists(select from club_memberships where email='next@cuny.edu' and role='Secretary');
  assert public.change_club_roster_person('a','9','fifth@login.cuny.edu','Member','replace','Fourth','new@cuny.edu')='changed';
  assert not exists(select from club_memberships where id='9');
  assert exists(select from club_memberships where email='new@cuny.edu');
end$$;
set local fixture.email='second@cuny.edu';
do $$begin assert not public.is_current_user_club_officer_or_admin('a'); end$$;
rollback;
