-- Run only against a disposable local database initialized with schema.sql.
BEGIN;
INSERT INTO clubs(id,name,category) VALUES ('a','A','Test'),('b','B','Test');
INSERT INTO profiles(id,email,name,role_layer,associated_club_id) VALUES
('l','leader@example.invalid','Leader','LEADER','a'),
('z','admin@example.invalid','Admin','ADMIN',NULL);
INSERT INTO club_memberships(id,club_id,club_name,name,email,role)
VALUES ('officer','b','B','Treasurer','officer@example.invalid','Treasurer');

SET LOCAL ROLE anon;
DO $$ BEGIN
ASSERT NOT has_table_privilege('join_requests','SELECT');
ASSERT NOT has_any_column_privilege('join_requests','UPDATE');
BEGIN
  INSERT INTO join_requests(id,club_id,club_name,student_name,student_email,major,interest_reason,status)
  VALUES ('bad','a','A','Test','test@example.invalid','Test','Test','Approved');
  RAISE EXCEPTION 'Anonymous preapproval permitted';
EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
INSERT INTO join_requests(id,club_id,club_name,student_name,student_email,major,interest_reason)
VALUES ('rb','b','B','Other','other@example.invalid','Test','Test'),
       ('rc','b','B','Other','third@example.invalid','Test','Test');
SET LOCAL ROLE authenticated;
SET LOCAL test.email='member@example.invalid';
INSERT INTO join_requests(id,club_id,club_name,student_name,student_email,major,interest_reason)
VALUES ('ra','a','A','Member','member@example.invalid','Test','Test');
DO $$ BEGIN
ASSERT (SELECT count(*)=1 FROM join_requests);
UPDATE join_requests SET status='Approved'; ASSERT NOT FOUND;
ASSERT NOT has_column_privilege('join_requests','student_email','UPDATE');
ASSERT NOT has_column_privilege('join_requests','club_id','UPDATE');
ASSERT NOT has_column_privilege('join_requests','reviewed_by','UPDATE');
END $$;
SET LOCAL test.email='leader@example.invalid';
INSERT INTO join_requests(id,club_id,club_name,student_name,student_email,major,interest_reason)
VALUES ('self','a','A','Leader','leader@example.invalid','Test','Test');
DO $$ BEGIN
UPDATE join_requests SET status='Approved' WHERE id='self'; ASSERT NOT FOUND;
BEGIN
  INSERT INTO join_requests(id,club_id,club_name,student_name,student_email,major,interest_reason)
  VALUES ('bad','a','A','Test','someone@example.invalid','Test','Test');
  RAISE EXCEPTION 'Officer impersonation permitted';
EXCEPTION WHEN insufficient_privilege THEN NULL; END;
UPDATE join_requests SET status='Approved' WHERE id='rb'; ASSERT NOT FOUND;
UPDATE join_requests SET status='Approved' WHERE id='ra'; ASSERT FOUND;
ASSERT (SELECT count(*)=1 FROM club_memberships WHERE club_id='a' AND email='member@example.invalid');
ASSERT (SELECT reviewed_at IS NOT NULL AND reviewed_by IS NOT NULL FROM join_requests WHERE id='ra');
UPDATE join_requests SET status='Rejected' WHERE id='ra'; ASSERT NOT FOUND;
END $$;
SET LOCAL test.email='officer@example.invalid';
DO $$ BEGIN
UPDATE join_requests SET status='Rejected' WHERE id='rb'; ASSERT FOUND;
END $$;
SET LOCAL test.email='admin@example.invalid';
DO $$ BEGIN
BEGIN
  INSERT INTO join_requests(id,club_id,club_name,student_name,student_email,major,interest_reason)
  VALUES ('bad','b','B','Test','someone@example.invalid','Test','Test');
  RAISE EXCEPTION 'Admin impersonation permitted';
EXCEPTION WHEN insufficient_privilege THEN NULL; END;
UPDATE join_requests SET status='Approved' WHERE id='rc'; ASSERT FOUND;
ASSERT (SELECT count(*)=0 FROM club_memberships WHERE email='other@example.invalid');
ASSERT (SELECT count(*)=1 FROM club_memberships WHERE email='third@example.invalid');
END $$;
ROLLBACK;
