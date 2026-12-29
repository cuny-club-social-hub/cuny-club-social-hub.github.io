insert into clubs(id,name,category) values ('c','Test','Test');
insert into profiles(id,email,name,role_layer,is_platform_admin) values ('a','a@example.org','Admin','ADMIN',true);
insert into club_memberships(id,club_id,club_name,name,email,role,status) values ('m','c','Test','Member','m@example.org','Member','Active');
insert into club_documents(id,club_id,doc_type,title,storage_path,mime_type,uploaded_by,visibility)
select v,'c','other',v,'c/'||v,'application/pdf','Test',v from unnest(array['public','members','officers']) v;
insert into storage.objects select 'club-documents',storage_path from club_documents;
set role anon;
do $$begin assert (select count(*) from storage.objects)=1; end$$;
set role authenticated;
set test.email='m@example.org';
do $$begin
 assert (select count(*) from storage.objects)=2;
 assert (select count(*) from hub_ticket_admins())=1;
 begin perform hub_governance('c',true,null,null); raise exception 'Unexpected permission';
 exception when others then assert sqlerrm='Admin required'; end;
end$$;
insert into support_tickets(id,club_id,requester_name,requester_email,category,subject,description) values ('t','c','Member','m@example.org','General Question','Test','Test');
insert into forum_threads(id,club_id,title,body,author_name,author_email) values('f','c','Test','Test','Member','m@example.org');
select hub_report_thread('f');
set test.email='a@example.org';
select hub_governance('c',true,300,'Advisor');
update support_tickets set status='Resolved' where id='t';
insert into club_events(id,club_id,title,event_date,start_time,location) values('e','c','Test',current_date,'13:00','Test');
do $$begin
 assert (select count(*) from storage.objects)=3;
 assert (select reported from forum_threads where id='f');
 assert (select status from clubs where id='c')='Inactive';
end$$;
set test.email='m@example.org';
do $$begin assert (select status from support_tickets where id='t')='Resolved'; end$$;
set role anon;
do $$begin assert (select count(*) from club_events)=1; end$$;
set role authenticated;
set test.email='a@example.org';
select hub_public_page('c','{"website":"https://example.org"}','https://instagram.com/example','Headline','Mondays');
set role anon;
do $$begin assert (select meeting_schedule from clubs where id='c')='Mondays'; end$$;

-- Exercise the same club for all three users, including an active officer.
reset role;
insert into club_memberships(id,club_id,club_name,name,email,role,status) values
 ('officer','c','Test','Officer','officer@example.org','President / Co-Chair','Active'),
 ('peer','c','Test','Peer','peer@example.org','Member','Active');
set role authenticated;
set test.email='a@example.org';
select hub_governance('c',false,null,null);
set test.email='m@example.org';
insert into support_tickets(id,club_id,requester_name,requester_email,assigned_admin_email,category,subject,description)
 values ('personal','c','Member','m@example.org','a@example.org','General Question','Private request','Test');
do $$begin
 assert (select count(*) from support_tickets)=2, 'requester cannot see their tickets';
 update support_tickets set status='Closed' where id='personal';
 assert not found, 'requesters must not change status';
end$$;
set test.email='peer@example.org';
do $$begin assert not exists(select from support_tickets), 'peer saw another member ticket'; end$$;
set test.email='officer@example.org';
do $$begin
 assert is_current_user_club_officer_or_admin('c'), 'fixture must be an officer';
 assert not exists(select from support_tickets), 'officer saw a member ticket';
 update support_tickets set status='Closed' where id='personal';
 assert not found, 'officer changed a member ticket';
end$$;
insert into support_tickets(id,club_id,requester_name,requester_email,category,subject,description)
 values ('own','c','Officer','officer@example.org','General Question','Officer request','Test');
do $$begin assert (select array_agg(id) from support_tickets)=array['own']; end$$;
set test.email='a@example.org';
do $$begin
 assert (select count(*) from support_tickets)=3, 'admin must see all tickets';
 update support_tickets set status='In Progress' where id='personal' and status='Open';
 assert found, 'admin could not update status';
end$$;
set test.email='m@example.org';
do $$begin
 assert (select status from support_tickets where id='personal')='In Progress';
 assert not exists(select from support_tickets where id='own');
end$$;
reset role;
do $$begin assert not has_table_privilege('anon','public.support_tickets','SELECT'); end$$;
