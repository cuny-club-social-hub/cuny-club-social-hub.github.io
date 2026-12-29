import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { MemberDashboardModal } from '../src/components/MemberDashboardModal';
import { DEMO_ROLES } from '../src/lib/cunyAuth';
import { ecosystemStore as store } from '../src/data/ecosystemStore';

test('members can reach the ticket form for an enrolled club',()=>{
  const html = renderToString(React.createElement(MemberDashboardModal,{
    isOpen:true, onClose:()=>{}, isPageMode:true, initialTab:'tickets',
    currentUser:{...DEMO_ROLES[0].persona, verifiedClubIds:['club-ai']}
  }));
  assert.match(html,/New Ticket/);
  assert.match(html,/Student Life Support Tickets/);
});

const post = {clubId:'club-ai',title:'Test',topic:'Discussion' as const,message:'Question',authorName:'Test',authorEmail:'example@example.org'};
test('failed remote writes leave local forum and governance state unchanged',async t=>{
  t.mock.method(store,'writeHub',async()=>false);
  const before = store.getForumThreads();
  const gov = store.getClubGovernance(post.clubId);
  assert.equal(await store.publishForumThread(post),null);
  assert.deepEqual(store.getForumThreads(),before);
  assert.equal(await store.updateClubGovernance(post.clubId,{suspended:!gov.suspended}),null);
  assert.deepEqual(store.getClubGovernance(post.clubId),gov);
});

test('local forum preview supports replies and moderation',async()=>{
  const thread=await store.publishForumThread(post);
  assert.ok(thread);
  assert.equal((await store.publishForumReply(thread.id,post)).success,true);
  await store.toggleLockForumThread(thread.id);
  assert.equal((await store.publishForumReply(thread.id,post)).success,false);
});
