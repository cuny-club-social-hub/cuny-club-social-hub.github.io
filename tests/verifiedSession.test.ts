import test from 'node:test';
import assert from 'node:assert/strict';
import { authenticate, projectVerifier } from '../server/verifiedSession.ts';
import { portalUser } from '../src/lib/verifiedSession.ts';
import { canLeaderAccessClub, verifyRouteAccess } from '../src/utils/rbac.ts';
import { canAccessClub, hasClubCapability } from '../server/rbac.ts';

const email = 'example@cuny.edu';
const identity = {id:'subject',email,email_confirmed_at:'2026-01-01'};
const club = (id:string) => ({id,name:id,status:'Active'});
const row = (club_id:string,role='Member') => ({club_id,id:club_id,email,name:'Student',role,status:'Active'});
const profile = {email,name:'Student',role_layer:'MEMBER'};
const provider = (roster=[row('a')],profiles=[profile]) => ({
  verify: async (token:string) => token==='valid'?identity:null,
  directory: async () => ({roster,profiles,clubs:[club('a'),club('b'),club('c')]}),
});
const run = (db=provider()) => authenticate('Bearer valid',db);

test('rejects missing, malformed and expired tokens', async () => {
  for (const header of [undefined,'member','Bearer expired','Bearer valid, Bearer valid'])
    assert.equal((await authenticate(header,provider())).status,401);
});
test('verification requires confirmed CUNY address', async () => {
  for (const change of [{email_confirmed_at:''},{is_anonymous:true},{email:'student@cuny.edu.example.org'}])
    assert.ok([401,403].includes((await authenticate('Bearer valid',{...provider(),verify:async()=>({...identity,...change})})).status));
});
test('outages fail closed', async () => {
  assert.equal(projectVerifier({}),null);
  assert.equal((await run({...provider(),directory:async()=>{throw Error()}})).status,503);
});
test('a new club member needs no seed account or profile', async () => {
  const result=await run(provider([row('b')],[]));
  assert.equal(result.status,200);
  assert.equal(portalUser(result).roleLayer,'MEMBER');
  assert.deepEqual(portalUser(result).verifiedClubIds,['b']);
});
test('mixed club roles stay separate and revocation takes effect on next request',async()=>{
  const rows=[row('a','Social Media Lead'),row('b')];
  const db=provider(rows);
  const result=await run(db);
  assert.equal(result.status,200);
  const view=portalUser(result);
  assert.equal(view.roleLayer,'LEADER');
  assert.deepEqual(view.verifiedClubIds,['a','b']);
  assert.equal(canLeaderAccessClub(view,'a'),true);
  assert.equal(canLeaderAccessClub(view,'b'),false);
  assert.equal(hasClubCapability(result.user,'a','PUBLISH_CONTENT'),true);
  assert.equal(hasClubCapability(result.user,'b','PUBLISH_CONTENT'),false);
  assert.equal(canAccessClub(result.user,'c'),false);
  rows[0].status='Inactive';
  const next=await run(db);
  assert.equal(next.status,200);
  assert.equal(portalUser(next).roleLayer,'MEMBER');
  rows[1].status='Alumni';
  assert.equal((await run(db)).status,403);
});
test('only a matching platform profile grants administrator access',async()=>{
  const admin={...profile,role_layer:'ADMIN'};
  const result=await run(provider([], [admin]));
  assert.equal(result.status,200);
  assert.equal(portalUser(result).roleLayer,'ADMIN');
  assert.equal((await run(provider([], [{...admin,email:'other@cuny.edu'}]))).status,403);
  assert.equal((await run(provider([], [admin,profile]))).status,403);
});
test('another address and inactive clubs cannot supply access',async()=>{
  assert.equal((await run(provider([{...row('a'),email:'other@cuny.edu'}]))).status,403);
  assert.equal((await run(provider([row('unknown')]))).status,403);
  assert.equal((await run(provider([row('a'),row('a')]))).status,403);
});

import { createInitialDatabase, migrateMsaCoordinator } from '../server/store.ts';

test('MSA coordinator remains a scoped editor with placeholder seed email', async () => {
  const db = createInitialDatabase();
  const user = db.users.find(u => u.userId === 'usr-lead-msa-asma')!;
  assert.equal(user.email, 'club.marketing06@login.cuny.edu');
  assert.equal(user.systemRole, 'STANDARD_USER');
  assert.ok(db.memberships.some(m => m.userId === user.userId && m.clubId === 'club-msa' && m.role === 'EDITOR' && m.status === 'Active'));
});

test('student email variants (@login.cuny.edu, @cuny.edu, @stu-mail.sps.cuny.edu) resolve to the same identity', async () => {
  const studentProfile = { email: 'student.demo42@login.cuny.edu', name: 'Student Demo', role_layer: 'MEMBER' };
  const studentRow = { club_id: 'a', id: 'a', email: 'student.demo42@login.cuny.edu', name: 'Student Demo', role: 'Member', status: 'Active' };
  for (const variant of ['student.demo42@login.cuny.edu', 'student.demo42@cuny.edu', 'student.demo42@stu-mail.sps.cuny.edu']) {
    const db = {
      verify: async () => ({ id: 'subject', email: variant, email_confirmed_at: '2026-01-01' }),
      directory: async () => ({ roster: [studentRow], profiles: [studentProfile], clubs: [club('a')] }),
    };
    const result = await authenticate('Bearer valid', db);
    assert.equal(result.status, 200, `Expected ${variant} to match ${studentProfile.email}`);
    assert.equal(portalUser(result).roleLayer, 'MEMBER');
  }
});

test('legacy email migration preserves customized records and avoids duplicate addresses', () => {
  const user = createInitialDatabase().users.find(u => u.userId === 'usr-lead-msa-asma')!;
  const legacy = { ...user, email: user.email.replace('@login.', '@stu-mail.sps.') };
  assert.equal(migrateMsaCoordinator([legacy, { ...user, userId: 'other' }]), false);
  assert.equal(migrateMsaCoordinator([{ ...legacy, email: 'custom@cuny.edu' }]), false);
  assert.equal(migrateMsaCoordinator([legacy]), true);
  assert.deepEqual(legacy, user);
  assert.equal(migrateMsaCoordinator([legacy]), false);
});

test('verified client queries use the caller token and never sample data', async () => {
  const original = globalThis.fetch;
  const paths: string[] = [];
  globalThis.fetch = async (input,options) => {
    const request = new Request(input,options);
    const path = new URL(request.url).pathname;
    paths.push(path);
    assert.equal(request.headers.get('authorization'),'Bearer valid');
    if (path==='/auth/v1/user') return Response.json(identity);
    if (path==='/rest/v1/clubs') return Response.json([club('a')]);
    if (path==='/rest/v1/profiles') return Response.json([profile]);
    if (path==='/rest/v1/club_memberships') return Response.json([row('a','President / Co-Chair')]);
    throw Error('Unexpected query');
  };
  try {
    const db=projectVerifier({VITE_SUPABASE_URL:'https://fixture.supabase.co',VITE_SUPABASE_ANON_KEY:'fixture'})!;
    const result=await authenticate('Bearer valid',db);
    assert.equal(result.status,200);
    assert.equal(paths.length,4);
    assert.equal(hasClubCapability(result.user,'a','ASSIGN_CLUB_ROLES'),true);
    assert.equal(canAccessClub(result.user,'b'),false);
  } finally { globalThis.fetch=original; }
});

import { sessionHandler } from '../supabase/functions/portal-session/handler.ts';

const origin = 'https://cuny-club-social-hub.github.io';
function edgeRequest(method='GET',authorization='Bearer valid',source=origin) {
  return new Request('https://example.invalid/portal-session',{method,headers:{origin:source,authorization}});
}

test('Edge session allows the pilot preflight and denies other origins and writes',async()=>{
  const handle = sessionHandler(null);
  const preflight = await handle(edgeRequest('OPTIONS',''));
  assert.equal(preflight.status,204);
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'),origin);
  assert.equal((await handle(edgeRequest('GET','Bearer valid','https://other.invalid'))).status,403);
  assert.equal((await handle(edgeRequest('POST'))).status,405);
});
test('Edge session rejects invalid credentials and missing memberships',async()=>{
  assert.equal((await sessionHandler(provider())(edgeRequest('GET',''))).status,401);
  assert.equal((await sessionHandler(provider())(edgeRequest('GET','Bearer expired'))).status,401);
  assert.equal((await sessionHandler(provider([]))(edgeRequest())).status,403);
  assert.equal((await sessionHandler(null)(edgeRequest())).status,503);
});
test('Edge response preserves membership scope without caching tokens',async()=>{
  const res = await sessionHandler(provider([row('a','Social Media Lead'),row('b')]))(edgeRequest());
  assert.equal(res.status,200);
  assert.match(res.headers.get('cache-control')!,/no-store/);
  const data = await res.json();
  assert.equal(data.effectiveAdminRole,null);
  assert.deepEqual(portalUser(data).associatedClubIds,['a']);
  assert.deepEqual(portalUser(data).verifiedClubIds,['a','b']);
  assert.equal(JSON.stringify(data).includes('Bearer valid'),false);
});

test('admin access can end without losing active officer assignments', async () => {
  const roster = [row('a','Social Media Lead'),row('b'),row('c','Treasurer')];
  const dual = await run(provider(roster,[{...profile, role_layer:'ADMIN'}]));
  assert.equal(dual.status,200);
  assert.equal(portalUser(dual).roleLayer,'ADMIN');
  assert.deepEqual(portalUser(dual).officerClubIds,['a','c']);
  const after = await run(provider(roster,[profile]));
  assert.equal(after.status,200);
  const leader = portalUser(after);
  assert.equal(leader.roleLayer,'LEADER');
  assert.equal(leader.isPlatformAdmin,false);
  assert.deepEqual(leader.associatedClubIds,['a','c']);
  assert.equal(canLeaderAccessClub(leader,'b'),false);
});

test('portal switching follows existing permissions even without officer records', async () => {
  const adminSession = await run(provider([], [{...profile, role_layer:'ADMIN'}]));
  assert.equal(adminSession.status, 200);
  const admin = portalUser(adminSession);
  assert.deepEqual(admin.officerClubIds, []);
  assert.equal(verifyRouteAccess('#leader-portal', admin).allowed, true);
  assert.equal(verifyRouteAccess('#admin-portal', admin).allowed, true);
  const leaderSession = await run(provider([row('a','Treasurer')]));
  assert.equal(leaderSession.status, 200);
  const leader = portalUser(leaderSession);
  assert.equal(verifyRouteAccess('#admin-portal', leader).allowed, false);
});
