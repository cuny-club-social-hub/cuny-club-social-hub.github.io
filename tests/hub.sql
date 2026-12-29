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
