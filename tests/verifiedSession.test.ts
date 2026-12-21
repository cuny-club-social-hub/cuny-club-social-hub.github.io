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
