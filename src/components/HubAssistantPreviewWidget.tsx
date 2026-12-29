import React, { useState } from 'react';
import { MessageCircle, X, Sparkles, Send } from 'lucide-react';

interface ChatMessage {
  id: string;
  role: 'assistant' | 'user';
  text: string;
}

const PRESET_QA: Array<{ question: string; keywords: string[]; answer: string }> = [
  {
    question: 'How do I join a club?',
    keywords: ['join', 'club', 'member', 'apply', 'register'],
    answer:
      'Go to Explore Clubs, click any club you are interested in, and select "Join Club" to submit a request with your CUNY email. Once a club officer approves it, you will be added to the club roster.',
  },
  {
    question: 'How do I sign in with my CUNY email?',
    keywords: ['sign in', 'login', 'code', 'otp', 'email', 'verify'],
    answer:
      'Click "Sign In" in the top bar, enter your @login.cuny.edu, @cuny.edu, or @stu-mail.sps.cuny.edu email, and enter the 6-digit verification code sent to your inbox (check your Outlook Junk folder if it does not arrive within a minute).',
  },
  {
    question: 'Where can I find upcoming events & Zoom links?',
    keywords: ['event', 'calendar', 'zoom', 'meeting', 'schedule', 'ics'],
    answer:
      'Open Campus Events to view the shared calendar in Month or mobile Agenda view. Events with a Zoom link show a direct "Join Zoom" button, and you can export any event to Google Calendar, Outlook, or .ics.',
  },
  {
    question: 'Where are club videos, photos, and meeting minutes?',
    keywords: ['video', 'photo', 'minute', 'doc', 'media', 'caption', 'vtt'],
    answer:
      'Open any club page under Explore Clubs and scroll to the Videos, Photo Gallery, and Minutes & Docs section. Videos support .vtt closed captions, and club leaders can upload files from their Club Leader Workspace.',
  },
  {
    question: 'How do club leaders contact Student Life?',
    keywords: ['ticket', 'support', 'student life', 'parsh', 'admin', 'help', 'budget'],
    answer:
      'Club leaders can open the Club Leader Workspace and click the "Support Tickets" tab to send a request directly to a specific Student Life admin and track its status.',
  },
];

function matchAnswer(input: string): string {
  const lower = input.toLowerCase();
  for (const item of PRESET_QA) {
    if (item.keywords.some((kw) => lower.includes(kw))) {
      return item.answer;
    }
  }
  return 'This is an interactive preview with preloaded answers (live AI responses are paused until CUNY IT approves API hosting). Try one of the quick questions below, or contact Student Life via Support Tickets!';
}

export function HubAssistantPreviewWidget() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Hi! I’m the Hub Assistant (Interactive Preview). Ask a question or tap a topic below to see how our accessibility & student help chatbot works.',
    },
  ]);

  const sendQuestion = (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed) return;
    const now = Date.now();
    setMessages((prev) => [
      ...prev,
      { id: `u-${now}`, role: 'user', text: trimmed },
      { id: `a-${now + 1}`, role: 'assistant', text: matchAnswer(trimmed) },
    ]);
    setInput('');
  };

  return (
    <div className="fixed bottom-4 right-4 z-[9000] font-sans">
      {open ? (
        <section
          aria-label="Hub Assistant Interactive Preview"
          className="w-[min(92vw,370px)] rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden flex flex-col max-h-[75vh]"
        >
          <header className="on-dark bg-gradient-to-r from-[#001d52] to-[#0033a1] text-white px-4 py-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <h2 className="text-sm font-bold leading-tight truncate">Hub Assistant</h2>
                <p className="text-[11px] text-blue-100 truncate">Interactive Preview · Preloaded Q&amp;A</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close Hub Assistant"
              className="grid size-10 place-items-center rounded-full text-white hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </header>

          <div
            aria-live="polite"
            className="flex-1 overflow-y-auto p-3.5 space-y-2.5 bg-slate-50 text-xs"
          >
            {messages.map((m) => (
              <div
                key={m.id}
                className={`p-2.5 rounded-xl leading-relaxed ${
                  m.role === 'user'
                    ? 'ml-8 bg-[#0033A1] text-white'
                    : 'mr-6 bg-white border border-slate-200 text-slate-800'
                }`}
              >
                {m.text}
              </div>
            ))}
          </div>

          <div className="px-3 py-2 bg-white border-t border-slate-200 flex flex-wrap gap-1.5">
            {PRESET_QA.slice(0, 3).map((item) => (
              <button
                key={item.question}
                type="button"
                onClick={() => sendQuestion(item.question)}
                className="text-[11px] font-semibold px-2.5 py-1.5 rounded-full bg-blue-50 hover:bg-blue-100 text-[#0033A1] border border-blue-200 cursor-pointer transition-colors"
              >
                {item.question}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendQuestion(input);
            }}
            className="p-2.5 bg-white border-t border-slate-200 flex items-center gap-2"
          >
            <label htmlFor="hub-assistant-input" className="sr-only">
              Ask a question
            </label>
            <input
              id="hub-assistant-input"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about clubs, events, or sign-in..."
              className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0033A1]"
            />
            <button
              type="submit"
              aria-label="Send question"
              className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#0033A1] hover:bg-blue-800 text-white cursor-pointer"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>
        </section>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open Hub Assistant interactive preview"
          className="on-dark min-h-[48px] px-4 py-2.5 rounded-full bg-[#0033A1] hover:bg-blue-800 text-white shadow-lg border border-blue-400/40 flex items-center gap-2 text-xs font-bold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#0033A1]"
        >
          <MessageCircle className="w-4 h-4 text-amber-300" aria-hidden="true" />
          <span>Hub Assistant</span>
        </button>
      )}
    </div>
  );
}
