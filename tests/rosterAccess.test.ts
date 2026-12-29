import test from 'node:test';
import assert from 'node:assert/strict';
import { rosterChange } from '../src/lib/rosterAccess.ts';
import type { ExecutiveOfficerRecord } from '../src/data/ecosystemStore.ts';

const leader: ExecutiveOfficerRecord = {
  id:'profile-1-club-b', profileId:'profile-1', associatedClubId:'club-b',
  email:'fixture@cuny.edu', roleLayer:'LEADER', name:'Fixture',
  title:'Secretary', departmentOrMajor:'', addedAt:'', status:'Active',
};

test('leadership and graduation use the underlying profile ID and selected club', () => {
  const change = rosterChange({kind:'remove',person:leader});
  assert.deepEqual(change,{p_action:'leader',p_record_id:'profile-1',p_email:leader.email,p_club_id:'club-b'});
  assert.deepEqual(rosterChange({kind:'revoke',person:leader}),{...change,p_action:'graduate'});
  assert.throws(()=>rosterChange({kind:'remove',person:{...leader,profileId:undefined}}));
  assert.throws(()=>rosterChange({kind:'remove',person:{...leader,associatedClubId:undefined}}));
});

test('removing platform admin access never targets a club', () => {
  const person = {...leader,roleLayer:'ADMIN' as const};
  for (const kind of ['remove','revoke'] as const)
    assert.deepEqual(rosterChange({kind,person}),{p_action:'admin',p_record_id:'profile-1',p_email:leader.email,p_club_id:null});
});

test('member removal targets the membership record rather than the profile', () => {
  const person = {memberId:'row-1',email:leader.email,clubId:'club-a',clubName:'A',name:'Fixture',
    role:'Member' as const,status:'Active' as const};
  assert.deepEqual(rosterChange({kind:'member',person}),
    {p_action:'member',p_record_id:'row-1',p_email:leader.email,p_club_id:'club-a'});
});
