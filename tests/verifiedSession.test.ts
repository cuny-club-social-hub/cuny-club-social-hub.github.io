import test from 'node:test';
import assert from 'node:assert/strict';
import { authenticate, projectVerifier } from '../server/verifiedSession.ts';
import type { User } from '../src/types.ts';

const identity = { id: 'subject', email: 'example@cuny.edu', email_confirmed_at: '2026-01-01' };
const account = { userId: 'member', email: identity.email, status: 'Active' } as User;
const verify = async (token: string) => token === 'valid' ? identity : null;
const links = JSON.stringify({ subject: 'member' });
const run = (header?: string, users = [account], map = links) => authenticate(header, verify, () => users, map);

test('a browser ID cannot replace a verified token', async () => {
  for (const value of [undefined, 'member', 'Bearer expired', 'Bearer valid, Bearer valid'])
    assert.equal((await run(value)).status, 401);
});
test('verified, provisioned account resolves to the server role', async () => {
  const result = await run('Bearer valid');
  assert.equal(result.user, account);
});
test('unmapped, revoked and mismatched identities are refused', async () => {
  assert.equal((await run('Bearer valid', [account], '{}')).status, 403);
  for (const users of [[account,account], [{...account, status:'Revoked' as const}], [{...account,email:'other@cuny.edu'}]])
    assert.equal((await run('Bearer valid', users)).status, 403);
});
test('verification requires a confirmed CUNY email', async () => {
  for (const change of [{email_confirmed_at:''},{is_anonymous:true},{email:'example@cuny.edu.example.org'}]) {
    const user = {...identity,...change};
    const result = await authenticate('Bearer valid',async()=>user,()=>[{...account,email:user.email}],links);
    assert.ok([401,403].includes(result.status));
  }
});
test('configuration errors and service outages fail closed', async () => {
  assert.equal(projectVerifier({}),null);
  assert.equal((await authenticate('Bearer valid',async()=>{throw Error()},()=>[account],links)).status,503);
  assert.equal((await run('Bearer valid',[account],'{')).status,503);
});

import { createInitialDatabase, migrateMsaCoordinator } from '../server/store.ts';
import { INITIAL_EXECUTIVE_OFFICERS } from '../src/data/ecosystemStore.ts';

test('MSA coordinator matches the active frontend roster and remains a scoped editor', async () => {
  const db = createInitialDatabase();
  const user = db.users.find(u => u.userId === 'usr-lead-msa-asma')!;
  const officer = INITIAL_EXECUTIVE_OFFICERS.find(o => o.id === 'exec-msa-asma')!;
  assert.equal(user.email, officer.email);
  assert.equal(user.systemRole, 'STANDARD_USER');
  assert.ok(db.memberships.some(m => m.userId === user.userId && m.clubId === 'club-msa' && m.role === 'EDITOR' && m.status === 'Active'));
  const check = (email: string) => authenticate('Bearer fixture', async () => ({ ...identity, email }),
    () => db.users, JSON.stringify({ subject: user.userId }));
  assert.equal((await check(officer.email)).status, 200);
  assert.equal((await check('unrelated@cuny.edu')).status, 403);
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
