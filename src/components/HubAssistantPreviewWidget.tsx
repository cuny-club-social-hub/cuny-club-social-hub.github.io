import React, { useEffect, useRef, useState } from 'react';
import { MessageCircle, X, Sparkles, Send, RotateCcw } from 'lucide-react';

interface ChatMessage {
  id: string;
  role: 'assistant' | 'user';
  text: string;
}

interface QaTopic {
  id: string;
  question: string;
  keywords: string[];
  answer: string;
  followUps: string[];
}

const QA_TOPICS: QaTopic[] = [
  {
    id: 'join',
    question: 'How do I join a club?',
    keywords: ['join', 'club', 'member', 'apply', 'register'],
    answer:
      'Open Explore Clubs, select any club, and click "Join Club" with your CUNY email. Once a club officer approves your request, you are added to the roster.',
    followUps: ['How do I sign in with my CUNY email?', 'Where can I find upcoming events & Zoom links?'],
  },
  {
    id: 'signin',
    question: 'How do I sign in with my CUNY email?',
    keywords: ['sign in', 'login', 'code', 'otp', 'email', 'verify'],
    answer:
      'Click "Sign In" at the top, enter your @login.cuny.edu, @cuny.edu, or @stu-mail.sps.cuny.edu email, and enter the 6-digit code sent to your inbox (check your Outlook Junk folder if needed).',
    followUps: ['How do club leaders contact Student Life?', 'Where are club videos, photos, and minutes?'],
  },
  {
    id: 'events',
    question: 'Where can I find upcoming events & Zoom links?',
    keywords: ['event', 'calendar', 'zoom', 'meeting', 'schedule', 'ics'],
    answer:
      'Go to Campus Events for the shared calendar (Month or mobile Agenda view). Events with a Zoom link show a "Join Zoom" button, and you can export to Google Calendar, Outlook, or .ics.',
    followUps: ['How do I join a club?', 'Where are club videos, photos, and minutes?'],
  },
  {
    id: 'media',
    question: 'Where are club videos, photos, and minutes?',
    keywords: ['video', 'photo', 'minute', 'doc', 'media', 'caption', 'vtt'],
    answer:
      'Open any club page under Explore Clubs and scroll to Videos, Photo Gallery, and Minutes & Docs. Videos support .vtt closed captions, and club leaders can upload files from their Club Leader Workspace.',
    followUps: ['How do club leaders contact Student Life?', 'What accessibility tools are available?'],
  },
  {
    id: 'tickets',
    question: 'How do club leaders contact Student Life?',
    keywords: ['ticket', 'support', 'student life', 'parsh', 'admin', 'help', 'budget'],
    answer:
      'Club leaders can open the Club Leader Workspace → Support Tickets tab to send a request directly to a specific Student Life admin and track its status.',
    followUps: ['What accessibility tools are available?', 'Where can I find upcoming events & Zoom links?'],
  },
  {
    id: 'a11y',
    question: 'What accessibility tools are available?',
    keywords: ['access', 'contrast', 'font', 'screen reader', 'voiceover', 'caption', 'wcag'],
    answer:
      'Click the Accessibility button in the top banner to adjust text size, contrast, brightness, reading spacing, and reduced motion. All videos support .vtt closed captions and keyboard navigation.',
    followUps: ['How do I join a club?', 'How do I sign in with my CUNY email?'],
  },
];

const INITIAL_MESSAGE: ChatMessage = {
  id: 'welcome',
  role: 'assistant',
  text: 'Hi! I’m the Hub Assistant (Interactive Preview). Ask a question or tap a topic below to explore the Hub.',
};

const DEFAULT_SUGGESTIONS = [
  'How do I join a club?',
  'Where can I find upcoming events & Zoom links?',
  'What accessibility tools are available?',
];

function resolveQa(input: string): { answer: string; followUps: string[] } {
  const lower = input.toLowerCase();
  const exact = QA_TOPICS.find((t) => t.question.toLowerCase() === lower);
  if (exact) return { answer: exact.answer, followUps: exact.followUps };
  for (const topic of QA_TOPICS) {
    if (topic.keywords.some((kw) => lower.includes(kw))) {
      return { answer: topic.answer, followUps: topic.followUps };
    }
  }
  return {
    answer:
      'This is an interactive preview with preloaded answers (live AI responses are paused until CUNY IT approves API hosting). Try one of the suggested questions below!',
    followUps: DEFAULT_SUGGESTIONS,
  };
}

export function HubAssistantPreviewWidget() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([INITIAL_MESSAGE]);
  const [suggestions, setSuggestions] = useState<string[]>(DEFAULT_SUGGESTIONS);
  const [isTyping, setIsTyping] = useState(false);
  const typingTimerRef = useRef<number | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages, isTyping, open]);

  useEffect(() => () => { if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current); }, []);

  const sendQuestion = (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || isTyping) return;
    const now = Date.now();
    const { answer, followUps } = resolveQa(trimmed);
    setMessages((prev) => [...prev, { id: `u-${now}`, role: 'user', text: trimmed }]);
    setInput('');
    setIsTyping(true);
    typingTimerRef.current = window.setTimeout(() => {
      setMessages((prev) => [...prev, { id: `a-${now + 1}`, role: 'assistant', text: answer }]);
      setSuggestions(followUps);
      setIsTyping(false);
    }, 450);
  };

  const handleReset = () => {
    if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
    setIsTyping(false);
    setMessages([INITIAL_MESSAGE]);
    setSuggestions(DEFAULT_SUGGESTIONS);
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
                <p className="text-[11px] text-blue-100 truncate">Interactive Q&amp;A Preview</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleReset}
                aria-label="Reset conversation"
                title="Reset conversation"
                className="grid size-9 place-items-center rounded-full text-white hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close Hub Assistant"
                className="grid size-9 place-items-center rounded-full text-white hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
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
            {isTyping && (
              <div className="mr-6 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-500">
                <span className="size-1.5 rounded-full bg-[#0033A1] animate-bounce [animation-delay:0ms]" />
                <span className="size-1.5 rounded-full bg-[#0033A1] animate-bounce [animation-delay:150ms]" />
                <span className="size-1.5 rounded-full bg-[#0033A1] animate-bounce [animation-delay:300ms]" />
                <span className="sr-only">Hub Assistant is typing</span>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <div className="px-3 py-2 bg-white border-t border-slate-200 flex flex-wrap gap-1.5">
            {suggestions.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => sendQuestion(q)}
                className="text-[11px] font-semibold px-2.5 py-1.5 rounded-full bg-blue-50 hover:bg-blue-100 text-[#0033A1] border border-blue-200 cursor-pointer transition-colors text-left"
              >
                {q}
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
