import { ClubRosterActions } from './ClubRosterActions';
import { rosterEmail } from '../lib/rosterAccess';
import { demoRole } from '../lib/supabaseClient';
import { containModalFocus } from '../lib/containModalFocus';
import React, { useState, useEffect, useMemo } from 'react';
import {
  Users,
  Shield,
  X,
  Plus,
  DollarSign,
  Handshake,
  CheckCircle2,
  XCircle,
  Clock,
  Send,
  Building2,
  Calendar,
  AlertCircle,
  FileText,
  Mail,
  Award,
  Sparkles,
  ExternalLink,
  Database,
  ArrowLeft,
  LogOut,
  ClipboardList,
  Lock,
  ShieldAlert,
  Share2,
  Globe,
  MessageCircle,
  Instagram,
  CalendarCheck,
  Trash2,
  Edit3,
  HelpCircle,
  BookOpen,
  MessageSquare,
  FolderOpen,
  BarChart3,
  Ticket,
  Megaphone,
  Pin,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import {
  ecosystemStore,
  EcosystemUser,
  ClubMemberRecord,
  JoinClubRequest,
  BudgetRequest,
  CollaborationRequest,
  SpaceBookingRequest
} from '../data/ecosystemStore';
import { AdminSupportTicketsPanel } from './AdminSupportTicketsPanel';
import { ClubMediaAndDocsPanel } from './ClubMediaAndDocsPanel';
import { CLUBS_DATA, DiscoveryEvent } from '../data/clubDiscoveryData';
import { ClubLeaderTasksBoard } from './ClubLeaderTasksBoard';
import { ClubCommunityToolsPanel } from './ClubCommunityToolsPanel';
import { canLeaderAccessClub } from '../utils/rbac';
import {
  resolveLocationOnFormatChange,
  formatEventLocationLabel,
  validateAndNormalizeEventInput
} from '../utils/schoolCalendarSync';
import { campusDate } from '../utils/calendarDates';
import { isDemoPersona } from '../lib/cunyAuth';
import { verifiedPortal } from '../lib/supabaseClient';

interface ClubLeaderWorkspaceModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: EcosystemUser;
  onOpenAdminPortal?: () => void;
  onAddEventClick?: () => void;
  isPageMode?: boolean;
  initialTab?:
    | 'tasks'
    | 'roster'
    | 'join-requests'
    | 'budget'
    | 'space-requests'
    | 'collaborations'
    | 'events'
    | 'socials'
    | 'questions'
    | 'blog'
    | 'forums'
    | 'resources'
    | 'analytics'
    | 'media-docs'
    | 'broadcasts';
}

export function ClubLeaderWorkspaceModal({
  isOpen,
  onClose,
  currentUser,
  onOpenAdminPortal,
  onAddEventClick,
  isPageMode = false,
  initialTab = 'tasks',
}: ClubLeaderWorkspaceModalProps) {
  const isOfficer = currentUser.roleLayer === 'LEADER';
  const isAdmin = currentUser.roleLayer === 'ADMIN';
  const isLeader = isOfficer || isAdmin;

  // Compute clubs this user is authorized to manage
  const authorizedClubs = useMemo(() => {
    if (isAdmin) return CLUBS_DATA.map((c) => c.clubId);
    const clubs = new Set<string>();
    if (currentUser.associatedClubId) clubs.add(currentUser.associatedClubId);
    if (currentUser.associatedClubIds) currentUser.associatedClubIds.forEach((id) => clubs.add(id));
    if (currentUser.verifiedClubIds) return Array.from(clubs);
    try {
      const activeOfficers = ecosystemStore.getActiveExecutiveOfficers();
      const normUser = (currentUser.email || '').trim().toLowerCase();
      const normUserPrefix = normUser.split('@')[0].replace(/\d+$/, '');
      activeOfficers.forEach((o) => {
        if (o.status !== 'Active' || !o.associatedClubId) return;
        const oEmail = (o.email || '').trim().toLowerCase();
        if (oEmail === normUser || (normUser.includes('@') && oEmail.includes('@') && normUserPrefix === oEmail.split('@')[0].replace(/\d+$/, ''))) {
          clubs.add(o.associatedClubId);
        }
      });
    } catch {
      // fallback
    }
    return Array.from(clubs);
  }, [currentUser, isAdmin]);

  const preferredClub = isAdmin ? currentUser.officerClubIds?.find(id => authorizedClubs.includes(id)) : undefined;
  const assignedClubId = preferredClub || authorizedClubs[0] || currentUser.associatedClubId || 'club-ai';

  const [activeClubId, setActiveClubId] = useState<string>(assignedClubId);
  const [activeTab, setActiveTab] = useState<
    | 'tasks'
    | 'roster'
    | 'join-requests'
    | 'budget'
    | 'space-requests'
    | 'collaborations'
    | 'events'
    | 'socials'
    | 'questions'
    | 'blog'
    | 'forums'
    | 'resources'
    | 'analytics'
    | 'broadcasts'
    | 'tickets'
    | 'media-docs'
  >(initialTab);

  // Local state subscribed to ecosystemStore
  const [previewRows,setPreviewRows] = useState<Record<string,ClubMemberRecord[]>>({});
  const [revision,reloadRoster] = React.useReducer(n=>n+1,0);
  const [members, setMembers] = useState<ClubMemberRecord[]>([]);
  const [joinRequests, setJoinRequests] = useState<JoinClubRequest[]>([]);
  const [budgetRequests, setBudgetRequests] = useState<BudgetRequest[]>([]);
  const [spaceRequests, setSpaceRequests] = useState<SpaceBookingRequest[]>([]);
  const [collabRequests, setCollabRequests] = useState<CollaborationRequest[]>([]);
  const [tasksCount, setTasksCount] = useState<number>(0);
  const [events, setEvents] = useState<DiscoveryEvent[]>([]);

  // Form states for new requests
  const [showBudgetForm, setShowBudgetForm] = useState(false);
  const [budgetTitle, setBudgetTitle] = useState('');
  const [budgetAmount, setBudgetAmount] = useState(350);
  const [budgetCategory, setBudgetCategory] = useState<BudgetRequest['category']>('Software & Compute Licenses');
  const [budgetJustification, setBudgetJustification] = useState('');
  const [budgetDate, setBudgetDate] = useState('');

  // Space / Venue Request state (O-08)
  const [showSpaceForm, setShowSpaceForm] = useState(false);
  const [spaceEventTitle, setSpaceEventTitle] = useState('');
  const [spaceDate, setSpaceDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [spaceStartTime, setSpaceStartTime] = useState('6:00 PM');
  const [spaceEndTime, setSpaceEndTime] = useState('7:30 PM');
  const [spaceRoom, setSpaceRoom] = useState('Any Available Room');
  const [spaceAttendance, setSpaceAttendance] = useState(30);
  const [spaceSetupNeeds, setSpaceSetupNeeds] = useState('');
  const [spaceCost, setSpaceCost] = useState(0);

  const [showCollabForm, setShowCollabForm] = useState(false);
  const [targetClubId, setTargetClubId] = useState('club-book');
  const [collabTitle, setCollabTitle] = useState('');
  const [collabDate, setCollabDate] = useState('');
  const [collabFormat, setCollabFormat] = useState<'Virtual (Zoom)' | 'In-Person (Manhattan Campus)' | 'Hybrid'>('Virtual (Zoom)');
  const [collabPitch, setCollabPitch] = useState('');
  const [collabAttendees, setCollabAttendees] = useState(35);

  // Event creation/edit form state
  const [showAddEventForm, setShowAddEventForm] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [newEventTitle, setNewEventTitle] = useState('');
  const [newEventDate, setNewEventDate] = useState(() => campusDate());
  const [newEventTime, setNewEventTime] = useState('7:00 PM');
  const [newEventFormat, setNewEventFormat] = useState('Virtual');
  const [newEventLocation, setNewEventLocation] = useState('Zoom (Virtual)');
  const [newEventUrl, setNewEventUrl] = useState('');
  const [newEventDescription, setNewEventDescription] = useState('');
  const [newEventError, setNewEventError] = useState<string | null>(null);
  const tabRowRef = React.useRef<HTMLDivElement>(null);
  const bodyRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0, behavior: 'auto' });
  }, [activeTab]);

  const resetEventForm = () => {
    setEditingEventId(null);
    setNewEventTitle('');
    setNewEventDate(campusDate());
    setNewEventTime('7:00 PM');
    setNewEventFormat('Virtual');
    setNewEventLocation('Zoom (Virtual)');
    setNewEventUrl('');
    setNewEventDescription('');
    setNewEventError(null);
  };

  // Social accounts & club profile state
  const [whatsappInput, setWhatsappInput] = useState('');
  const [instagramInput, setInstagramInput] = useState('');
  const [websiteInput, setWebsiteInput] = useState('');
  const [facebookInput, setFacebookInput] = useState('');
  const [linkedinInput, setLinkedinInput] = useState('');
  const [tagline,setTagline] = useState('');
  const [schedule,setSchedule] = useState('');
  const [clubDescInput, setClubDescInput] = useState('');
  const [clubEmailInput, setClubEmailInput] = useState('');

  const [actionSuccessNotice, setActionSuccessNotice] = useState<string | null>(null);

  // Effective club scoping
  const effectiveClubId = isAdmin
    ? activeClubId
    : authorizedClubs.includes(activeClubId)
      ? activeClubId
      : (authorizedClubs[0] || assignedClubId);

  const isAccessDenied = !canLeaderAccessClub(currentUser, effectiveClubId);

  useEffect(() => {
    if (isOpen && !isAccessDenied && activeTab === 'roster') return ecosystemStore.openRoster(effectiveClubId);
  }, [activeTab, effectiveClubId, isOpen, isAccessDenied, revision]);

  const refreshData = () => {
    setMembers(ecosystemStore.getMembers(effectiveClubId));
    setJoinRequests(ecosystemStore.getJoinRequests(effectiveClubId));
    setBudgetRequests(ecosystemStore.getBudgetRequests(effectiveClubId));
    setSpaceRequests(ecosystemStore.getSpaceRequests(effectiveClubId));
    setCollabRequests(ecosystemStore.getCollaborationRequests(effectiveClubId));
    setTasksCount(ecosystemStore.getClubTasks(effectiveClubId).length);
    setEvents(ecosystemStore.getClubEvents(effectiveClubId));

    const socials = ecosystemStore.getClubSocials(effectiveClubId);
    setWhatsappInput(socials.whatsapp || '');
    setInstagramInput(socials.instagram || '');
    setWebsiteInput(socials.website || '');
    setFacebookInput(socials.facebook || '');
    setLinkedinInput(socials.linkedin || '');

    const clubObj = CLUBS_DATA.find((c) => c.clubId === effectiveClubId);
    if (clubObj) {
      setTagline(ecosystemStore.pages[effectiveClubId]?.tagline || '');
      setSchedule(ecosystemStore.pages[effectiveClubId]?.schedule || '');
      setClubDescInput(clubObj.description || '');
      setClubEmailInput(clubObj.contactEmail || '');
    }
  };

  useEffect(() => {
    if (authorizedClubs.length > 0 && !authorizedClubs.includes(activeClubId)) {
      setActiveClubId(authorizedClubs[0]);
    }
  }, [authorizedClubs, activeClubId, isOpen]);

  useEffect(() => {
    refreshData();
    const unsubscribe = ecosystemStore.subscribe(() => {
      refreshData();
    });
    return () => unsubscribe();
  }, [effectiveClubId]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen && !isPageMode) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isPageMode, onClose]);

  if (!isOpen) return null;

  const currentClub = CLUBS_DATA.find((c) => c.clubId === effectiveClubId);
  if (!currentClub) return <div role="alert">This club is missing from the site directory. <button onClick={onClose}>Close</button></div>;

  const handleApproveJoin = async (id: string, studentName: string) => {
    const saved = await ecosystemStore.reviewJoinRequest(id, 'Approved', currentUser.name);
    if (!saved) return setActionSuccessNotice('Could not save this decision. Refresh and check your club access and the request status.');
    setActionSuccessNotice(`Approved ${studentName} for official club membership.`);
    setTimeout(() => setActionSuccessNotice(null), 3000);
  };

  const handleRejectJoin = async (id: string, studentName: string) => {
    const saved = await ecosystemStore.reviewJoinRequest(id, 'Rejected', currentUser.name);
    if (!saved) return setActionSuccessNotice('Could not save this decision. Refresh and check your club access and the request status.');
    setActionSuccessNotice(`Declined join application for ${studentName}.`);
    setTimeout(() => setActionSuccessNotice(null), 3000);
  };

  const handleBudgetSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!budgetTitle.trim() || !budgetJustification.trim()) return;
    const requested = Math.min(500, Math.max(1, Number(budgetAmount) || 0));

    ecosystemStore.submitBudgetRequest({
      clubId: currentClub.clubId,
      clubName: currentClub.name,
      submittedBy: currentUser.name,
      submitterEmail: currentUser.email,
      title: budgetTitle.trim(),
      amount: requested,
      category: budgetCategory,
      justification: budgetJustification.trim(),
      intendedEventDate: budgetDate || undefined,
    });

    setShowBudgetForm(false);
    setBudgetTitle('');
    setBudgetJustification('');
    setActionSuccessNotice('Budget increase request submitted to Student Association Admins for review.');
    setTimeout(() => setActionSuccessNotice(null), 4000);
  };

  const handleCollabSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!collabTitle.trim() || !collabPitch.trim()) return;

    const targetClubObj = CLUBS_DATA.find((c) => c.clubId === targetClubId);
    if (!targetClubObj) return;

    ecosystemStore.submitCollaborationRequest({
      initiatingClubId: currentClub.clubId,
      initiatingClubName: currentClub.name,
      targetClubId: targetClubObj.clubId,
      targetClubName: targetClubObj.name,
      submittedBy: currentUser.name,
      submitterEmail: currentUser.email,
      eventTitle: collabTitle.trim(),
      proposedDate: collabDate || new Date().toISOString().split('T')[0],
      proposedFormat: collabFormat,
      pitchDescription: collabPitch.trim(),
      expectedAttendees: Number(collabAttendees),
    });

    setShowCollabForm(false);
    setCollabTitle('');
    setCollabPitch('');
    setActionSuccessNotice(`Cross-club collaboration invitation dispatched to ${targetClubObj.name}.`);
    setTimeout(() => setActionSuccessNotice(null), 4000);
  };

  const handleEventSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isAccessDenied) return;
    setNewEventError(null);

    const validation = validateAndNormalizeEventInput({
      title: newEventTitle,
      date: newEventDate,
      time: newEventTime,
      format: newEventFormat,
      location: newEventLocation,
      url: newEventUrl,
      description: newEventDescription,
      clubName: currentClub.name,
      minDate: editingEventId ? undefined : campusDate(),
    });

    if (!validation.ok) {
      setNewEventError(validation.error);
      return;
    }

    if (editingEventId) {
      if (!await ecosystemStore.updateEvent(editingEventId, {
        title: validation.data.title,
        description: validation.data.description,
        date: validation.data.date,
        time: validation.data.time,
        format: validation.data.format,
        location: validation.data.location,
        url: validation.data.url,
      })) return setNewEventError('Could not save changes. Check your connection and access, then try again.');
      setShowAddEventForm(false);
      resetEventForm();
      setActionSuccessNotice(`Updated "${validation.data.title}" on club calendar!`);
      setTimeout(() => setActionSuccessNotice(null), 4000);
      return;
    }

    const newEvent: DiscoveryEvent = {
      eventId: `event-custom-${Date.now()}`,
      clubId: currentClub.clubId,
      clubName: currentClub.name,
      title: validation.data.title,
      description: validation.data.description,
      date: validation.data.date,
      time: validation.data.time,
      format: validation.data.format,
      location: validation.data.location,
      url: validation.data.url,
    };

    if (!await ecosystemStore.addEvent(newEvent)) return setNewEventError('Could not save changes. Check your connection and access, then try again.');
    setShowAddEventForm(false);
    resetEventForm();
    setActionSuccessNotice(`Published "${newEvent.title}" to campus calendar and club schedule!`);
    setTimeout(() => setActionSuccessNotice(null), 4000);
  };

  const handleSpaceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isAccessDenied || !spaceEventTitle.trim()) return;

    ecosystemStore.submitSpaceRequest({
      clubId: currentClub.clubId,
      clubName: currentClub.name,
      eventTitle: spaceEventTitle.trim(),
      date: spaceDate,
      startTime: spaceStartTime.trim() || '6:00 PM',
      endTime: spaceEndTime.trim() || '7:30 PM',
      room: spaceRoom.trim() || 'Any Available Room',
      expectedAttendance: Number(spaceAttendance) || 25,
      setupNeeds: spaceSetupNeeds.trim() || 'Standard room seating & AV/projector',
      estimatedCost: Number(spaceCost) || 0,
      submittedBy: currentUser.name,
      submitterEmail: currentUser.email,
    });

    setShowSpaceForm(false);
    setSpaceEventTitle('');
    setSpaceSetupNeeds('');
    setSpaceCost(0);
    setActionSuccessNotice(`Space & event booking request dispatched to Student Life Admins.`);
    setTimeout(() => setActionSuccessNotice(null), 4000);
  };

  const handleDeleteEvent = async (eventId: string, title: string) => {
    if (isAccessDenied) return;
    if (!await ecosystemStore.deleteEvent(eventId)) return setActionSuccessNotice('Could not save changes. Check your connection and access, then try again.');
    setActionSuccessNotice(`Removed "${title}" from club schedule.`);
    setTimeout(() => setActionSuccessNotice(null), 3000);
  };

  const handleSocialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isAccessDenied) return;

    if (!await ecosystemStore.publishChannels(effectiveClubId, {
      whatsapp: whatsappInput.trim(),
      instagram: instagramInput.trim(),
      website: websiteInput.trim(),
      facebook: facebookInput.trim(),
      linkedin: linkedinInput.trim(),
    }, {tagline, schedule, description:clubDescInput.trim(), contactEmail:clubEmailInput.trim()}))
      return setActionSuccessNotice('Could not save your club profile. Check access and retry.');
    if (clubDescInput.trim() || clubEmailInput.trim()) {
      ecosystemStore.updateClubProfile(effectiveClubId, {
        description: clubDescInput.trim() || undefined,
        contactEmail: clubEmailInput.trim() || undefined,
      });
    }

    setActionSuccessNotice(`Club profile & social media accounts updated for ${currentClub.name}! Public directory refreshed.`);
    setTimeout(() => setActionSuccessNotice(null), 4000);
  };

  const pendingJoinCount = joinRequests.filter((r) => r.status === 'Pending').length;
  const waitingQuestionsCount = ecosystemStore.getQuestions(effectiveClubId).filter((q) => q.status === 'Waiting for reply').length;
  const pinnedAnnouncements = ecosystemStore.getAnnouncements().filter((a) => a.pinned);
  const clubGov = ecosystemStore.getClubGovernance(effectiveClubId);
  const approvedBudgetRequestsTotal = budgetRequests
    .filter((b) => b.status === 'Approved')
    .reduce((sum, b) => sum + b.amount, 0);

  return (
    <div
      ref={isPageMode ? undefined : containModalFocus}
      role={isPageMode ? 'main' : 'dialog'}
      id={isPageMode ? 'main-content' : undefined}
      tabIndex={-1}
      aria-modal={isPageMode ? undefined : true}
      aria-label="Club leader workspace"
      onClick={(e) => {
        if (!isPageMode && e.target === e.currentTarget) onClose();
      }}
      className={
        isPageMode
          ? 'min-h-screen bg-slate-100 p-0 sm:p-4 md:p-6 flex flex-col'
          : 'fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200'
      }
    >
      <div
        className={
          isPageMode
            ? 'w-full max-w-6xl mx-auto bg-white rounded-none sm:rounded-2xl shadow-xl border-x-0 sm:border border-slate-200 overflow-hidden flex flex-col flex-1 min-w-0'
            : 'relative w-full max-w-5xl bg-white rounded-none sm:rounded-2xl shadow-2xl border-x-0 sm:border border-slate-200 overflow-hidden flex flex-col max-h-screen sm:max-h-[92vh] min-w-0'
        }
      >
        {/* Compact Header */}
        <div className="p-3 sm:p-4 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white shrink-0 relative">
          <button
            onClick={onClose}
            className="absolute top-3 right-3 sm:top-4 sm:right-4 p-1.5 rounded-full text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer z-10"
            title="Close workspace"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pr-8 sm:pr-9">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 mb-1">
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-indigo-500/20 text-indigo-200 border border-indigo-400/30 flex items-center gap-1">
                  <Award className="w-3 h-3" />
                  {isAdmin ? 'Leader view · Admin access' : isLeader ? 'Club Executive' : 'Club Member'}
                </span>
                <span className="text-[11px] text-slate-300 truncate">{currentUser.name}</span>
              </div>
              <h2 className="text-base sm:text-xl font-bold flex items-center gap-2 truncate">
                <span className="truncate">{currentClub.name}</span>
              </h2>
            </div>

            {/* Top Navigation & Club Scoping */}
            <div className="flex flex-wrap items-center gap-2">
              {isAdmin && onOpenAdminPortal && (
                <button type="button" onClick={onOpenAdminPortal}
                  className="min-h-11 rounded-xl bg-amber-300 hover:bg-amber-200 border border-amber-400 px-4 py-2 text-xs font-bold text-slate-950">
                  Back to Admin Portal
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-2.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold border border-white/25 flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs shrink-0"
                title="Return to Student Discovery View"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-indigo-300" />
                <span className="hidden xs:inline">Student View</span>
                <span className="xs:hidden">Back</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  ecosystemStore.logout();
                  onClose();
                }}
                className="px-2.5 py-1.5 rounded-xl bg-red-500/20 hover:bg-red-500/30 text-red-200 border border-red-400/30 text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                title="Sign out"
              >
                <LogOut className="w-3 h-3" />
                <span>{demoRole ? 'Exit demo' : 'Sign Out'}</span>
              </button>

              {/* Scoped Club Assignment & Switcher */}
              {isAdmin ? (
                <select
                  value={activeClubId}
                  onChange={(e) => setActiveClubId(e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl bg-white/10 text-white border border-white/20 text-xs font-medium focus:ring-2 focus:ring-indigo-400 focus:outline-none max-w-[190px]"
                  aria-label="Admin switch club workspace"
                >
                  {CLUBS_DATA.map((c) => (
                    <option key={c.clubId} value={c.clubId} className="text-slate-900 bg-white">
                      {c.name}
                    </option>
                  ))}
                </select>
              ) : authorizedClubs.length > 1 ? (
                <select
                  value={effectiveClubId}
                  onChange={(e) => setActiveClubId(e.target.value)}
                  className="on-dark px-2.5 py-1.5 rounded-xl bg-indigo-950/90 text-white border border-indigo-400/40 text-xs font-semibold focus:ring-2 focus:ring-indigo-400 focus:outline-none cursor-pointer max-w-[190px]"
                  aria-label="Switch between your authorized clubs"
                >
                  {authorizedClubs.map((cId) => {
                    const clubObj = CLUBS_DATA.find((c) => c.clubId === cId);
                    return (
                      <option key={cId} value={cId} className="text-slate-900 bg-white font-medium">
                        {clubObj ? clubObj.name : cId}
                      </option>
                    );
                  })}
                </select>
              ) : null}
            </div>
          </div>
        </div>

        {/* Action Notice */}
        <div className="sr-only" role="status" aria-atomic="true">{actionSuccessNotice}</div>
        {actionSuccessNotice && (
          <div className="p-3 bg-emerald-500 text-white text-xs font-semibold flex items-center gap-2 px-6 animate-in slide-in-from-top-2 duration-200">
            <CheckCircle2 className="w-4 h-4" />
            <span>{actionSuccessNotice}</span>
          </div>
        )}

        {/* Pinned Admin Announcements Banner (A-07) */}
        {pinnedAnnouncements.length > 0 && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-2.5 space-y-1">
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

        {/* Tab Navigation - Horizontal Scrolling with Scroll Cues */}
        <div className="relative border-b border-slate-200 bg-slate-50 shrink-0">
          <div className="flex items-center justify-between px-3 pt-1 pb-0.5 sm:hidden text-[10px] font-semibold text-slate-500">
            <span>Workspace Tools</span>
            <span className="inline-flex items-center gap-0.5 text-indigo-700">
              <span>Swipe tabs</span>
              <ChevronRight className="w-3 h-3" />
            </span>
          </div>
          <div className="relative flex items-center">
            <button
              type="button"
              onClick={() => tabRowRef.current?.scrollBy({ left: -180, behavior: 'smooth' })}
              className="hidden sm:flex items-center justify-center w-7 h-9 text-slate-500 hover:text-slate-900 shrink-0 cursor-pointer"
              aria-label="Scroll tabs left"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div
              ref={tabRowRef}
              className="flex flex-1 text-xs font-semibold px-2 sm:px-1 gap-1 sm:gap-2 pt-1 overflow-x-auto no-scrollbar flex-nowrap scroll-smooth pr-8 sm:pr-2"
            >
          <button
            onClick={() => setActiveTab('tasks')}
            className={`shrink-0 whitespace-nowrap py-2 sm:py-2.5 px-3 sm:px-4 border-b-2 transition-all flex items-center gap-1.5 rounded-t-lg ${activeTab === 'tasks'
              ? 'border-indigo-600 text-indigo-700 bg-white shadow-xs font-bold'
              : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
          >
            <ClipboardList className="w-4 h-4 text-indigo-600 shrink-0" />
            <span><span className="hidden xs:inline">Deliverables &amp; </span>Tasks ({tasksCount})</span>
          </button>

          <button
            type="button"
            aria-pressed={activeTab === 'media-docs'}
            onClick={() => setActiveTab('media-docs')}
            className={`shrink-0 whitespace-nowrap py-2 sm:py-2.5 px-3 sm:px-4 border-b-2 transition-all flex items-center gap-1.5 rounded-t-lg ${activeTab === 'media-docs'
              ? 'border-indigo-600 text-indigo-700 bg-white shadow-xs font-bold'
              : 'border-transparent bg-blue-50 text-blue-900 hover:bg-blue-100'
              }`}
          >
            <FolderOpen className="w-4 h-4 text-sky-600 shrink-0" aria-hidden="true" />
            <span>Media &amp; Minutes</span>
          </button>

          <button
            onClick={() => setActiveTab('roster')}
            className={`shrink-0 whitespace-nowrap py-2 sm:py-2.5 px-3 sm:px-4 border-b-2 transition-all flex items-center gap-1.5 rounded-t-lg ${activeTab === 'roster'
              ? 'border-indigo-600 text-indigo-700 bg-white shadow-xs font-bold'
              : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
          >
            <Users className="w-4 h-4 text-indigo-600 shrink-0" />
            <span><span className="hidden xs:inline">Member </span>Directory ({previewRows[effectiveClubId]?.length ?? members.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('join-requests')}
            className={`shrink-0 whitespace-nowrap py-2 sm:py-2.5 px-3 sm:px-4 border-b-2 transition-all flex items-center gap-1.5 rounded-t-lg relative ${activeTab === 'join-requests'
              ? 'border-indigo-600 text-indigo-700 bg-white shadow-xs font-bold'
              : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
          >
            <Shield className="w-4 h-4 text-indigo-600 shrink-0" />
            <span>Join Requests</span>
            {pendingJoinCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-bold">
                {pendingJoinCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('events')}
            className={`shrink-0 whitespace-nowrap py-2 sm:py-2.5 px-3 sm:px-4 border-b-2 transition-all flex items-center gap-1.5 rounded-t-lg ${activeTab === 'events'
              ? 'border-indigo-600 text-indigo-700 bg-white shadow-xs font-bold'
              : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
          >
            <Calendar className="w-4 h-4 text-amber-500 shrink-0" />
            <span>Events ({events.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('space-requests')}
            className={`shrink-0 whitespace-nowrap py-2 sm:py-2.5 px-3 sm:px-4 border-b-2 transition-all flex items-center gap-1.5 rounded-t-lg ${activeTab === 'space-requests'
              ? 'border-indigo-600 text-indigo-700 bg-white shadow-xs font-bold'
              : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
          >
            <Building2 className="w-4 h-4 text-blue-600 shrink-0" />
            <span>Space Requests ({spaceRequests.length})</span>
          </button>

          {isLeader && (
            <button
              onClick={() => setActiveTab('budget')}
              className={`shrink-0 whitespace-nowrap py-2 sm:py-2.5 px-3 sm:px-4 border-b-2 transition-all flex items-center gap-1.5 rounded-t-lg ${activeTab === 'budget'
                ? 'border-indigo-600 text-indigo-700 bg-white shadow-xs font-bold'
                : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
            >
              <DollarSign className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Budgets ({budgetRequests.length})</span>
            </button>
          )}

          <button
            onClick={() => setActiveTab('socials')}
            className={`shrink-0 whitespace-nowrap py-2 sm:py-2.5 px-3 sm:px-4 border-b-2 transition-all flex items-center gap-1.5 rounded-t-lg ${activeTab === 'socials'
              ? 'border-indigo-600 text-indigo-700 bg-white shadow-xs font-bold'
              : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
          >
            <Share2 className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>Profile &amp; Socials</span>
          </button>

          <button
            onClick={() => setActiveTab('questions')}
            className={`shrink-0 whitespace-nowrap py-2 sm:py-2.5 px-3 sm:px-4 border-b-2 transition-all flex items-center gap-1.5 rounded-t-lg ${activeTab === 'questions'
              ? 'border-indigo-600 text-indigo-700 bg-white shadow-xs font-bold'
              : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
          >
            <HelpCircle className="w-4 h-4 text-indigo-600 shrink-0" />
            <span>Questions</span>
            {waitingQuestionsCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-bold">
                {waitingQuestionsCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('blog')}
            className={`shrink-0 whitespace-nowrap py-2 sm:py-2.5 px-3 sm:px-4 border-b-2 transition-all flex items-center gap-1.5 rounded-t-lg ${activeTab === 'blog'
              ? 'border-indigo-600 text-indigo-700 bg-white shadow-xs font-bold'
              : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
          >
            <BookOpen className="w-4 h-4 text-indigo-600 shrink-0" />
            <span>Blog</span>
          </button>

          <button
            onClick={() => setActiveTab('forums')}
            className={`shrink-0 whitespace-nowrap py-2 sm:py-2.5 px-3 sm:px-4 border-b-2 transition-all flex items-center gap-1.5 rounded-t-lg ${activeTab === 'forums'
              ? 'border-indigo-600 text-indigo-700 bg-white shadow-xs font-bold'
              : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
          >
            <MessageSquare className="w-4 h-4 text-indigo-600 shrink-0" />
            <span>Forums</span>
          </button>

          <button
            onClick={() => setActiveTab('resources')}
            className={`shrink-0 whitespace-nowrap py-2 sm:py-2.5 px-3 sm:px-4 border-b-2 transition-all flex items-center gap-1.5 rounded-t-lg ${activeTab === 'resources'
              ? 'border-indigo-600 text-indigo-700 bg-white shadow-xs font-bold'
              : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
          >
            <FolderOpen className="w-4 h-4 text-indigo-600 shrink-0" />
            <span>Resources</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('tickets')}
            className={`shrink-0 whitespace-nowrap py-2 sm:py-2.5 px-3 sm:px-4 border-b-2 transition-all flex items-center gap-1.5 rounded-t-lg ${activeTab === 'tickets'
              ? 'border-indigo-600 text-indigo-700 bg-white shadow-xs font-bold'
              : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
          >
            <Ticket className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
            <span>Support Tickets</span>
          </button>

          <button
            onClick={() => setActiveTab('analytics')}
            className={`shrink-0 whitespace-nowrap py-2 sm:py-2.5 px-3 sm:px-4 border-b-2 transition-all flex items-center gap-1.5 rounded-t-lg ${activeTab === 'analytics'
              ? 'border-indigo-600 text-indigo-700 bg-white shadow-xs font-bold'
              : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
          >
            <BarChart3 className="w-4 h-4 text-indigo-600 shrink-0" />
            <span>Analytics</span>
          </button>

          <button
            onClick={() => setActiveTab('broadcasts')}
            className={`shrink-0 whitespace-nowrap py-2 sm:py-2.5 px-3 sm:px-4 border-b-2 transition-all flex items-center gap-1.5 rounded-t-lg ${activeTab === 'broadcasts'
              ? 'border-indigo-600 text-indigo-700 bg-white shadow-xs font-bold'
              : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
          >
            <Megaphone className="w-4 h-4 text-indigo-600 shrink-0" />
            <span>Broadcast</span>
          </button>

          <button
            onClick={() => setActiveTab('collaborations')}
            className={`shrink-0 whitespace-nowrap py-2 sm:py-2.5 px-3 sm:px-4 border-b-2 transition-all flex items-center gap-1.5 rounded-t-lg ${activeTab === 'collaborations'
              ? 'border-indigo-600 text-indigo-700 bg-white shadow-xs font-bold'
              : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
          >
            <Handshake className="w-4 h-4 text-purple-600 shrink-0" />
            <span>Collabs ({collabRequests.length})</span>
          </button>
            </div>
            <div className="pointer-events-none absolute right-0 sm:right-7 top-0 bottom-0 w-8 bg-gradient-to-l from-slate-50 to-transparent" />
            <button
              type="button"
              onClick={() => tabRowRef.current?.scrollBy({ left: 180, behavior: 'smooth' })}
              className="hidden sm:flex items-center justify-center w-7 h-9 text-slate-500 hover:text-slate-900 shrink-0 cursor-pointer relative z-10"
              aria-label="Scroll tabs right"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tab Body */}
        <div ref={bodyRef} className="p-3.5 sm:p-6 overflow-y-auto space-y-6 flex-1 min-w-0">
          {isAccessDenied ? (
            <div className="text-center py-12 px-4 bg-red-50/80 rounded-2xl border border-red-200 text-red-900 space-y-3 max-w-lg mx-auto my-8">
              <div className="w-12 h-12 rounded-full bg-red-100 border border-red-300 flex items-center justify-center mx-auto text-red-600">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold">Cross-Club Access Restricted</h3>
              <p className="text-xs text-red-700 leading-relaxed">
                As the Club Executive of <strong>{CLUBS_DATA.find((c) => c.clubId === assignedClubId)?.name || 'your assigned club'}</strong>, you do not have permission to view, manage, or edit deliverables and budgets for <strong>{currentClub.name}</strong>.
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setActiveClubId(assignedClubId)}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-xs"
                >
                  Return to {CLUBS_DATA.find((c) => c.clubId === assignedClubId)?.name || 'Your Assigned Club'}
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* TAB 0: Interactive Draggable Tasks Board */}
              {activeTab === 'tasks' && (
                <ClubLeaderTasksBoard
                  clubId={effectiveClubId}
                  clubName={currentClub.name}
                  currentUser={currentUser}
                  onNotification={(msg) => {
                    setActionSuccessNotice(msg);
                    setTimeout(() => setActionSuccessNotice(null), 3000);
                  }}
                />
              )}
              {/* TAB 1: Member Directory (Separated Executive Board & Regular Members) */}
              {activeTab === 'roster' && (() => {
                const isVerifiedLiveRoster = !isDemoPersona(currentUser) && (verifiedPortal || members.length > 0);
                const demo = Boolean(demoRole || isDemoPersona(currentUser));
                const storedRows = !isVerifiedLiveRoster && !members.length ? ecosystemStore.getMembers(effectiveClubId) : members;
                const liveMembers = (demo ? previewRows[effectiveClubId] ?? storedRows : storedRows)
                  .filter(m=>m.clubId===effectiveClubId && m.status==='Active');
                const execRegistry = isVerifiedLiveRoster || previewRows[effectiveClubId]
                  ? [] : ecosystemStore.getActiveExecutiveOfficers().filter(o=>o.associatedClubId===effectiveClubId);
                const manageable = [...liveMembers];
                for (const officer of execRegistry) {
                  if (!manageable.some(m=>rosterEmail(m.email)===rosterEmail(officer.email))) {
                    manageable.push({memberId:officer.id,name:officer.name,email:officer.email,clubId:effectiveClubId,
                      clubName:currentClub.name,status:'Active',role:/secretary/i.test(officer.title)?'Secretary':/treasurer/i.test(officer.title)?'Treasurer':/vice/i.test(officer.title)?'Vice President':/social/i.test(officer.title)?'Social Media Lead':'President / Co-Chair'});
                  }
                }
                const execEmailSet = new Set(execRegistry.map((o) => o.email.trim().toLowerCase()));
                const isExecTitle = (role: string) =>
                  /(president|chair|secretary|treasurer|coordinator|lead|officer|director|advisor)/i.test(role || '');

                // Combine executive registry records + any roster member with an executive title (deduped by email)
                const executiveBoard: { id: string; name: string; email: string; roleTitle: string }[] = [];
                const seenExecEmails = new Set<string>();

                execRegistry.forEach((o) => {
                  const norm = o.email.trim().toLowerCase();
                  if (!seenExecEmails.has(norm)) {
                    seenExecEmails.add(norm);
                    executiveBoard.push({
                      id: o.id,
                      name: o.name,
                      email: o.email,
                      roleTitle: o.title,
                    });
                  }
                });

                liveMembers.forEach((m) => {
                  const norm = m.email.trim().toLowerCase();
                  if ((execEmailSet.has(norm) || isExecTitle(m.role)) && !seenExecEmails.has(norm)) {
                    seenExecEmails.add(norm);
                    executiveBoard.push({
                      id: m.memberId,
                      name: m.name,
                      email: m.email,
                      roleTitle: m.role,
                    });
                  }
                });

                const regularMembers = liveMembers.filter(
                  (m) => !seenExecEmails.has(m.email.trim().toLowerCase())
                );

                return (
                  <div className="space-y-6">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-200">
                      <div>
                        <h4 className="text-base font-bold text-slate-900">Club Roster &amp; Leadership</h4>
                        <p className="text-xs text-slate-500">
                          Separated executive board and regular student members for {currentClub.name}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {onAddEventClick && isLeader && (
                          <button
                            onClick={() => {
                              onClose();
                              onAddEventClick();
                            }}
                            className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add Club Event</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {isLeader && !isAccessDenied && <ClubRosterActions key={effectiveClubId}
                      club={effectiveClubId} clubName={currentClub.name} actor={currentUser.email}
                      demo={demo} rows={manageable} onSaved={rows=>{
                        if (rows) setPreviewRows(prev=>({...prev,[effectiveClubId]:rows}));
                        else reloadRoster();
                      }} />}

                    {/* Section 1: Club Executive Board */}
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h5 className="text-xs font-bold uppercase tracking-wider text-amber-800 flex items-center gap-1.5">
                          <Shield className="w-3.5 h-3.5 text-amber-600" />
                          <span>Club Executive Board ({executiveBoard.length})</span>
                        </h5>
                        <span className="text-[11px] text-slate-500">
                          Level 2 officers
                        </span>
                      </div>
                      {executiveBoard.length === 0 ? (
                        <div className="p-4 rounded-xl bg-amber-50/50 border border-dashed border-amber-200 text-xs text-slate-500">
                          No active executive officers assigned to {currentClub.name} yet.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {executiveBoard.map((exec) => (
                            <div
                              key={exec.id}
                              className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/40 flex items-center justify-between gap-3 shadow-xs"
                            >
                              <div className="flex items-center gap-3">
                                <div className="w-9 h-9 rounded-full bg-amber-100 text-amber-900 font-bold flex items-center justify-center text-xs shrink-0">
                                  {exec.name.split(' ').map((n) => n[0]).join('').slice(0, 2)}
                                </div>
                                <div>
                                  <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">
                                    <span>{exec.name}</span>
                                    <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                                      Executive
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-slate-600 font-medium">{exec.roleTitle}</div>
                                </div>
                              </div>
                              <div className="text-right text-[11px] text-slate-500 shrink-0">
                                <a
                                  href={`mailto:${exec.email}`}
                                  className="text-indigo-600 hover:underline flex items-center gap-1 justify-end font-medium"
                                >
                                  <Mail className="w-3 h-3" />
                                  <span>Email</span>
                                </a>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Section 2: Regular Student Members */}
                    <div className="space-y-3 pt-4 border-t border-slate-200">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h5 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5 text-indigo-600" />
                          <span>Regular Club Members ({regularMembers.length})</span>
                        </h5>
                        <span className="text-[11px] text-slate-500">
                          Level 1 members
                        </span>
                      </div>
                      {regularMembers.length === 0 ? (
                        <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500">
                          No regular student members listed yet for {currentClub.name}. Approved join applications and Student Life roster imports appear here.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {regularMembers.map((member) => (
                            <div
                              key={member.memberId}
                              className="p-3.5 rounded-xl border border-slate-200 bg-white hover:border-indigo-300 transition-all flex items-center justify-between gap-3 shadow-xs"
                            >
                              <div className="flex items-center gap-3">
                                <div className="w-9 h-9 rounded-full bg-indigo-100 text-indigo-800 font-bold flex items-center justify-center text-xs shrink-0">
                                  {member.name.split(' ').map((n) => n[0]).join('').slice(0, 2)}
                                </div>
                                <div>
                                  <div className="text-xs font-bold text-slate-900">{member.name}</div>
                                  <div className="text-[11px] text-slate-600 font-medium">{member.role}</div>
                                </div>
                              </div>
                              <div className="text-right text-[11px] text-slate-500 shrink-0">
                                <a
                                  href={`mailto:${member.email}`}
                                  className="text-indigo-600 hover:underline flex items-center gap-1 justify-end font-medium"
                                >
                                  <Mail className="w-3 h-3" />
                                  <span>Email</span>
                                </a>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* TAB 2: Review Join Requests */}
              {activeTab === 'join-requests' && (
                <div className="space-y-4">
                  <div className="pb-2 border-b border-slate-200">
                    <h4 className="text-base font-bold text-slate-900">Student &rarr; Club Membership Applications</h4>
                    <p className="text-xs text-slate-500">
                      Review and accept/reject new member requests submitted by prospective CUNY SPS students.
                    </p>
                  </div>

                  {joinRequests.length === 0 ? (
                    <div className="text-center py-12 bg-slate-50 rounded-2xl border border-dashed border-slate-200 text-slate-500">
                      <Users className="w-8 h-8 mx-auto text-slate-400 mb-2" />
                      <p className="text-xs font-semibold">No join requests pending for {currentClub.name}.</p>
                      <p className="text-[11px] text-slate-400 mt-1">When students click "Request to Join Club" on the discovery page, they will appear here.</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {joinRequests.map((req) => (
                        <div
                          key={req.id}
                          className="p-4 rounded-xl border border-slate-200 bg-white shadow-xs space-y-3"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                              <div className="text-sm font-bold text-slate-900">{req.studentName}</div>
                              <div className="text-xs text-indigo-600 font-mono">{req.studentEmail}</div>
                            </div>
                            <div className="flex items-center gap-2">
                              <span
                                className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${req.status === 'Approved'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : req.status === 'Rejected'
                                    ? 'bg-red-100 text-red-800'
                                    : 'bg-amber-100 text-amber-800'
                                  }`}
                              >
                                {req.status}
                              </span>
                              <span className="text-[10px] text-slate-400">
                                {new Date(req.submittedAt).toLocaleDateString()}
                              </span>
                            </div>
                          </div>

                          <div className="p-3 bg-slate-50 rounded-lg text-xs text-slate-700 italic border border-slate-100">
                            "{req.interestReason}"
                          </div>

                          {req.reviewedBy && (
                            <div className="text-[11px] text-slate-500">
                              Reviewed by {req.reviewedBy} on {new Date(req.reviewedAt!).toLocaleDateString()}
                            </div>
                          )}

                          {/* Action buttons for pending requests */}
                          {req.status === 'Pending' && isLeader && (
                            <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
                              <button
                                onClick={() => handleRejectJoin(req.id, req.studentName)}
                                className="px-3 py-1.5 rounded-lg border border-red-300 hover:bg-red-50 text-red-700 text-xs font-semibold flex items-center gap-1 transition-colors"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>Decline</span>
                              </button>
                              <button
                                onClick={() => handleApproveJoin(req.id, req.studentName)}
                                className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1 shadow-xs transition-colors"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Approve &amp; Add to Roster</span>
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: Budget Requests (Officers & Admins only) */}
              {isLeader && activeTab === 'budget' && (
                <div className="space-y-4">
                  <div className="on-dark grid grid-cols-3 gap-3 p-3.5 rounded-xl bg-slate-900 text-white text-xs">
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-slate-400 block">Semester Budget Cap</span>
                      <span className="text-lg font-black text-[#FFB71B]">${clubGov.budgetCap.toFixed(2)}</span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-slate-400 block">Spent / Approved</span>
                      <span className="text-lg font-black text-white">${clubGov.budgetSpent.toFixed(2)}</span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-slate-400 block">Remaining Available</span>
                      <span className="text-lg font-black text-emerald-400">${Math.max(0, clubGov.budgetCap - clubGov.budgetSpent).toFixed(2)}</span>
                    </div>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-200">
                    <div>
                      <h4 className="text-base font-bold text-slate-900">Club Leader &rarr; Student Association Budget Requests</h4>
                      <p className="text-xs text-slate-500">Submit formal budget allocation requests directly to Parsh and Anthony.</p>
                    </div>
                    {isLeader && (
                      <button
                        onClick={() => setShowBudgetForm(!showBudgetForm)}
                        className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors self-start"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{showBudgetForm ? 'Cancel Request' : 'New Budget Request'}</span>
                      </button>
                    )}
                  </div>

                  {/* In-app Budget Form */}
                  {showBudgetForm && (
                    <form onSubmit={handleBudgetSubmit} className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-3">
                      <h5 className="text-xs font-bold uppercase tracking-wider text-emerald-900">Submit Formal Allocation Request</h5>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label htmlFor="ClubLeaderWorkspaceModal-budgetTitle" className="block text-[11px] font-semibold text-slate-700 mb-1">Request Title:</label>
                          <input id="ClubLeaderWorkspaceModal-budgetTitle"
                            type="text"
                            placeholder="e.g. AI Workshop Compute Credits"
                            value={budgetTitle}
                            onChange={(e) => setBudgetTitle(e.target.value)}
                            className="w-full p-2 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white"
                            required
                          />
                        </div>
                        <div>
                          <label htmlFor="ClubLeaderWorkspaceModal-budgetAmount" className="block text-[11px] font-semibold text-slate-700 mb-1">Amount Requested ($500 max USD):</label>
                          <input id="ClubLeaderWorkspaceModal-budgetAmount"
                            type="number"
                            min={10}
                            max={500}
                            value={budgetAmount}
                            onChange={(e) => setBudgetAmount(Number(e.target.value))}
                            className="w-full p-2 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white"
                            required
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label htmlFor="ClubLeaderWorkspaceModal-budgetCategory" className="block text-[11px] font-semibold text-slate-700 mb-1">Expense Category:</label>
                          <select id="ClubLeaderWorkspaceModal-budgetCategory"
                            value={budgetCategory}
                            onChange={(e) => setBudgetCategory(e.target.value as any)}
                            className="w-full p-2 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white font-medium"
                          >
                            <option value="Software & Compute Licenses">Software & Compute Licenses</option>
                            <option value="Event Supplies & Refreshments">Event Supplies & Refreshments</option>
                            <option value="Guest Speaker Honorarium">Guest Speaker Honorarium</option>
                            <option value="Marketing & Merchandise">Marketing & Merchandise</option>
                            <option value="Conference & Competition Travel">Conference & Competition Travel</option>
                          </select>
                        </div>
                        <div>
                          <label htmlFor="ClubLeaderWorkspaceModal-budgetDate" className="block text-[11px] font-semibold text-slate-700 mb-1">Target Event / Implementation Date:</label>
                          <input id="ClubLeaderWorkspaceModal-budgetDate"
                            type="date"
                            value={budgetDate}
                            onChange={(e) => setBudgetDate(e.target.value)}
                            className="w-full p-2 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white"
                          />
                        </div>
                      </div>

                      <div>
                        <label htmlFor="ClubLeaderWorkspaceModal-budgetJustification" className="block text-[11px] font-semibold text-slate-700 mb-1">Educational Justification &amp; Cost Breakdown:</label>
                        <textarea id="ClubLeaderWorkspaceModal-budgetJustification"
                          rows={2}
                          placeholder="Explain how this allocation directly benefits CUNY SPS students and aligns with student life policies..."
                          value={budgetJustification}
                          onChange={(e) => setBudgetJustification(e.target.value)}
                          className="w-full p-2 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white"
                          required
                        />
                      </div>

                      <button
                        type="submit"
                        className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition-colors flex items-center gap-1.5"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Dispatch Request to Student Association Admins</span>
                      </button>
                    </form>
                  )}

                  {/* Existing Budget Requests List */}
                  <div className="space-y-3">
                    {budgetRequests.map((bgt) => (
                      <div
                        key={bgt.id}
                        className="p-4 rounded-xl border border-slate-200 bg-white shadow-xs space-y-2.5"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <div className="text-sm font-bold text-slate-900">{bgt.title}</div>
                            <div className="text-xs text-slate-500">Category: {bgt.category} • Submitted by {bgt.submittedBy}</div>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-extrabold text-slate-900">${bgt.amount}</span>
                            <span
                              className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${bgt.status === 'Approved'
                                ? 'bg-emerald-100 text-emerald-800'
                                : bgt.status === 'Rejected'
                                  ? 'bg-red-100 text-red-800'
                                  : 'bg-amber-100 text-amber-800'
                                }`}
                            >
                              {bgt.status}
                            </span>
                          </div>
                        </div>

                        <p className="text-xs text-slate-600">{bgt.justification}</p>

                        {bgt.adminDecisionNotes && (
                          <div className="p-2.5 bg-amber-50/70 border border-amber-200 rounded-lg text-xs text-amber-900">
                            <strong>Admin Feedback ({bgt.reviewedBy}):</strong>{' '}
                            {bgt.reviewedBy
                              ? bgt.adminDecisionNotes.replace('Student Association Admin', bgt.reviewedBy)
                              : bgt.adminDecisionNotes}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB 4: Cross-Club Collaborations */}
              {activeTab === 'collaborations' && (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-200">
                    <div>
                      <h4 className="text-base font-bold text-slate-900">Cross-Club Event Collaborations</h4>
                      <p className="text-xs text-slate-500">Invite other CUNY SPS clubs to co-host workshops, panels, and community activities.</p>
                    </div>
                    {isLeader && (
                      <button
                        onClick={() => setShowCollabForm(!showCollabForm)}
                        className="px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors self-start"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{showCollabForm ? 'Cancel Invitation' : 'Invite Another Club'}</span>
                      </button>
                    )}
                  </div>

                  {/* Collab Invitation Form */}
                  {showCollabForm && (
                    <form onSubmit={handleCollabSubmit} className="p-4 bg-purple-50/70 border border-purple-200 rounded-xl space-y-3">
                      <h5 className="text-xs font-bold uppercase tracking-wider text-purple-900">Co-Host Collaboration Proposal</h5>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label htmlFor="ClubLeaderWorkspaceModal-targetClubId" className="block text-[11px] font-semibold text-slate-700 mb-1">Target Club to Invite:</label>
                          <select id="ClubLeaderWorkspaceModal-targetClubId"
                            value={targetClubId}
                            onChange={(e) => setTargetClubId(e.target.value)}
                            className="w-full p-2 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-purple-500 focus:outline-none bg-white font-medium"
                          >
                            {CLUBS_DATA.filter((c) => c.clubId !== currentClub.clubId).map((c) => (
                              <option key={c.clubId} value={c.clubId}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label htmlFor="ClubLeaderWorkspaceModal-collabTitle" className="block text-[11px] font-semibold text-slate-700 mb-1">Proposed Event Title:</label>
                          <input id="ClubLeaderWorkspaceModal-collabTitle"
                            type="text"
                            placeholder="e.g. Joint AI & Literature Speculative Fiction Panel"
                            value={collabTitle}
                            onChange={(e) => setCollabTitle(e.target.value)}
                            className="w-full p-2 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-purple-500 focus:outline-none bg-white"
                            required
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label htmlFor="ClubLeaderWorkspaceModal-collabDate" className="block text-[11px] font-semibold text-slate-700 mb-1">Proposed Date:</label>
                          <input id="ClubLeaderWorkspaceModal-collabDate"
                            type="date"
                            value={collabDate}
                            onChange={(e) => setCollabDate(e.target.value)}
                            className="w-full p-2 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-purple-500 focus:outline-none bg-white"
                            required
                          />
                        </div>
                        <div>
                          <label htmlFor="ClubLeaderWorkspaceModal-collabFormat" className="block text-[11px] font-semibold text-slate-700 mb-1">Format:</label>
                          <select id="ClubLeaderWorkspaceModal-collabFormat"
                            value={collabFormat}
                            onChange={(e) => setCollabFormat(e.target.value as any)}
                            className="w-full p-2 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-purple-500 focus:outline-none bg-white font-medium"
                          >
                            <option value="Virtual (Zoom)">Virtual (Zoom)</option>
                            <option value="In-Person (Manhattan Campus)">In-Person (Manhattan Campus)</option>
                            <option value="Hybrid">Hybrid</option>
                          </select>
                        </div>
                        <div>
                          <label htmlFor="ClubLeaderWorkspaceModal-collabAttendees" className="block text-[11px] font-semibold text-slate-700 mb-1">Expected Attendees:</label>
                          <input id="ClubLeaderWorkspaceModal-collabAttendees"
                            type="number"
                            min={5}
                            max={500}
                            value={collabAttendees}
                            onChange={(e) => setCollabAttendees(Number(e.target.value))}
                            className="w-full p-2 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-purple-500 focus:outline-none bg-white"
                          />
                        </div>
                      </div>

                      <div>
                        <label htmlFor="ClubLeaderWorkspaceModal-collabPitch" className="block text-[11px] font-semibold text-slate-700 mb-1">Co-Hosting Pitch &amp; Role Sharing:</label>
                        <textarea id="ClubLeaderWorkspaceModal-collabPitch"
                          rows={2}
                          placeholder="Outline why this joint session is exciting for both student communities and how roles will be divided..."
                          value={collabPitch}
                          onChange={(e) => setCollabPitch(e.target.value)}
                          className="w-full p-2 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-purple-500 focus:outline-none bg-white"
                          required
                        />
                      </div>

                      <button
                        type="submit"
                        className="px-4 py-2 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold shadow-xs transition-colors flex items-center gap-1.5"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Send Collaboration Invitation</span>
                      </button>
                    </form>
                  )}

                  {/* Collab List */}
                  <div className="space-y-3">
                    {collabRequests.map((collab) => (
                      <div
                        key={collab.id}
                        className="p-4 rounded-xl border border-slate-200 bg-white shadow-xs space-y-2.5"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <div className="text-sm font-bold text-slate-900">{collab.eventTitle}</div>
                            <div className="text-xs text-purple-700 font-medium">
                              {collab.initiatingClubName} &harr; {collab.targetClubName}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <span
                              className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${collab.status === 'Accepted'
                                ? 'bg-emerald-100 text-emerald-800'
                                : collab.status === 'Declined'
                                  ? 'bg-red-100 text-red-800'
                                  : 'bg-amber-100 text-amber-800'
                                }`}
                            >
                              {collab.status}
                            </span>
                            <span className="text-[10px] text-slate-400">Date: {collab.proposedDate}</span>
                          </div>
                        </div>

                        <p className="text-xs text-slate-600">{collab.pitchDescription}</p>

                        {collab.responseNotes && (
                          <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700">
                            <strong>Response Notes ({collab.respondedBy}):</strong> {collab.responseNotes}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB 5: Club Events & Campus Calendar */}
              {activeTab === 'events' && (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-200">
                    <div>
                      <h4 className="text-base font-bold text-slate-900">Club Meetings &amp; Campus Events</h4>
                      <p className="text-xs text-slate-500">
                        Add, edit, and remove meetings, workshops, and watch parties for {currentClub.name}.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (showAddEventForm) {
                          setShowAddEventForm(false);
                          resetEventForm();
                        } else {
                          resetEventForm();
                          setShowAddEventForm(true);
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow-xs transition-colors self-start sm:self-auto cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{showAddEventForm ? 'Close Event Form' : 'Add New Event'}</span>
                    </button>
                  </div>

                  {showAddEventForm && (
                    <form
                      onSubmit={handleEventSubmit}
                      className="p-4 rounded-xl border border-amber-300 bg-amber-50/50 space-y-3.5 animate-in fade-in duration-200"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                          <CalendarCheck className="w-4 h-4 text-amber-600" />
                          {editingEventId ? `Edit Event for ${currentClub.name}` : `Add Event for ${currentClub.name}`}
                        </span>
                        <span className="text-[10px] text-amber-800 font-semibold px-2 py-0.5 rounded-full bg-amber-200/70">
                          Scoped to {currentClub.name}
                        </span>
                      </div>
                      {newEventError && (
                        <div id="leader-event-error" role="alert" className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
                          {newEventError}
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label htmlFor="leader-event-title" className="block text-[11px] font-semibold text-slate-700 mb-1">Event Title *</label>
                          <input
                            id="leader-event-title"
                            type="text"
                            required
                            aria-invalid={Boolean(newEventError && !newEventTitle.trim())}
                            aria-describedby={newEventError ? 'leader-event-error' : undefined}
                            value={newEventTitle}
                            onChange={(e) => setNewEventTitle(e.target.value)}
                            placeholder="e.g. AI Prompt Engineering & Hack Night"
                            className="w-full p-2 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none bg-white"
                          />
                        </div>
                        <div>
                          <label htmlFor="leader-event-date" className="block text-[11px] font-semibold text-slate-700 mb-1">Date *</label>
                          <input
                            id="leader-event-date"
                            type="date"
                            required
                            aria-describedby={newEventError ? 'leader-event-error' : undefined}
                            value={newEventDate}
                            onChange={(e) => setNewEventDate(e.target.value)}
                            className="w-full p-2 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none bg-white"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label htmlFor="leader-event-time" className="block text-[11px] font-semibold text-slate-700 mb-1">Time (ET) *</label>
                          <input
                            id="leader-event-time"
                            type="text"
                            required
                            aria-describedby={newEventError ? 'leader-event-error' : undefined}
                            value={newEventTime}
                            onChange={(e) => setNewEventTime(e.target.value)}
                            placeholder="e.g. 7:00 PM"
                            className="w-full p-2 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none bg-white"
                          />
                        </div>
                        <div>
                          <label htmlFor="leader-event-format" className="block text-[11px] font-semibold text-slate-700 mb-1">Format *</label>
                          <select
                            id="leader-event-format"
                            value={newEventFormat}
                            onChange={(e) => {
                              const nextFmt = e.target.value;
                              setNewEventFormat(nextFmt);
                              setNewEventLocation((prev) => resolveLocationOnFormatChange(nextFmt, prev));
                            }}
                            className="w-full p-2 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none bg-white font-medium"
                          >
                            <option value="Virtual">Virtual (Zoom / Teams)</option>
                            <option value="In-Person">In-Person</option>
                            <option value="Hybrid">Hybrid</option>
                          </select>
                        </div>
                        <div>
                          <label htmlFor="leader-event-location" className="block text-[11px] font-semibold text-slate-700 mb-1">Location Details</label>
                          <input
                            id="leader-event-location"
                            type="text"
                            value={newEventLocation}
                            onChange={(e) => setNewEventLocation(e.target.value)}
                            placeholder="Zoom link or campus room"
                            className="w-full p-2 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none bg-white"
                          />
                        </div>
                      </div>

                      <div>
                        <label htmlFor="leader-event-url" className="block text-[11px] font-semibold text-slate-700 mb-1">Registration / OpenLab Link (Optional)</label>
                        <input
                          id="leader-event-url"
                          type="url"
                          value={newEventUrl}
                          onChange={(e) => setNewEventUrl(e.target.value)}
                          placeholder="https://openlab.sps.cuny.edu/events/..."
                          className="w-full p-2 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none bg-white"
                        />
                      </div>

                      <div>
                        <label htmlFor="leader-event-description" className="block text-[11px] font-semibold text-slate-700 mb-1">Description (Optional)</label>
                        <textarea
                          id="leader-event-description"
                          rows={2}
                          value={newEventDescription}
                          onChange={(e) => setNewEventDescription(e.target.value)}
                          placeholder="Brief overview of meeting agenda, guest speakers, or materials..."
                          className="w-full p-2 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none bg-white"
                        />
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setShowAddEventForm(false);
                            resetEventForm();
                          }}
                          className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-200/50 rounded-lg transition-colors cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="on-dark px-4 py-1.5 rounded-lg bg-[#0033A1] hover:bg-[#011D49] text-[#FFB71B] text-xs font-bold shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                        >
                          <CalendarCheck className="w-3.5 h-3.5" />
                          <span>{editingEventId ? 'Save Changes' : 'Publish Event'}</span>
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Event Cards List */}
                  <div className="space-y-3">
                    {events.length === 0 ? (
                      <div className="p-8 text-center bg-slate-50 border border-slate-200 rounded-xl text-slate-500 text-xs">
                        No events scheduled yet for {currentClub.name}. Click &quot;Add New Event&quot; above to schedule a meeting!
                      </div>
                    ) : (
                      events.map((ev) => (
                        <div
                          key={ev.eventId}
                          className="p-4 rounded-xl border border-slate-200 bg-white shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-indigo-300 transition-all"
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-bold text-slate-900">{ev.title}</span>
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-800">
                                {ev.format}
                              </span>
                            </div>
                            <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-3 gap-y-1">
                              <span>📅 {ev.date}</span>
                              <span>⏰ {ev.time}</span>
                              <span>📍 {formatEventLocationLabel(ev.format, ev.location)}</span>
                            </div>
                            {ev.description && (
                              <p className="text-xs text-slate-500 line-clamp-2 pt-1">{ev.description}</p>
                            )}
                            {ev.url && (
                              <a
                                href={ev.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] text-indigo-600 hover:text-indigo-800 font-semibold pt-1"
                              >
                                <span>Open Meeting Link</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>

                          {ev.eventId.startsWith('event-custom-') && (
                            <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingEventId(ev.eventId);
                                  setNewEventTitle(ev.title);
                                  setNewEventDate(ev.date);
                                  setNewEventTime(ev.time);
                                  setNewEventFormat(ev.format);
                                  setNewEventLocation(ev.location);
                                  setNewEventUrl(ev.url || '');
                                  setNewEventDescription(ev.description || '');
                                  setShowAddEventForm(true);
                                }}
                                className="px-2.5 py-1.5 rounded-lg text-slate-700 hover:bg-slate-100 border border-slate-200 text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                                title="Edit this custom event"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteEvent(ev.eventId, ev.title)}
                                className="px-2.5 py-1.5 rounded-lg text-red-600 hover:bg-red-50 border border-red-200 text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                                title="Delete this custom event"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Delete</span>
                              </button>
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* TAB 6: Official Social Media Accounts & Channels */}
              {activeTab === 'socials' && (
                <div className="space-y-6">
                  <div className="pb-2 border-b border-slate-200">
                    <h4 className="text-base font-bold text-slate-900">Official Social Media &amp; Communication Channels</h4>
                    <p className="text-xs text-slate-500">
                      Configure WhatsApp community invite, Instagram profile, and official website / OpenLab portal for {currentClub.name}. Changes immediately reflect on the public student directory.
                    </p>
                  </div>

                  <form onSubmit={handleSocialsSubmit} className="space-y-4 max-w-2xl">
                    {/* WhatsApp */}
                    <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-xs space-y-2">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-lg bg-[#25D366]/15 flex items-center justify-center text-[#25D366]">
                          <MessageCircle className="w-4 h-4" />
                        </div>
                        <div>
                          <label htmlFor="leader-whatsapp" className="text-xs font-bold text-slate-900 block">WhatsApp Group Invite URL</label>
                          <span className="text-[11px] text-slate-500">Official group chat invite link for peer discussions &amp; build alerts</span>
                        </div>
                      </div>
                      <input id="leader-whatsapp"
                        type="text"
                        value={whatsappInput}
                        onChange={(e) => setWhatsappInput(e.target.value)}
                        placeholder="https://chat.whatsapp.com/..."
                        className="w-full p-2.5 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white font-mono"
                      />
                      <div className="text-[10px] text-slate-400">Example: https://chat.whatsapp.com/LiEAv8DRlII7pMqN60PGj6</div>
                    </div>

                    {/* Instagram */}
                    <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-xs space-y-2">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-lg bg-pink-100 flex items-center justify-center text-pink-600">
                          <Instagram className="w-4 h-4" />
                        </div>
                        <div>
                          <label htmlFor="leader-instagram" className="text-xs font-bold text-slate-900 block">Instagram Profile or Handle</label>
                          <span className="text-[11px] text-slate-500">Promote meeting flyers, photo recaps, and stories to CUNY SPS students</span>
                        </div>
                      </div>
                      <input id="leader-instagram"
                        type="text"
                        value={instagramInput}
                        onChange={(e) => setInstagramInput(e.target.value)}
                        placeholder="@cuny_sps_ai_club or https://www.instagram.com/..."
                        className="w-full p-2.5 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-pink-500 focus:outline-none bg-white font-mono"
                      />
                      <div className="text-[10px] text-slate-400">Example: @cuny_sps_ai_club or https://www.instagram.com/cuny_sps_ai_club/</div>
                    </div>

                    {/* Website / OpenLab */}
                    <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-xs space-y-2">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-lg bg-blue-100 flex items-center justify-center text-blue-600">
                          <Globe className="w-4 h-4" />
                        </div>
                        <div>
                          <label htmlFor="leader-website" className="text-xs font-bold text-slate-900 block">Official Website or OpenLab Project Hub</label>
                          <span className="text-[11px] text-slate-500">Central website or OpenLab site where students learn more</span>
                        </div>
                      </div>
                      <input id="leader-website"
                        type="url"
                        value={websiteInput}
                        onChange={(e) => setWebsiteInput(e.target.value)}
                        placeholder="https://openlab.sps.cuny.edu/... or https://..."
                        className="w-full p-2.5 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none bg-white font-mono"
                      />
                      <div className="text-[10px] text-slate-400">Example: https://openlab.sps.cuny.edu/ai-club/</div>
                    </div>

                    {/* Facebook & LinkedIn (Optional) */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="p-3.5 rounded-xl border border-slate-200 bg-white shadow-xs space-y-1.5">
                        <label htmlFor="ClubLeaderWorkspaceModal-facebookInput" className="text-xs font-bold text-slate-900 block">Facebook Page URL (Optional)</label>
                        <input id="ClubLeaderWorkspaceModal-facebookInput"
                          type="text"
                          value={facebookInput}
                          onChange={(e) => setFacebookInput(e.target.value)}
                          placeholder="https://www.facebook.com/..."
                          className="w-full p-2 rounded-lg border border-slate-300 text-xs bg-white font-mono"
                        />
                      </div>
                      <div className="p-3.5 rounded-xl border border-slate-200 bg-white shadow-xs space-y-1.5">
                        <label htmlFor="ClubLeaderWorkspaceModal-linkedinInput" className="text-xs font-bold text-slate-900 block">LinkedIn Page URL (Optional)</label>
                        <input id="ClubLeaderWorkspaceModal-linkedinInput"
                          type="text"
                          value={linkedinInput}
                          onChange={(e) => setLinkedinInput(e.target.value)}
                          placeholder="https://www.linkedin.com/..."
                          className="w-full p-2 rounded-lg border border-slate-300 text-xs bg-white font-mono"
                        />
                      </div>
                    </div>

                    {/* Club Description & Contact Email */}
                    <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-xs space-y-3">
                      <div>
                        <label className="block text-xs font-bold">Club tagline<input className="block w-full border rounded p-2 my-2" maxLength={120} value={tagline} onChange={e=>setTagline(e.target.value)} /></label>
                        <label className="block text-xs font-bold">Meeting schedule<input className="block w-full border rounded p-2 my-2" maxLength={180} value={schedule} onChange={e=>setSchedule(e.target.value)} /></label>
                        <label htmlFor="ClubLeaderWorkspaceModal-clubDescInput"  className="text-xs font-bold text-slate-900 block mb-1">Club Mission / Description</label>
                        <textarea id="ClubLeaderWorkspaceModal-clubDescInput"
                          rows={2}
                          value={clubDescInput}
                          onChange={(e) => setClubDescInput(e.target.value)}
                          className="w-full p-2.5 rounded-lg border border-slate-300 text-xs bg-white"
                        />
                      </div>
                      <div>
                        <label htmlFor="ClubLeaderWorkspaceModal-clubEmailInput" className="text-xs font-bold text-slate-900 block mb-1">Club Contact Email</label>
                        <input id="ClubLeaderWorkspaceModal-clubEmailInput"
                          type="email"
                          value={clubEmailInput}
                          onChange={(e) => setClubEmailInput(e.target.value)}
                          className="w-full p-2.5 rounded-lg border border-slate-300 text-xs bg-white font-mono"
                        />
                      </div>
                    </div>

                    <div className="pt-2 flex items-center gap-3">
                      <button
                        type="submit"
                        className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-md transition-all flex items-center gap-2 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Save Social Media Accounts</span>
                      </button>
                      <span className="text-[11px] text-slate-500">
                        Live updates apply across all student directories immediately.
                      </span>
                    </div>
                  </form>

                  {/* Preview of Public Channels */}
                  <div className="p-4 rounded-xl border border-indigo-100 bg-indigo-50/50 space-y-2 max-w-2xl">
                    <span className="text-xs font-bold text-indigo-950 flex items-center gap-1.5">
                      <Share2 className="w-3.5 h-3.5 text-indigo-600" />
                      Live Preview of Public Channels
                    </span>
                    <p className="text-[11px] text-indigo-800">
                      Students visiting {currentClub.name}&apos;s profile on the public directory will see direct action buttons for:
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {whatsappInput.trim() && (
                        <span className="px-2.5 py-1 rounded-lg bg-[#0F7A3E] text-white text-xs font-bold flex items-center gap-1">
                          <MessageCircle className="w-3 h-3" /> WhatsApp
                        </span>
                      )}
                      {instagramInput.trim() && (
                        <span className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-[#833AB4] via-[#FD1D1D] to-[#F77737] text-white text-xs font-bold flex items-center gap-1">
                          <Instagram className="w-3 h-3" /> Instagram
                        </span>
                      )}
                      {websiteInput.trim() && (
                        <span className="on-dark px-2.5 py-1 rounded-lg bg-[#0033A1] text-white text-xs font-bold flex items-center gap-1">
                          <Globe className="w-3 h-3" /> Website
                        </span>
                      )}
                      {!whatsappInput.trim() && !instagramInput.trim() && !websiteInput.trim() && (
                        <span className="text-xs text-slate-400 italic">No channels configured yet.</span>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB: Space & Venue Requests (O-08) */}
              {activeTab === 'space-requests' && (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-200">
                    <div>
                      <h4 className="text-base font-bold text-slate-900">Campus Space &amp; Event Booking Requests</h4>
                      <p className="text-xs text-slate-500">
                        Request rooms or virtual slots for {currentClub.name} events and track Student Life approval notes.
                      </p>
                    </div>
                    {isLeader && (
                      <button
                        type="button"
                        onClick={() => setShowSpaceForm(!showSpaceForm)}
                        className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs self-start cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{showSpaceForm ? 'Cancel' : 'Request Event Space'}</span>
                      </button>
                    )}
                  </div>

                  {showSpaceForm && (
                    <form onSubmit={handleSpaceSubmit} className="p-4 bg-blue-50/60 border border-blue-200 rounded-xl space-y-3 text-xs">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label htmlFor="ClubLeaderWorkspaceModal-spaceEventTitle" className="block font-semibold text-slate-700 mb-1">Event Name *</label>
                          <input id="ClubLeaderWorkspaceModal-spaceEventTitle"
                            type="text"
                            required
                            value={spaceEventTitle}
                            onChange={(e) => setSpaceEventTitle(e.target.value)}
                            placeholder="e.g., Spring Civic Tech Showcase"
                            className="w-full p-2 rounded-lg border border-slate-300 bg-white text-xs"
                          />
                        </div>
                        <div>
                          <label htmlFor="ClubLeaderWorkspaceModal-spaceRoom" className="block font-semibold text-slate-700 mb-1">Preferred Room / Venue *</label>
                          <input id="ClubLeaderWorkspaceModal-spaceRoom"
                            type="text"
                            required
                            value={spaceRoom}
                            onChange={(e) => setSpaceRoom(e.target.value)}
                            placeholder="Room 402, 119 W 31st St Commons, or Any Available Room"
                            className="w-full p-2 rounded-lg border border-slate-300 bg-white text-xs"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        <div>
                          <label htmlFor="ClubLeaderWorkspaceModal-spaceDate" className="block font-semibold text-slate-700 mb-1">Date *</label>
                          <input id="ClubLeaderWorkspaceModal-spaceDate" type="date" required value={spaceDate} onChange={(e) => setSpaceDate(e.target.value)} className="w-full p-2 rounded-lg border border-slate-300 bg-white text-xs" />
                        </div>
                        <div>
                          <label htmlFor="ClubLeaderWorkspaceModal-spaceStartTime" className="block font-semibold text-slate-700 mb-1">Start Time *</label>
                          <input id="ClubLeaderWorkspaceModal-spaceStartTime" type="text" required value={spaceStartTime} onChange={(e) => setSpaceStartTime(e.target.value)} className="w-full p-2 rounded-lg border border-slate-300 bg-white text-xs" />
                        </div>
                        <div>
                          <label htmlFor="ClubLeaderWorkspaceModal-spaceEndTime" className="block font-semibold text-slate-700 mb-1">End Time *</label>
                          <input id="ClubLeaderWorkspaceModal-spaceEndTime" type="text" required value={spaceEndTime} onChange={(e) => setSpaceEndTime(e.target.value)} className="w-full p-2 rounded-lg border border-slate-300 bg-white text-xs" />
                        </div>
                        <div>
                          <label htmlFor="ClubLeaderWorkspaceModal-spaceAttendance" className="block font-semibold text-slate-700 mb-1">Est. Attendees</label>
                          <input id="ClubLeaderWorkspaceModal-spaceAttendance" type="number" min={5} value={spaceAttendance} onChange={(e) => setSpaceAttendance(Number(e.target.value))} className="w-full p-2 rounded-lg border border-slate-300 bg-white text-xs" />
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <input aria-label="Setup needs"
                          type="text"
                          value={spaceSetupNeeds}
                          onChange={(e) => setSpaceSetupNeeds(e.target.value)}
                          placeholder="Setup needs (chairs, AV/Zoom mic, catering...)"
                          className="sm:col-span-2 p-2 rounded-lg border border-slate-300 bg-white text-xs"
                        />
                        <input aria-label="Est. Cost ($)"
                          type="number"
                          min={0}
                          value={spaceCost}
                          onChange={(e) => setSpaceCost(Number(e.target.value))}
                          placeholder="Est. Cost ($)"
                          className="p-2 rounded-lg border border-slate-300 bg-white text-xs"
                        />
                      </div>
                      <button type="submit" className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer">
                        <Send className="w-3.5 h-3.5" />
                        <span>Submit Space Booking Request</span>
                      </button>
                    </form>
                  )}

                  <div className="space-y-3">
                    {spaceRequests.length === 0 ? (
                      <div className="p-8 text-center bg-slate-50 border border-dashed border-slate-200 rounded-xl text-xs text-slate-500">
                        No space or venue requests submitted for {currentClub.name} yet.
                      </div>
                    ) : (
                      spaceRequests.map((req) => (
                        <div key={req.id} className="p-4 rounded-xl border border-slate-200 bg-white shadow-xs space-y-2 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <div className="text-sm font-bold text-slate-900">{req.eventTitle}</div>
                              <div className="text-slate-500">
                                {req.date} · {req.startTime}–{req.endTime} · Venue: <strong>{req.room}</strong> · Est. {req.expectedAttendance} attendees
                              </div>
                            </div>
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                req.status === 'Approved'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : req.status === 'Declined'
                                  ? 'bg-red-100 text-red-800'
                                  : req.status === 'Changes Requested'
                                  ? 'bg-purple-100 text-purple-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {req.status}
                            </span>
                          </div>
                          <div className="text-slate-600">Setup: {req.setupNeeds}</div>
                          {req.adminFeedback && (
                            <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-950">
                              <strong>Admin Decision ({req.reviewedBy}):</strong> {req.adminFeedback}
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* Community & Operations Sub-Views (O-05 Questions, O-06 Blog, O-07 Forums, O-10 Resources, O-11 Analytics, O-12 Broadcasts) */}
              {activeTab === 'tickets' && (
                <AdminSupportTicketsPanel key={effectiveClubId}
                  mode="requester"
                  currentUserName={currentUser.name}
                  currentUserEmail={currentUser.email}
                  clubId={effectiveClubId}
                  clubName={CLUBS_DATA.find((c) => c.clubId === effectiveClubId)?.name}
                />
              )}

              {activeTab === 'media-docs' && (
                <ClubMediaAndDocsPanel key={effectiveClubId}
                  clubId={effectiveClubId}
                  clubName={CLUBS_DATA.find((c) => c.clubId === effectiveClubId)?.name || 'Your Club'}
                  canManage={true}
                  canViewMemberDocs={true}
                  currentUserName={currentUser.name}
                />
              )}

              {(activeTab === 'questions' ||
                activeTab === 'blog' ||
                activeTab === 'forums' ||
                activeTab === 'resources' ||
                activeTab === 'analytics' ||
                activeTab === 'broadcasts') && (
                <ClubCommunityToolsPanel
                  club={currentClub}
                  currentUser={currentUser}
                  mode="officer"
                  activeSection={activeTab}
                  onNotify={(msg) => {
                    setActionSuccessNotice(msg);
                    setTimeout(() => setActionSuccessNotice(null), 3500);
                  }}
                />
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 flex-shrink-0">
          <div className="flex items-center gap-3">
            <span>Active Role: <strong className="text-slate-800">{currentUser.title}</strong></span>
            <button
              type="button"
              onClick={() => {
                ecosystemStore.logout();
                onClose();
              }}
              className="px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 font-medium transition-colors cursor-pointer flex items-center gap-1"
            >
              <LogOut className="w-3 h-3" />
              <span>{demoRole ? 'Exit demo' : 'Sign Out'}</span>
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Student Discovery View</span>
          </button>
        </div>
      </div>
    </div>
  );
}
