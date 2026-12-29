import React, { useState } from 'react';
import type { ClubMemberRecord as Member } from '../data/ecosystemStore';
import { rosterEmail, RosterError, saveClubPerson, type ClubAction } from '../lib/rosterAccess';
import { isValidCunyEmail } from '../lib/cunyAuth';

type Task = { action:'member'|'leader'; member?: undefined } | { action:ClubAction; member:Member };
const roles = ['President / Co-Chair','Vice President','Treasurer','Secretary','Social Media Lead'] as const;
const labels = {member:'Add member',leader:'Add leader',remove:'Remove member',demote:'Remove leadership',replace:'Replace'};
const field = 'block w-full mt-1 rounded-xl border border-slate-400 bg-white p-3 text-base text-slate-950';
const button = 'rounded-xl px-4 min-h-11 text-sm font-bold disabled:opacity-50';

export function ClubRosterActions({club,clubName,rows,actor,demo,onSaved}:{
  club:string; clubName:string; rows:Member[]; actor:string; demo:boolean;
  onSaved:(preview?:Member[])=>void;
}) {
  const [task,setTask] = useState<Task|null>(null);
  const [error,setError] = useState('');
  const [saving,setSaving] = useState(false);
  const [notice,setNotice] = useState('');
  const dialog = React.useRef<HTMLDialogElement>(null);
  React.useEffect(()=>{ if(task) dialog.current?.showModal(); },[task]);
  const start = (next:Task) => { setError(''); setNotice(''); setTask(next); };
  const outgoing = task?.member;
  const leader = outgoing && !['Member','Active Member'].includes(outgoing.role);
  const needsPerson = !outgoing || task?.action==='replace';
  const submit = async (e:React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!task || saving) return;
    const form = new FormData(e.currentTarget);
    const name = String(form.get('name')||'').trim();
    const email = String(form.get('email')||'').trim().toLowerCase();
    const role = task.member?.role ?? (task.action==='leader' ? roles.find(r=>r===form.get('role'))! : 'Active Member');
    if (needsPerson && (!name || !isValidCunyEmail(email))) return setError('Enter a name and official CUNY email.');
    if (needsPerson && [actor,outgoing?.email||''].some(x=>rosterEmail(x)===rosterEmail(email)))
      return setError('Choose another person’s CUNY email.');
    setSaving(true);
    setError('');
    try {
      if (demo) {
        let next = [...rows];
        if (needsPerson) {
          const existing = rows.find(m=>rosterEmail(m.email)===rosterEmail(email));
          if (existing && (!['Member','Active Member'].includes(existing.role) || ['Member','Active Member'].includes(role)))
            throw new RosterError('This person is already on the roster.');
          next = existing ? next.map(m=>m===existing ? {...m,role} : m)
            : [...next,{memberId:'preview-'+Date.now(),clubId:club,clubName,email,name,role,status:'Active'}];
        }
        if (outgoing) next = leader && task.action!=='remove'
          ? next.map(m=>m===outgoing ? {...m,role:'Active Member'} : m) : next.filter(m=>m!==outgoing);
        onSaved(next);
      } else {
        await saveClubPerson(club,name,email,role,task.member ? {member:task.member,action:task.action} : undefined);
        onSaved();
      }
      dialog.current?.close();
      setNotice(demo ? 'Demo roster updated for this preview.' : 'Club roster updated.');
    } catch(err) {
      setError(err instanceof RosterError ? err.message : 'Save could not be confirmed. Refresh the roster before retrying.');
    } finally { setSaving(false); }
  };
  return <>
    <div className="flex flex-wrap gap-2">
      <button type="button" className={button+' bg-[#0033a1] text-white'} onClick={()=>start({action:'member'})}>Add member</button>
      <button type="button" className={button+' bg-teal-800 text-white'} onClick={()=>start({action:'leader'})}>Add leader</button>
    </div>
    {notice && <p role="status" className="text-sm text-teal-800">{notice}</p>}
    {rows.length>0 && <details className="rounded-xl border border-slate-200 bg-white">
      <summary className="cursor-pointer p-4 text-sm font-bold text-blue-900">Remove or replace members and leaders</summary>
      {rows.map(member=><div key={member.memberId} className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 p-4 text-sm">
        <div className="min-w-0 [overflow-wrap:anywhere]"><strong>{member.name}</strong> · {member.role}<br/>{member.email}</div>
        {rosterEmail(actor)===rosterEmail(member.email) ? 'Your account' :
          <div className="flex flex-wrap gap-2">
            {member.role!=='Faculty Advisor' && <button type="button" className={button+' bg-blue-50 text-blue-900'} onClick={()=>start({action:'replace',member})}>Replace</button>}
            {!['Member','Active Member'].includes(member.role) && <button type="button" className={button+' bg-amber-100 text-amber-950'} onClick={()=>start({action:'demote',member})}>Remove leadership</button>}
            <button type="button" className={button+' bg-red-50 text-red-800'} onClick={()=>start({action:'remove',member})}>Remove member</button>
          </div>}
      </div>)}
    </details>}
    <dialog ref={dialog} onCancel={e=>{if(saving)e.preventDefault()}} onClose={()=>setTask(null)}
      aria-labelledby="club-change-heading" className="m-auto w-[calc(100%-2rem)] max-w-md rounded-3xl bg-white p-5 text-slate-900 backdrop:bg-slate-950/60">
      {task && <form className="space-y-4 text-sm" onSubmit={submit}>
        <h3 id="club-change-heading" className="text-xl font-bold">{labels[task.action]} · {clubName}</h3>
        {outgoing && <div className="rounded-xl bg-slate-100 p-3 [overflow-wrap:anywhere]">
          <strong>{outgoing.name} · {outgoing.role}</strong><p>{outgoing.email}</p>
          <p className="mt-2">{leader && task.action!=='remove' ? 'The outgoing leader stays a regular member.' : 'All matching active entries and leadership in this club will be removed.'} Other clubs and platform admin access stay unchanged.</p>
        </div>}
        {needsPerson && <>
          {outgoing && <p>Replacement role · {outgoing.role}</p>}
          <label className="block font-semibold">Full name<input className={field} name="name" required maxLength={120}/></label>
          <label className="block font-semibold">CUNY email<input className={field} type="email" name="email" required maxLength={254}/></label>
          {task.action==='leader' && <>
            <label className="block font-semibold">Leadership role<select className={field} name="role">{roles.map(r=><option key={r}>{r}</option>)}</select></label>
            <p>This grants club management access. Enter an existing member’s email to promote them.</p>
          </>}
        </>}
        {error && <p role="alert" className="text-red-800">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className={button+' border border-slate-300'} disabled={saving} onClick={()=>dialog.current?.close()}>Cancel</button>
          <button disabled={saving} className={button+' text-white '+(outgoing?'bg-red-700':'bg-blue-800')}>{saving?'Saving…':(outgoing?'Confirm ':'')+labels[task.action]}</button>
        </div>
      </form>}
    </dialog>
  </>;
}
