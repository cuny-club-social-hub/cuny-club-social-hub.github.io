import {HelpPreview} from './HelpPreview';
import { AdminSupportTicketsPanel } from './AdminSupportTicketsPanel';
import { demoRole } from '../lib/supabaseClient';
import { containModalFocus } from '../lib/containModalFocus';
import React, { useState, useEffect, useMemo } from 'react';
import {
  Users,
  X,
  Calendar,
  Pin,
  HelpCircle,
  BookOpen,
  MessageSquare,
  FolderOpen,
  Megaphone,
  CheckCircle2,
  Compass,
  LogOut,
  ArrowLeft,
  Clock,
  MapPin,
  Send,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { ecosystemStore, EcosystemUser } from '../data/ecosystemStore';
import { ClubDiscoveryItem, CLUBS_DATA } from '../data/clubDiscoveryData';
import { ClubCommunityToolsPanel } from './ClubCommunityToolsPanel';
import {
  getGoogleCalendarUrl,
  getOutlookCalendarUrl,
  getAllowedRsvpModes,
  isEventUpcoming,
  formatEventLocationLabel,
} from '../utils/schoolCalendarSync';
import { campusDate } from '../utils/calendarDates';

interface MemberDashboardModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: EcosystemUser;
  onOpenJoinClub?: (club: ClubDiscoveryItem) => void;
  isPageMode?: boolean;
  initialClubId?: string;
  initialTab?: 'overview' | 'directory' | 'tickets' | 'questions' | 'forums' | 'blog' | 'resources' | 'broadcasts';
}

export function MemberDashboardModal({
  isOpen,
  onClose,
  currentUser,
  onOpenJoinClub,
  isPageMode = false,
  initialClubId,
  initialTab,
}: MemberDashboardModalProps) {
  const [version, setVersion] = useState(0);
  const [selectedClubId, setSelectedClubId] = useState<string>(initialClubId || '');
  const [activeTab, setActiveTab] = useState<
    'overview' | 'directory' | 'tickets' | 'questions' | 'forums' | 'blog' | 'resources' | 'broadcasts'
  >(initialTab || 'overview');
  const [notice, setNotice] = useState<string | null>(null);
  const [dirSearch, setDirSearch] = useState('');
  const tabRowRef = React.useRef<HTMLDivElement>(null);
  const bodyRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0, behavior: 'auto' });
  }, [activeTab]);

  useEffect(() => {
    return ecosystemStore.subscribe(() => setVersion((v) => v + 1));
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen && !isPageMode) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, isPageMode, onClose]);

  const myClubs = useMemo(() => {
    if (currentUser.verifiedClubIds) return CLUBS_DATA.filter(c => currentUser.verifiedClubIds?.includes(c.clubId));
    const enrolled = ecosystemStore.getUserMemberClubs(currentUser.email);
    if (enrolled.length > 0) return enrolled;
    if (currentUser.userId === 'demo-student-generic') {
      return CLUBS_DATA.filter((c) => c.clubId === 'club-ai');
    }
    return [];
  }, [currentUser.email, currentUser.userId, currentUser.verifiedClubIds, isOpen, version]);

  const activeClub = myClubs.find((c) => c.clubId === selectedClubId) || myClubs[0] || null;

  useEffect(() => {
    if (!isOpen) return;
    if (initialClubId && myClubs.some((c) => c.clubId === initialClubId)) {
      setSelectedClubId(initialClubId);
    } else if (myClubs.length > 0 && !myClubs.some((c) => c.clubId === selectedClubId)) {
      setSelectedClubId(myClubs[0].clubId);
    } else if (myClubs.length === 0) {
      setSelectedClubId('');
    }
    if (initialTab && (myClubs.length > 0 || initialTab === 'directory')) {
      setActiveTab(initialTab);
    } else if (myClubs.length === 0) {
      setActiveTab('directory');
    }
  }, [isOpen, myClubs, selectedClubId, initialClubId, initialTab]);

  if (!isOpen) return null;

  const pinnedAnnouncements = ecosystemStore.getAnnouncements().filter((a) => a.pinned);
  const clubEvents = activeClub
    ? ecosystemStore
        .getClubEvents(activeClub.clubId)
        .filter((ev) => isEventUpcoming(ev, campusDate(), Date.now()))
        .sort((a, b) => a.date.localeCompare(b.date))
    : [];
  const clubBroadcasts = activeClub ? ecosystemStore.getBroadcasts(activeClub.clubId) : [];
  const clubForumThreads = activeClub ? ecosystemStore.getForumThreads(activeClub.clubId) : [];
  const clubPublishedBlogs = activeClub ? ecosystemStore.getBlogPosts(activeClub.clubId, true) : [];
  const myJoinRequests = ecosystemStore
    .getJoinRequests()
    .filter((r) => r.studentEmail.toLowerCase() === currentUser.email.toLowerCase());
  const allActiveClubs = ecosystemStore.getActiveCatalogClubs().filter((c) => {
    const q = dirSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.category.toLowerCase().includes(q) ||
      c.shortCode.toLowerCase().includes(q)
    );
  });

  const showToast = (msg: string) => {
    setNotice(msg);
    setVersion((v) => v + 1);
    setTimeout(() => setNotice(null), 3500);
  };

  const handleRsvp = (eventId: string, clubId: string, mode: 'In-Person' | 'Online') => {
    ecosystemStore.toggleEventRsvp(eventId, clubId, currentUser.email, currentUser.name, mode);
    showToast(`RSVP confirmed (${mode}) for event!`);
  };

  const handleCancelRsvp = (eventId: string) => {
    ecosystemStore.cancelEventRsvp(eventId, currentUser.email);
    showToast('RSVP cancelled.');
  };

  const handleQuickJoin = async (club: ClubDiscoveryItem) => {
    if (onOpenJoinClub) {
      onOpenJoinClub(club);
      return;
    }
    const saved = await ecosystemStore.submitJoinRequest({
      clubId: club.clubId,
      clubName: club.name,
      studentName: currentUser.name,
      studentEmail: currentUser.email,
      major: currentUser.departmentOrMajor || 'CUNY SPS Student',
      interestReason: 'Applying directly from Member Hub.',
    });
    if (!saved) return showToast('Could not submit the request. Check your sign-in and CUNY email, then try again.');
    showToast(`Membership request submitted for ${club.name}!`);
  };

  return (
    <div
      aria-label="Member Dashboard"
      ref={isPageMode ? undefined : containModalFocus}
      role={isPageMode ? 'main' : 'dialog'}
      id={isPageMode ? 'main-content' : undefined}
      tabIndex={-1}
      aria-modal={isPageMode ? undefined : true}
      onClick={(e) => {
        if (!isPageMode && e.target === e.currentTarget) onClose();
      }}
      className={
        isPageMode
          ? 'min-h-screen bg-slate-100 flex items-start justify-center p-0 sm:p-4 md:p-6 font-sans'
          : 'fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200 font-sans'
      }
    >
      {demoRole && !isPageMode && <HelpPreview />}
      <div
        className={`relative w-full max-w-6xl bg-white rounded-none sm:rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col ${
          isPageMode ? 'min-h-[85vh] my-auto' : 'h-[100dvh] sm:h-[90vh] max-h-[100dvh] sm:max-h-[90vh]'
        }`}
      >
        {/* Top Member Header + My Clubs Switcher */}
        <div className="p-4 sm:p-5 bg-gradient-to-r on-dark from-[#0033A1] via-[#0033A1] to-[#011D49] text-white shrink-0">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#FFB71B]/15 border border-[#FFB71B]/40 flex items-center justify-center text-[#FFB71B] shrink-0">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base sm:text-lg font-bold tracking-tight">Student Member Hub</h3>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-400/20 text-sky-200 border border-sky-300/30">
                    {currentUser.name} · Member
                  </span>
                </div>
                <p className="text-xs text-slate-300">
                  {myClubs.length > 0
                    ? `Active member of ${myClubs.length} student organization${myClubs.length === 1 ? '' : 's'}`
                    : 'Browse clubs below and send a join request to add clubs to your home dashboard'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-center">
              <div className="flex items-center gap-2 bg-white/10 border border-white/20 rounded-xl px-2.5 py-1.5 text-xs">
                <span className="text-[11px] font-bold text-[#FFB71B]">My Clubs:</span>
                {myClubs.length > 0 && activeClub ? (
                  <select
                    aria-label="Switch active club"
                    value={activeClub.clubId}
                    onChange={(e) => setSelectedClubId(e.target.value)}
                    className="bg-transparent text-white font-bold text-xs focus:outline-none cursor-pointer max-w-[200px]"
                  >
                    {myClubs.map((c) => (
                      <option key={c.clubId} value={c.clubId} className="text-slate-900">
                        {c.name} ({c.shortCode})
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="text-xs font-semibold text-slate-200">No enrolled clubs yet</span>
                )}
              </div>

              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-full text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                aria-label="Close Member Hub"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>

        {/* Pinned Admin Announcements (A-07) */}
        {pinnedAnnouncements.length > 0 && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-2.5 space-y-1 shrink-0">
            {pinnedAnnouncements.map((ann) => (
              <div key={ann.id} className="flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
                <div className="flex items-center gap-2">
                  <Pin className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span className="px-1.5 py-0.5 rounded bg-amber-200/80 text-[10px] font-bold uppercase">{ann.priority}</span>
                  <strong className="font-bold">{ann.title}:</strong>
                  <span>{ann.message}</span>
                </div>
                {ann.deadline && <span className="text-[11px] font-mono text-amber-800">Deadline: {ann.deadline}</span>}
              </div>
            ))}
          </div>
        )}

        <div className="sr-only" role="status" aria-atomic="true">{notice}</div>
        {notice && (
          <div className="bg-emerald-600 text-white text-xs font-semibold px-6 py-2.5 flex items-center gap-2 shrink-0">
            <CheckCircle2 className="w-4 h-4" />
            <span>{notice}</span>
          </div>
        )}

        {/* Member Navigation Tabs with Scroll Cues */}
        <div className="relative border-b border-slate-200 bg-slate-50 shrink-0">
          <div className="flex items-center justify-between px-3 pt-1.5 pb-0.5 sm:hidden text-[10px] font-semibold text-slate-500">
            <span>Club Navigation</span>
            <span className="inline-flex items-center gap-0.5 text-[#0033A1]">
              <span>Swipe tabs</span>
              <ChevronRight className="w-3 h-3" />
            </span>
          </div>
          <div className="relative flex items-center">
            <button
              type="button"
              onClick={() => tabRowRef.current?.scrollBy({ left: -160, behavior: 'smooth' })}
              className="hidden sm:flex items-center justify-center w-7 h-9 text-slate-500 hover:text-slate-900 shrink-0 cursor-pointer"
              aria-label="Scroll tabs left"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div
              ref={tabRowRef}
              className="flex flex-1 text-xs font-semibold px-2 sm:px-1 gap-1 sm:gap-2 pt-1 overflow-x-auto no-scrollbar flex-nowrap scroll-smooth pr-8 sm:pr-2"
            >
              {[
                { id: 'overview', label: 'Club Home & Events', icon: Calendar },
                { id: 'directory', label: `Browse & My Requests (${myJoinRequests.length})`, icon: Compass },
                { id: 'tickets', label: 'Support Tickets', icon: HelpCircle },
                { id: 'questions', label: 'Ask Officers', icon: HelpCircle },
                { id: 'forums', label: 'Club Forum', icon: MessageSquare },
                { id: 'blog', label: 'Blog & Comments', icon: BookOpen },
                { id: 'resources', label: 'Club Resources', icon: FolderOpen },
                { id: 'broadcasts', label: `Broadcasts (${clubBroadcasts.length})`, icon: Megaphone },
              ].map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id as any)}
                    className={`shrink-0 whitespace-nowrap py-2.5 px-3 sm:px-4 border-b-2 transition-all flex items-center gap-1.5 rounded-t-lg cursor-pointer ${
                      activeTab === tab.id
                        ? 'border-[#0033A1] text-[#0033A1] bg-white shadow-xs font-bold'
                        : 'border-transparent text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
            <div className="pointer-events-none absolute right-0 sm:right-7 top-0 bottom-0 w-8 bg-gradient-to-l from-slate-50 to-transparent" />
            <button
              type="button"
              onClick={() => tabRowRef.current?.scrollBy({ left: 160, behavior: 'smooth' })}
              className="hidden sm:flex items-center justify-center w-7 h-9 text-slate-500 hover:text-slate-900 shrink-0 cursor-pointer relative z-10"
              aria-label="Scroll tabs right"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div ref={bodyRef} className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-6">
          {!activeClub && activeTab !== 'tickets' && activeTab !== 'directory' && (
            <div className="p-6 rounded-2xl border border-amber-200 bg-amber-50 text-center space-y-3">
              <h4 className="text-sm font-bold text-amber-950">Club Membership Required</h4>
              <p className="text-xs text-amber-900 max-w-lg mx-auto">
                Each student can only view and participate in clubs where they are an active roster member or have an approved join request. Request to join a club under Browse &amp; My Requests, or have an Admin/Officer add you to the club roster.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('directory')}
                className="on-dark px-4 py-2 rounded-xl bg-[#0033A1] hover:bg-[#011D49] text-white text-xs font-bold cursor-pointer"
              >
                Browse Campus Clubs &amp; Request Access
              </button>
            </div>
          )}

          {activeTab === 'tickets' && (
            <AdminSupportTicketsPanel key={activeClub?.clubId} mode="requester"
              currentUserName={currentUser.name} currentUserEmail={currentUser.email}
              clubId={activeClub?.clubId} clubName={activeClub?.name} />
          )}
          {activeClub && activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Club Header Card */}
              <div className="p-5 rounded-2xl border border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600">{activeClub.category}</span>
                  <h4 className="text-lg font-extrabold text-slate-900 mt-0.5">{activeClub.name}</h4>
                  <p className="text-xs text-slate-600 mt-1 max-w-2xl">{activeClub.description}</p>
                </div>
                <div className="flex flex-wrap gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveTab('questions')}
                    className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                  >
                    Ask a Question
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('directory')}
                    className="px-3.5 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-bold cursor-pointer"
                  >
                    Browse Campus Clubs
                  </button>
                </div>
              </div>

              {/* Latest Broadcasts */}
              {clubBroadcasts.length > 0 && (
                <div className="space-y-2">
                  <h5 className="text-xs font-bold uppercase tracking-wider text-slate-500">Latest Club Broadcasts</h5>
                  {clubBroadcasts.slice(0, 2).map((bc) => (
                    <div key={bc.id} className="p-3.5 rounded-xl border border-indigo-200 bg-indigo-50/50 text-xs">
                      <div className="font-bold text-indigo-950">{bc.subject}</div>
                      <p className="text-slate-700 mt-0.5">{bc.message}</p>
                    </div>
                  ))}
                </div>
              )}

              {/* Upcoming Events with In-Person / Online / Cancel RSVP (M-08) */}
              <div className="space-y-3">
                <h5 className="text-sm font-bold text-slate-900">
                  Upcoming Events for {activeClub.name} ({clubEvents.length})
                </h5>
                {clubEvents.length === 0 ? (
                  <div className="p-6 text-center bg-slate-50 border border-dashed border-slate-200 rounded-xl text-xs text-slate-500">
                    No events scheduled yet for {activeClub.name}.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {clubEvents.map((ev) => {
                      const rsvps = ecosystemStore.getEventRsvps(ev.eventId);
                      const myRsvp = ecosystemStore.getUserRsvpForEvent(ev.eventId, currentUser.email);
                      const { allowInPerson, allowOnline } = getAllowedRsvpModes(ev.format, ev.location);
                      return (
                        <div key={ev.eventId} className="p-4 rounded-2xl border border-slate-200 bg-white shadow-xs space-y-3 flex flex-col justify-between">
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-xs font-bold text-slate-900">
                              <span>{ev.date}</span>
                              <span>{ev.time} EST</span>
                            </div>
                            <h6 className="font-bold text-sm text-slate-900">{ev.title}</h6>
                            <p className="text-xs text-slate-600 line-clamp-2">{ev.description}</p>
                            <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                              <MapPin className="w-3.5 h-3.5" />
                              <span>{ev.format} · {formatEventLocationLabel(ev.format, ev.location)}</span>
                            </div>
                          </div>

                          <div className="pt-3 border-t border-slate-100 space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="font-bold text-indigo-700">
                                RSVP Count: {rsvps.length}
                              </span>
                              <div className="flex items-center gap-1.5">
                                <a
                                  href={getGoogleCalendarUrl(ev)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  aria-label={`Google Cal — add ${ev.title} to calendar`}
                                  className="text-[11px] font-semibold text-slate-600 hover:underline"
                                >
                                  Google Cal
                                </a>
                                <span>·</span>
                                <a
                                  href={getOutlookCalendarUrl(ev)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  aria-label={`Add ${ev.title} to Outlook Calendar`}
                                  className="text-[11px] font-semibold text-slate-600 hover:underline"
                                >
                                  Outlook
                                </a>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 text-xs">
                              {allowInPerson && (
                                <button
                                  type="button"
                                  aria-label={`RSVP In-Person for ${ev.title}`}
                                  onClick={() => handleRsvp(ev.eventId, ev.clubId, 'In-Person')}
                                  className={`px-2.5 py-1.5 rounded-lg font-bold cursor-pointer ${
                                    myRsvp?.mode === 'In-Person'
                                      ? 'bg-emerald-600 text-white'
                                      : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                                  }`}
                                >
                                  RSVP In-Person
                                </button>
                              )}
                              {allowOnline && (
                                <button
                                  type="button"
                                  aria-label={`RSVP Online for ${ev.title}`}
                                  onClick={() => handleRsvp(ev.eventId, ev.clubId, 'Online')}
                                  className={`px-2.5 py-1.5 rounded-lg font-bold cursor-pointer ${
                                    myRsvp?.mode === 'Online'
                                      ? 'bg-indigo-600 text-white'
                                      : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                                  }`}
                                >
                                  RSVP Online
                                </button>
                              )}
                              {myRsvp && (
                                <button
                                  type="button"
                                  aria-label={`Cancel RSVP for ${ev.title}`}
                                  onClick={() => handleCancelRsvp(ev.eventId)}
                                  className="px-2.5 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 font-semibold cursor-pointer"
                                >
                                  Cancel RSVP
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Latest Blog Stories & Recent Forum Threads (M-01) */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-slate-200">
                <div className="p-4 rounded-2xl border border-slate-200 bg-white space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h5 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <BookOpen className="w-4 h-4 text-indigo-600" />
                      <span>Latest Blog Stories ({clubPublishedBlogs.length})</span>
                    </h5>
                    <button
                      type="button"
                      onClick={() => setActiveTab('blog')}
                      className="text-xs font-bold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                    >
                      Open Blog
                    </button>
                  </div>
                  {clubPublishedBlogs.length === 0 ? (
                    <p className="text-xs text-slate-500">No published stories yet for {activeClub.name}.</p>
                  ) : (
                    <div className="space-y-2">
                      {clubPublishedBlogs.slice(0, 3).map((post) => (
                        <div key={post.id} className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs space-y-1">
                          <div className="font-bold text-slate-900">{post.title}</div>
                          <div className="text-[11px] text-slate-500">
                            By {post.authorName} · {new Date(post.updatedAt).toLocaleDateString()} · {post.comments.length} comment{post.comments.length === 1 ? '' : 's'}
                          </div>
                          <p className="text-slate-600 line-clamp-2">{post.content}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="p-4 rounded-2xl border border-slate-200 bg-white space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h5 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <MessageSquare className="w-4 h-4 text-indigo-600" />
                      <span>Recent Club Forum Threads ({clubForumThreads.length})</span>
                    </h5>
                    <button
                      type="button"
                      onClick={() => setActiveTab('forums')}
                      className="text-xs font-bold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                    >
                      Open Club Forum
                    </button>
                  </div>
                  {clubForumThreads.length === 0 ? (
                    <p className="text-xs text-slate-500">No discussion threads yet. Click Open Club Forum to start one.</p>
                  ) : (
                    <div className="space-y-2">
                      {clubForumThreads.slice(0, 3).map((th) => (
                        <div key={th.id} className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[10px] font-bold">
                              {th.topic}
                            </span>
                            <span className="font-bold text-slate-900">{th.title}</span>
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Started by {th.authorName} · {new Date(th.createdAt).toLocaleDateString()} · {th.replies.length} repl{th.replies.length === 1 ? 'y' : 'ies'}
                          </div>
                          <p className="text-slate-600 line-clamp-2">{th.message}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'directory' && (
            <div className="space-y-6">
              {/* My Requests Tracker (M-03) */}
              <div className="space-y-3">
                <h4 className="text-sm font-bold text-slate-900">My Club Join Requests ({myJoinRequests.length})</h4>
                {myJoinRequests.length === 0 ? (
                  <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500">
                    You have no join applications submitted under {currentUser.email}. Pick a club below to apply!
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {myJoinRequests.map((req) => (
                      <div key={req.id} className="p-3.5 rounded-xl border border-slate-200 bg-white flex items-center justify-between gap-2 text-xs">
                        <div>
                          <div className="font-bold text-slate-900">{req.clubName}</div>
                          <div className="text-[11px] text-slate-500">Submitted {new Date(req.submittedAt).toLocaleDateString()}</div>
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            req.status === 'Approved'
                              ? 'bg-emerald-100 text-emerald-800'
                              : req.status === 'Rejected'
                              ? 'bg-red-100 text-red-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {req.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Directory with Member / Requested Badges (M-02) */}
              <div className="space-y-3 pt-4 border-t border-slate-200">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-slate-900">All Recognized Campus Clubs ({allActiveClubs.length})</h4>
                  <input aria-label="Filter clubs"
                    type="text"
                    placeholder="Filter clubs..."
                    value={dirSearch}
                    onChange={(e) => setDirSearch(e.target.value)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs w-full sm:w-64"
                  />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {allActiveClubs.map((club) => {
                    const statusBadge = ecosystemStore.getUserJoinRequestStatus(currentUser.email, club.clubId);
                    return (
                      <div key={club.clubId} className="p-4 rounded-xl border border-slate-200 bg-white flex flex-col justify-between gap-3 text-xs">
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-bold text-slate-500 uppercase">{club.shortCode}</span>
                            {statusBadge === 'Member' || statusBadge === 'Approved' ? (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                                Member
                              </span>
                            ) : statusBadge === 'Pending' ? (
                              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                                Requested
                              </span>
                            ) : null}
                          </div>
                          <div className="font-bold text-sm text-slate-900 mt-1">{club.name}</div>
                          <p className="text-slate-600 text-[11px] line-clamp-2 mt-1">{club.description}</p>
                        </div>

                        {statusBadge === 'Member' || statusBadge === 'Approved' ? (
                          <button
                            type="button"
                            aria-label={`View ${club.name} in My Clubs`}
                            onClick={() => {
                              setSelectedClubId(club.clubId);
                              setActiveTab('overview');
                            }}
                            className="on-dark w-full py-2 rounded-lg bg-[#0033A1] hover:bg-[#011D49] text-white font-bold text-xs cursor-pointer"
                          >
                            Open in My Clubs
                          </button>
                        ) : statusBadge === 'Pending' ? (
                          <div className="text-center py-1.5 rounded-lg bg-amber-50 text-amber-800 font-semibold">
                            Request Pending Officer Approval
                          </div>
                        ) : (
                          <button
                            type="button"
                            aria-label={`Join ${club.name}`}
                            onClick={() => handleQuickJoin(club)}
                            className="w-full py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>Request to Join</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activeClub &&
            (activeTab === 'questions' ||
              activeTab === 'forums' ||
              activeTab === 'blog' ||
              activeTab === 'resources' ||
              activeTab === 'broadcasts') && (
              <ClubCommunityToolsPanel
                club={activeClub}
                currentUser={currentUser}
                mode="member"
                activeSection={activeTab}
                onNotify={showToast}
              />
            )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 shrink-0">
          <button
            type="button"
            onClick={() => {
              ecosystemStore.logout();
              onClose();
            }}
            className="px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 font-medium flex items-center gap-1 cursor-pointer"
          >
            <LogOut className="w-3 h-3" />
            <span>{demoRole ? 'Exit demo' : 'Sign Out'}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="on-dark px-4 py-2 rounded-xl bg-[#0033A1] hover:bg-[#011D49] text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Public Campus Directory</span>
          </button>
        </div>
      </div>
    </div>
  );
}
