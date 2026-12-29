import React, { useState } from 'react';

const answers = [
  [/ticket|admin|support/i, 'Open Support Tickets in your member or leader dashboard. Choose New Ticket, select a recipient and submit. Return to the same tab to check its status.'],
  [/join|membership/i, 'Open Explore Clubs, select a club and request to join. Track your request in Browse & My Requests.'],
  [/calendar|event|meeting/i, 'Open Campus Events and choose an event to see its date, location and available attendance options.'],
  [/forum|reply/i, 'Open your member dashboard, select your club and choose Club Forum to start a discussion or reply.'],
  [/accessibility|contrast|spacing/i, 'Use Accessibility to change contrast, text size, spacing and motion.'],
] as const;

export function HelpPreview() {
  const [question,setQuestion] = useState('');
  const [response,setResponse] = useState('');
  return <details className="mb-2 max-w-xs">
    <summary className="cursor-pointer">Hub chat preview</summary>
    <p className="my-2">Sample answers only. No AI service. Try asking how to join a club or send a ticket.</p>
    <form onSubmit={event=>{
      event.preventDefault();
      setResponse(answers.find(([pattern])=>pattern.test(question))?.[1] ?? 'Try asking about membership, tickets, events, forums or accessibility.');
      setQuestion('');
    }}>
      <label>Ask about the Hub<input className="my-1 w-full rounded p-2 text-slate-900 bg-white" value={question} maxLength={150} required onChange={event=>setQuestion(event.target.value)} /></label>
      <button className="underline p-1" type="submit">Ask</button>
    </form>
    <p role="status" className="my-2">{response}</p>
  </details>;
}
