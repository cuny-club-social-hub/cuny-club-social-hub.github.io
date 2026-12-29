import React, {useEffect, useRef, useState} from 'react';
import {MessageCircle, Minus, Send, Sparkles, RotateCcw} from 'lucide-react';

const answers = [
  [/status|resolved/i, 'New tickets start as Open. Student Life admins can move them to In Progress, Resolved or Closed. The status filter only changes which tickets you see.'],
  [/ticket|admin|support/i, 'Choose Support Tickets → New Ticket in the member or leader dashboard. Use Send to for a specific Level 3 admin or leave it with Student Life. Demo tickets stay in the preview.'],
  [/governance|budget|advisor/i, 'In Clubs, Channels & Events, select a club and edit its governance settings. Demo changes reset on refresh.'],
  [/video|caption/i, 'Leaders can upload videos under Media & Minutes. English captions are generated on your device for uploaded videos. For video links, check captions on the hosting site.'],
  [/join|membership/i, 'Open Explore Clubs, pick a club and request to join. Track the request under Browse & My Requests.'],
  [/calendar|event|meeting/i, 'Open Campus Events and choose an event to see its date, location and attendance options.'],
  [/forum|reply/i, 'Open your member dashboard, select your club and choose Club Forum to start a discussion or reply.'],
  [/accessibility|contrast|spacing/i, 'Use Accessibility to change contrast, text size, spacing and motion.'],
  [/^(hello|hi|hey)\b/i,'Hi! What would you like to do in the Hub?'],
] as const;

export function HelpPreview() {
  const [open,setOpen] = useState(false);
  const [draft,setDraft] = useState('');
  const [history,setHistory] = useState<string[]>([]);
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const viewport = window.visualViewport;
    const element = panel.current;
    if (!viewport || !element || !open) return;
    // Mobile keyboards can shrink the visual viewport without resizing the layout.
    const fit = () => {
      element.style.setProperty('--chat-height', viewport.height + 'px');
      element.style.setProperty('--chat-offset', Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) + 'px');
      element.toggleAttribute('data-compact', viewport.height < 390);
    };
    fit();
    viewport.addEventListener('resize',fit);
    viewport.addEventListener('scroll',fit);
    return ()=>{
      viewport.removeEventListener('resize',fit);
      viewport.removeEventListener('scroll',fit);
      element.style.removeProperty('--chat-height');
      element.style.removeProperty('--chat-offset');
      element.removeAttribute('data-compact');
    };
  },[open]);
  const launch = useRef<HTMLButtonElement>(null);
  useEffect(()=>{
    if (open) input.current?.focus({preventScroll:true});
    if (log.current) log.current.scrollTop=log.current.scrollHeight;
  },[open,history]);
  function ask(value:string){
    if (!value.trim()) return;
    const reply = answers.find(([pattern])=>pattern.test(value))?.[1] ?? 'I can help with clubs, tickets, events, videos, forums and accessibility. Which would you like to explore?';
    setHistory(previous=>[...previous,value.trim(),reply]);
    setDraft('');
  }
  function close(){
    setOpen(false);
    requestAnimationFrame(()=>launch.current?.focus());
  }
  return <div ref={panel} className="hub-chat [&[inert]]:hidden fixed z-[99999] font-sans text-sm text-slate-900">
    {!open ? <button ref={launch} type="button" onClick={()=>setOpen(true)} className="flex items-center gap-2 rounded-full bg-[#0033A1] px-5 py-3 font-bold text-white shadow-lg hover:bg-blue-800">
      <MessageCircle size={20}/> Ask the Hub
    </button> :
    <section aria-label="Hub chat preview" className="flex flex-col hub-chat-window overflow-hidden rounded-3xl bg-white border border-slate-200 shadow-2xl"
      onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();close()}}}>
      <header className="on-dark flex items-center gap-1 sm:gap-3 bg-gradient-to-r from-[#002569] to-[#003ebc] text-white p-4">
        <span className="hidden sm:block rounded-xl bg-white/15 p-2 text-amber-300"><Sparkles size={22}/></span>
        <div className="flex-1"><h2 className="font-bold text-base">Hub assistant</h2><p className="text-xs text-blue-100">Preview · Preset answers</p></div>
        <button aria-label="Clear conversation" onClick={()=>{setHistory([]);setDraft('')}} className="grid size-11 place-items-center shrink-0"><RotateCcw size={17}/></button>
        <button aria-label="Minimize chat" onClick={close} className="grid size-11 place-items-center shrink-0"><Minus size={20}/></button>
      </header>
      <div ref={log} role="log" aria-label="Conversation" className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 bg-slate-50 space-y-3">
        <p className="text-xs font-bold text-blue-800">Hub assistant</p>
        <p className="bg-white border border-slate-200 rounded-2xl rounded-tl-sm p-3 mr-6">Hi! I can help you find your way around the Club Social Hub. What would you like to do?</p>
        {!history.length && ['Join a club','Submit a ticket','Find events','Add video captions'].map(q=>
          <button className="mr-2 mb-2 rounded-full border border-blue-200 bg-white px-3 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-50" key={q} onClick={()=>ask(q)}>{q}</button>)}
        {history.map((message,index)=><p key={index} className={'[overflow-wrap:anywhere] rounded-2xl p-3 leading-relaxed '+(index%2?'mr-6 bg-white border border-slate-200 rounded-tl-sm':'ml-auto w-fit max-w-[85%] bg-[#0033A1] text-white rounded-br-sm')}>
          <span className="sr-only">{index%2?'Assistant. ':'You. '}</span>{message}</p>)}
      </div>
      <form className="p-3 border-t border-slate-200" onSubmit={e=>{e.preventDefault(); ask(draft)}}>
        <div className="hub-chat-reply flex items-center gap-2 border border-slate-300 rounded-2xl p-1.5">
          <input ref={input} aria-label="Ask about the Hub" placeholder="Ask about the Hub…" className="flex-1 min-w-0 px-2 text-base" value={draft} maxLength={300} onChange={e=>setDraft(e.target.value)} />
          <button aria-label="Send message" disabled={!draft.trim()} className="bg-[#0033A1] disabled:bg-slate-400 text-white rounded-xl p-3"><Send size={17}/></button>
        </div>
        <p className="text-center text-xs text-slate-500 mt-2">Local preview · No live AI connection</p>
      </form>
    </section>}
  </div>
}
