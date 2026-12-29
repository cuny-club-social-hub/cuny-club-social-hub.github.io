import {ClubMediaAndDocsPanel} from './ClubMediaAndDocsPanel';
import { RosterError, revokeRosterAccess, type RosterRemoval } from '../lib/rosterAccess';
import { demoRole } from '../lib/supabaseClient';
import { containModalFocus } from '../lib/containModalFocus';
import React, { useState, useEffect } from 'react';
import {
  FolderOpen,
  Shield,
  Users,
  DollarSign,
  FileText,
  Download,
  Copy,
  CheckCircle2,
  XCircle,
  Clock,
  ArrowLeft,
  Building2,
  Filter,
  Mail,
  Search,
  AlertTriangle,
  Award,
  Sparkles,
  ExternalLink,
  Database,
  RefreshCw,
  UserPlus,
  UserMinus,
  GraduationCap,
  KeyRound,
  Check,
  X,
  Share2,
  Globe,
  MessageCircle,
  Instagram,
  Calendar,
  CalendarCheck,
  Trash2,
  Plus,
  BarChart3,
  Megaphone,
  Ticket,
  Pin,
  Edit3,
  ChevronLeft,
  ChevronRight,
  Ban,
  Upload,
  LogOut
} from 'lucide-react';
import {
  ecosystemStore,
  EcosystemUser,
  BudgetRequest,
  JoinClubRequest,
  ClubMemberRecord,
  ExecutiveOfficerRecord,
  SpaceBookingRequest,
  PlatformAnnouncement
} from '../data/ecosystemStore';
import { AdminSupportTicketsPanel } from './AdminSupportTicketsPanel';
import { CLUBS_DATA, DiscoveryEvent } from '../data/clubDiscoveryData';
import { isValidCunyEmail, isDemoPersona } from '../lib/cunyAuth';
import {
  fetchExecutiveProfilesFromSupabase,
  upsertMembersBatchToSupabase,
  upsertExecutiveProfilesToSupabase,
} from '../lib/supabaseClient';
import {
  resolveLocationOnFormatChange,
  formatEventLocationLabel,
  validateAndNormalizeEventInput,
  isEventUpcoming
} from '../utils/schoolCalendarSync';
import { campusDate } from '../utils/calendarDates';

interface AdminPortalViewProps {
  currentAdmin?: EcosystemUser;
  currentUser?: EcosystemUser;
  onExitToStudentView?: () => void;
  onOpenLeaderPortal?: () => void;
}

export function AdminPortalView({
  currentAdmin,
  currentUser,
  onExitToStudentView,
  onOpenLeaderPortal,
}: AdminPortalViewProps) {
  const adminUser = currentAdmin || currentUser;
  const isAuthorizedAdmin = adminUser && adminUser.roleLayer === 'ADMIN';

  const [activeTab, setActiveTab] = useState<'requests' | 'executives' | 'rosters' | 'media' | 'clubs' | 'reports' | 'announcements' | 'tickets'>('requests');
  const [requestFilter, setRequestFilter] = useState<'all' | 'budget' | 'space' | 'joins'>('all');
  const [selectedClubRoster, setSelectedClubRoster] = useState<string>('all');
  const [selectedExecClub, setSelectedExecClub] = useState<string>('all');
  const [searchMemberQuery, setSearchMemberQuery] = useState('');
  const [searchExecQuery, setSearchExecQuery] = useState('');

  // Member Roster Import / Add Member State
  const [showImportMemberPanel, setShowImportMemberPanel] = useState(false);
  const [importTargetClubId, setImportTargetClubId] = useState<string>('club-ai');
  const [csvPasteInput, setCsvPasteInput] = useState('');
  const [importSummaryNotice, setImportSummaryNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberEmail, setNewMemberEmail] = useState('');
  const [newMemberMajor, setNewMemberMajor] = useState('');
  const [newMemberRole, setNewMemberRole] = useState<ClubMemberRecord['role']>('Active Member');

  // Executive Roster CSV Import State
  const [showImportExecPanel, setShowImportExecPanel] = useState(false);
  const [execImportTargetClubId, setExecImportTargetClubId] = useState<string>('club-ai');
  const [execCsvPasteInput, setExecCsvPasteInput] = useState('');
  const [execImportSummaryNotice, setExecImportSummaryNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Local state synced synchronously from store (avoids initial 0 flash)
  const [budgetRequests, setBudgetRequests] = useState<BudgetRequest[]>(() => ecosystemStore.getBudgetRequests());
  const [spaceRequests, setSpaceRequests] = useState<SpaceBookingRequest[]>(() => ecosystemStore.getSpaceRequests());
  const [joinRequests, setJoinRequests] = useState<JoinClubRequest[]>(() => ecosystemStore.getJoinRequests());
  const [allMembers, setAllMembers] = useState<ClubMemberRecord[]>(() => ecosystemStore.getMembers());
  const [executiveOfficers, setExecutiveOfficers] = useState<ExecutiveOfficerRecord[]>(() =>
    isDemoPersona(adminUser) ? ecosystemStore.getExecutiveOfficers() : []
  );
  const [announcements, setAnnouncements] = useState<PlatformAnnouncement[]>(() => ecosystemStore.getAnnouncements());
  const [approvedAmountInput, setApprovedAmountInput] = useState<Record<string, string>>({});
  const [requestActionError, setRequestActionError] = useState<string | null>(null);
  const [reportClubFilter, setReportClubFilter] = useState<string>('all');

  // Announcements Composer State (A-07)
  const [annTitle, setAnnTitle] = useState('');
  const [annMessage, setAnnMessage] = useState('');
  const [annDeadline, setAnnDeadline] = useState('');
  const [annPriority, setAnnPriority] = useState<'Normal' | 'Important' | 'Critical'>('Important');
  const [annPin, setAnnPin] = useState(true);

  // Club & Channels Management State (Admin Platform-Wide Control)
  const [selectedManageClubId, setSelectedManageClubId] = useState<string>('club-ai');
  const [adminWhatsappInput, setAdminWhatsappInput] = useState('');
  const [adminInstagramInput, setAdminInstagramInput] = useState('');
  const [adminWebsiteInput, setAdminWebsiteInput] = useState('');
  const [adminAdvisorInput, setAdminAdvisorInput] = useState('');
  const [adminBudgetCapInput, setAdminBudgetCapInput] = useState('500');
  const [adminClubSuspended, setAdminClubSuspended] = useState(false);
  const [adminEvents, setAdminEvents] = useState<DiscoveryEvent[]>([]);
  const [adminEditingEventId, setAdminEditingEventId] = useState<string | null>(null);
  const [showAdminAddEventForm, setShowAdminAddEventForm] = useState(false);
  const [adminEventTitle, setAdminEventTitle] = useState('');
  const [adminEventDate, setAdminEventDate] = useState(() => campusDate());
  const [adminEventTime, setAdminEventTime] = useState('7:00 PM');
  const [adminEventFormat, setAdminEventFormat] = useState('Virtual');
  const [adminEventLocation, setAdminEventLocation] = useState('Zoom (Virtual)');
  const [adminEventUrl, setAdminEventUrl] = useState('');
  const [adminEventDescription, setAdminEventDescription] = useState('');
  const [adminEventError, setAdminEventError] = useState<string | null>(null);

  const resetAdminEventForm = () => {
    setAdminEditingEventId(null);
    setAdminEventTitle('');
    setAdminEventDate(campusDate());
    setAdminEventTime('7:00 PM');
    setAdminEventFormat('Virtual');
    setAdminEventLocation('Zoom (Virtual)');
    setAdminEventUrl('');
    setAdminEventDescription('');
    setAdminEventError(null);
  };

  // Modals for Add / Replace / Remove Officer
  const [showAddOfficerModal, setShowAddOfficerModal] = useState(false);
  const [replacingOfficer, setReplacingOfficer] = useState<ExecutiveOfficerRecord | null>(null);
  const [removal, setRemoval] = useState<RosterRemoval | null>(null);
  const [savingRemoval, setSavingRemoval] = useState(false);
  const [removalError, setRemovalError] = useState('');
  const [rosterRevision, refreshRosters] = React.useReducer(n => n + 1, 0);
  const removalDialog = React.useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (removal) removalDialog.current?.showModal();
  }, [removal]);

  // New Club Charter Form State (Admin Authority)
  const [showAddClubModal, setShowAddClubModal] = useState(false);
  const [newClubName, setNewClubName] = useState('');
  const [newClubShortCode, setNewClubShortCode] = useState('');
  const [newClubCategory, setNewClubCategory] = useState('Academic & Technology');
  const [newClubEmail, setNewClubEmail] = useState('');
  const [newClubDescription, setNewClubDescription] = useState('');
  const [newClubWelcomes, setNewClubWelcomes] = useState('');
  const [newClubAccentColor, setNewClubAccentColor] = useState('#0033A1');
  const [newClubWhatsapp, setNewClubWhatsapp] = useState('');
  const [newClubInstagram, setNewClubInstagram] = useState('');
  const [newClubWebsite, setNewClubWebsite] = useState('');
  const [addClubError, setAddClubError] = useState<string | null>(null);

  // New Officer Form State
  const [newOfficerName, setNewOfficerName] = useState('');
  const [newOfficerEmail, setNewOfficerEmail] = useState('');
  const [newOfficerClubId, setNewOfficerClubId] = useState('club-ai');
  const [newOfficerTitle, setNewOfficerTitle] = useState('Club President');
  const [newOfficerLayer, setNewOfficerLayer] = useState<'LEADER' | 'ADMIN'>('LEADER');
  const [addOfficerError, setAddOfficerError] = useState<string | null>(null);

  // Replacement Form State
  const [replacementName, setReplacementName] = useState('');
  const [replacementEmail, setReplacementEmail] = useState('');
  const [replacementTitle, setReplacementTitle] = useState('');
  const [replaceError, setReplaceError] = useState<string | null>(null);

  // Action status / toasts
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [decisionNotesInput, setDecisionNotesInput] = useState<{ [id: string]: string }>({});
  const adminTabRowRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [activeTab]);

  const refreshManageClub = (clubId: string) => {
    const socials = ecosystemStore.getClubSocials(clubId);
    setAdminWhatsappInput(socials.whatsapp || '');
    setAdminInstagramInput(socials.instagram || '');
    setAdminWebsiteInput(socials.website || '');
    const gov = ecosystemStore.getClubGovernance(clubId);
    setAdminAdvisorInput(gov.advisorName || '');
    setAdminBudgetCapInput(String(gov.budgetCap));
    setAdminClubSuspended(gov.suspended);
    setAdminEvents(ecosystemStore.getClubEvents(clubId));
  };

  useEffect(() => {
    if (activeTab === 'reports') return ecosystemStore.openRoster();
    if (activeTab === 'rosters') return ecosystemStore.openRoster(selectedClubRoster === 'all' ? undefined : selectedClubRoster);
  }, [activeTab, selectedClubRoster, rosterRevision]);

  useEffect(() => {
    if (isDemoPersona(adminUser)) return;
    let current = true;
    const clubMap = Object.fromEntries(CLUBS_DATA.map((c) => [c.clubId, c.name]));
    void fetchExecutiveProfilesFromSupabase(clubMap).then((rows) => {
      if (current && rows) setExecutiveOfficers(rows);
    });
    return () => { current = false; };
  }, [adminUser, rosterRevision, selectedManageClubId]);

  const refreshData = () => {
    setBudgetRequests(ecosystemStore.getBudgetRequests());
    setSpaceRequests(ecosystemStore.getSpaceRequests());
    setJoinRequests(ecosystemStore.getJoinRequests());
    setAllMembers(ecosystemStore.getMembers());
    if (isDemoPersona(adminUser)) {
      setExecutiveOfficers(ecosystemStore.getExecutiveOfficers());
    }
    setAnnouncements(ecosystemStore.getAnnouncements());
    refreshManageClub(selectedManageClubId);
  };

  useEffect(() => {
    refreshData();
    const unsub = ecosystemStore.subscribe(() => {
      refreshData();
    });
    return () => unsub();
  }, [selectedManageClubId]);

  const showToast = (msg: string) => {
    setStatusToast(msg);
    setTimeout(() => setStatusToast(null), 3500);
  };

  const getAdminActor = () => {
    if (!adminUser || adminUser.roleLayer !== 'ADMIN') {
      setRequestActionError('Admin access is required to review this request.');
      return null;
    }
    return adminUser;
  };

  // Budget Decision Handler
  const handleBudgetDecision = (id: string, status: 'Approved' | 'Rejected' | 'Under Review') => {
    const actor = getAdminActor();
    if (!actor) return;
    setRequestActionError(null);
    const rawNote = decisionNotesInput[id] ?? '';
    if (status === 'Rejected' && !rawNote.trim()) {
      setRequestActionError('Feedback note is required when declining a budget request.');
      return;
    }
    const notes =
      rawNote.trim() ||
      (status === 'Approved' ? `Approved in full by ${actor.name}.` : `Marked under review by ${actor.name}.`);
    const editedAmount = approvedAmountInput[id] ? Number(approvedAmountInput[id]) : undefined;
    const res = ecosystemStore.reviewBudgetRequest(id, status, actor.name, notes, editedAmount);
    if (!res.success) {
      setRequestActionError(res.error || 'Unable to save budget decision.');
      return;
    }
    showToast(`Budget request ${id} marked as ${status}.`);
  };

  // Space Booking Decision Handler (A-05)
  const handleSpaceDecision = async (
    req: SpaceBookingRequest,
    status: 'Approved' | 'Changes Requested' | 'Declined',
    publishToCalendar = false
  ) => {
    const actor = getAdminActor();
    if (!actor) return;
    setRequestActionError(null);
    const note = (decisionNotesInput[req.id] || '').trim() || (status === 'Approved' ? `Venue approved by ${actor.name}.` : '');
    const res = ecosystemStore.reviewSpaceRequest(req.id, status, actor.name, note);
    if (!res.success) {
      setRequestActionError(res.error || 'Unable to process space request.');
      return;
    }
    if (status === 'Approved' && publishToCalendar) {
      if (!await ecosystemStore.addEvent({
        eventId: `event-custom-space-${Date.now()}`,
        clubId: req.clubId,
        clubName: req.clubName,
        title: req.eventTitle,
        description: `Approved campus event (${req.setupNeeds})`,
        date: req.date,
        time: req.startTime,
        format: req.room.toLowerCase().includes('virtual') || req.room.toLowerCase().includes('zoom') ? 'Virtual' : 'In-Person',
        location: req.room,
      })) return showToast('Space approved, but calendar publication failed. Retry from the calendar.');
      showToast(`Approved "${req.eventTitle}" and published to the public campus calendar!`);
    } else {
      showToast(`Space request "${req.eventTitle}" marked as ${status}.`);
    }
  };

  // Join Request Decision Handler
  const handleJoinDecision = async (id: string, status: 'Approved' | 'Rejected', studentName: string) => {
    const actor = getAdminActor();
    if (!actor) return;
    const saved = await ecosystemStore.reviewJoinRequest(id, status, `${actor.name} (Platform Admin)`);
    if (!saved) return showToast('Could not save this decision. Refresh and check your club access and the request status.');
    showToast(`Join request for ${studentName} ${status.toLowerCase()}.`);
  };

  // Email Copy Handler
  const handleCopyEmails = () => {
    const emailsText = ecosystemStore.exportEmailsText(
      selectedClubRoster === 'all' ? undefined : selectedClubRoster
    );
    if (navigator.clipboard) {
      navigator.clipboard.writeText(emailsText);
      showToast('All email addresses copied to clipboard for direct broadcast mailing!');
    }
  };

  // CSV Download Handler
  const handleDownloadCsv = () => {
    const csvContent = ecosystemStore.exportMembersCsv(
      selectedClubRoster === 'all' ? undefined : selectedClubRoster
    );
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute(
      'download',
      `cuny-sps-club-roster-${selectedClubRoster}-${new Date().toISOString().split('T')[0]}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Downloaded membership roster CSV for CUNY Central reporting.');
  };

  // Admin Club Channels & Events Handlers
  const handleAdminSocialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetClub = CLUBS_DATA.find((c) => c.clubId === selectedManageClubId);
    if (!await ecosystemStore.publishChannels(selectedManageClubId, {
      whatsapp: adminWhatsappInput.trim(),
      instagram: adminInstagramInput.trim(),
      website: adminWebsiteInput.trim(),
    })) return showToast('Could not save club channels. Check access and retry.');
    showToast(`Updated social accounts for ${targetClub?.name || selectedManageClubId}!`);
  };

  const handleAdminAddEventSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminEventError(null);
    const targetClub = CLUBS_DATA.find((c) => c.clubId === selectedManageClubId) || CLUBS_DATA[0];

    const validation = validateAndNormalizeEventInput({
      title: adminEventTitle,
      date: adminEventDate,
      time: adminEventTime,
      format: adminEventFormat,
      location: adminEventLocation,
      url: adminEventUrl,
      description: adminEventDescription,
      clubName: targetClub.name,
      minDate: adminEditingEventId ? undefined : campusDate(),
    });

    if (!validation.ok) {
      setAdminEventError(validation.error);
      return;
    }

    if (adminEditingEventId) {
      if (!await ecosystemStore.updateEvent(adminEditingEventId, {
        title: validation.data.title,
        description: validation.data.description,
        date: validation.data.date,
        time: validation.data.time,
        format: validation.data.format,
        location: validation.data.location,
        url: validation.data.url,
      })) return showToast('Could not save changes. Check your connection and access, then try again.');
      setShowAdminAddEventForm(false);
      resetAdminEventForm();
      showToast(`Updated "${validation.data.title}" for ${targetClub.name}.`);
      return;
    }

    const newEvent: DiscoveryEvent = {
      eventId: `event-custom-${Date.now()}`,
      clubId: targetClub.clubId,
      clubName: targetClub.name,
      title: validation.data.title,
      description: validation.data.description,
      date: validation.data.date,
      time: validation.data.time,
      format: validation.data.format,
      location: validation.data.location,
      url: validation.data.url,
    };

    if (!await ecosystemStore.addEvent(newEvent)) return showToast('Could not save changes. Check your connection and access, then try again.');
    setShowAdminAddEventForm(false);
    resetAdminEventForm();
    showToast(`Published "${newEvent.title}" for ${targetClub.name} to campus calendar!`);
  };

  const handleAdminGovernanceSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawCap = Number(adminBudgetCapInput);
    const clampedCap = Number.isNaN(rawCap) || rawCap < 0 ? 500 : Math.min(500, rawCap);
    setAdminBudgetCapInput(String(clampedCap));
    if (!await ecosystemStore.updateClubGovernance(selectedManageClubId, {
      advisorName: adminAdvisorInput.trim(),
      budgetCap: clampedCap,
      suspended: adminClubSuspended,
    })) return showToast('Could not save changes. Check your connection and access, then try again.');
    if (demoRole) return showToast('Preview only. These settings reset on page refresh.');
    showToast(
      rawCap > 500
        ? `Capped ${selectedManageClubObj.name} semester budget at the $500.00 institutional limit.`
        : `Saved governance settings (advisor, budget cap, standing) for ${selectedManageClubObj.name}.`
    );
  };

  const handleToggleClubActive = async (clubId: string, clubName: string) => {
    const next = !ecosystemStore.isClubSuspended(clubId);
    if (!await ecosystemStore.updateClubGovernance(clubId, { suspended: next })) return showToast('Could not save changes. Check your connection and access, then try again.');
    if (clubId === selectedManageClubId) setAdminClubSuspended(next);
    showToast(
      next
        ? `${clubName} is now Inactive. Hidden from the public directory and event lists until reactivated.`
        : `${clubName} is now Active. Visible on the public directory and events.`
    );
  };

  const handleToggleSuspendClub = () => handleToggleClubActive(selectedManageClubId, selectedManageClubObj.name);

  const handleCreateAnnouncement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annMessage.trim()) return;
    ecosystemStore.addAnnouncement({
      title: annTitle.trim(),
      message: annMessage.trim(),
      deadline: annDeadline.trim() || undefined,
      priority: annPriority,
      pinned: annPin,
      postedBy: adminUser?.name || 'Student Life Admin',
    });
    setAnnTitle('');
    setAnnMessage('');
    setAnnDeadline('');
    showToast(annPin ? 'Announcement posted & pinned to all dashboards.' : 'Announcement posted.');
  };

  // Member Roster Add / CSV Import / Remove Handlers
  const handleAddSingleMember = (e: React.FormEvent) => {
    e.preventDefault();
    setImportSummaryNotice(null);
    const targetId = selectedClubRoster !== 'all' ? selectedClubRoster : importTargetClubId;
    const res = ecosystemStore.addClubMember({
      clubId: targetId,
      name: newMemberName.trim(),
      email: newMemberEmail.trim(),
      major: newMemberMajor.trim(),
      role: newMemberRole,
    });
    if (!res.success) {
      setImportSummaryNotice({ type: 'error', text: res.error || 'Unable to add member.' });
      return;
    }
    setNewMemberName('');
    setNewMemberEmail('');
    setNewMemberMajor('');
    setImportSummaryNotice({
      type: 'success',
      text: `Added ${res.member?.name} (${res.member?.email}) to ${res.member?.clubName}. They can now verify with their 6-digit CUNY OTP.`,
    });
    showToast(`Added ${res.member?.name} to ${res.member?.clubName}.`);
  };

  const handleImportCsvSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setImportSummaryNotice(null);
    const targetId = selectedClubRoster !== 'all' ? selectedClubRoster : importTargetClubId;
    if (!csvPasteInput.trim()) {
      const msg = 'Please choose a .csv file or paste student email rows before clicking Import CSV Roster.';
      setImportSummaryNotice({ type: 'error', text: msg });
      showToast(msg);
      return;
    }

    const result = ecosystemStore.importClubMembersCsv(targetId, csvPasteInput);
    const targetClubName = CLUBS_DATA.find((c) => c.clubId === targetId)?.name || targetId;

    if (result.error) {
      setImportSummaryNotice({ type: 'error', text: result.error });
      showToast(result.error);
      return;
    }

    if (result.added === 0 && result.skipped === 0 && result.invalid.length === 0) {
      const msg = 'No valid email rows detected. Check that your CSV includes a CUNY Email column.';
      setImportSummaryNotice({ type: 'error', text: msg });
      showToast(msg);
      return;
    }

    const parts = [`Imported ${result.added} member(s) into ${targetClubName}`];
    if (result.leadersAssigned && result.leadersAssigned > 0) {
      parts.push(`${result.leadersAssigned} granted Leader/Admin portal access`);
    }
    if (result.skipped > 0) parts.push(`${result.skipped} duplicate(s) already active — skipped`);
    if (result.invalid.length > 0) parts.push(`${result.invalid.length} non-CUNY or invalid entry rejected (${result.invalid.slice(0, 3).join(', ')})`);

    const summary = parts.join(' · ');
    setImportSummaryNotice({
      type: result.added > 0 || (result.leadersAssigned ?? 0) > 0 ? 'success' : 'error',
      text: summary,
    });
    showToast(summary);
    if (result.added > 0 || (result.leadersAssigned ?? 0) > 0) {
      setCsvPasteInput('');
      setSelectedClubRoster(targetId);

      // Persist imported rows to Supabase when signed in as a verified (non-demo) admin
      if (!isDemoPersona(adminUser)) {
        const clubMembers = ecosystemStore.getMembers(targetId);
        void upsertMembersBatchToSupabase(clubMembers).then((syncRes) => {
          if (syncRes.ok) {
            showToast(`Synced ${syncRes.count} roster record(s) to Supabase.`);
          } else if (syncRes.error) {
            setImportSummaryNotice({
              type: 'error',
              text: `${summary} · Supabase sync failed: ${syncRes.error}`,
            });
          }
        });
        if (result.leadersAssigned && result.leadersAssigned > 0) {
          const activeExecs = ecosystemStore.getActiveExecutiveOfficers();
          void upsertExecutiveProfilesToSupabase(activeExecs);
        }
      }
    }
  };

  const handleCsvFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = String(ev.target?.result || '').replace(/^\uFEFF/, '');
      setCsvPasteInput(content);
      const msg = `Loaded "${file.name}". Click the green "Import CSV Roster" button below to add them.`;
      setImportSummaryNotice({
        type: 'success',
        text: msg,
      });
      showToast(msg);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleDownloadCsvTemplate = () => {
    const targetId = selectedClubRoster !== 'all' ? selectedClubRoster : importTargetClubId;
    const defaultClubName =
      CLUBS_DATA.find((c) => c.clubId === targetId)?.name || 'Artificial Intelligence Club';
    const sample = [
      'Student Name,CUNY Email,Club Organization,Role Designation,Status',
      `Jordan Alvarez,jordan.alvarez12@login.cuny.edu,"${defaultClubName}",Member,Active`,
      `Sarah Chen,sarah.chen@stu-mail.sps.cuny.edu,"${defaultClubName}",Leader,Active`,
    ].join('\n');
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'cuny-sps-club-member-import-template.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const confirmRemoval = async () => {
    if (!removal || !isAuthorizedAdmin || savingRemoval || removalError) return;
    setSavingRemoval(true);
    try {
      if (demoRole || isDemoPersona(adminUser)) {
        const changed = removal.kind === 'member'
          ? ecosystemStore.removeClubMember(removal.person.memberId)
          : removal.kind === 'revoke'
            ? ecosystemStore.removeExecutiveOfficer(removal.person.id)
            : ecosystemStore.deleteExecutiveOfficer(removal.person.id);
        if (!changed) throw new Error('Missing demo record');
      } else {
        await revokeRosterAccess(removal);
        setExecutiveOfficers([]);
        refreshRosters();
      }
      removalDialog.current?.close();
      const graduated = removal.kind === 'revoke' && removal.person.roleLayer === 'LEADER';
      showToast(`${graduated ? 'Marked as graduated' : 'Removed from this roster'} — ${removal.person.name}.`);
    } catch (error) {
      setRemovalError(error instanceof RosterError ? error.message : 'Could not confirm this change. Close and refresh the roster before trying again.');
      refreshRosters();
    } finally {
      setSavingRemoval(false);
    }
  };

  const handleDownloadExecCsv = () => {
    const csvContent = ecosystemStore.exportExecutiveOfficersCsv(selectedExecClub);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `cuny-sps-executive-roster-${selectedExecClub}-${campusDate()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('Exported Official Club Executive Roster CSV.');
  };

  const handleDownloadExecCsvTemplate = () => {
    const targetId =
      selectedExecClub !== 'all' && selectedExecClub !== 'admin'
        ? selectedExecClub
        : execImportTargetClubId;
    const defaultClubName =
      CLUBS_DATA.find((c) => c.clubId === targetId)?.name || 'Artificial Intelligence Club';
    const sample = [
      'Executive Officer,Official CUNY Email,Charter / Organization,Access Role,Status',
      `Sarah Chen,sarah.chen@login.cuny.edu,"${defaultClubName}",Level 2 Leader,Active`,
      'Jordan Alvarez,jordan.alvarez12@login.cuny.edu,"Student Association / Platform",Level 3 Admin,Active',
    ].join('\n');
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'cuny-sps-executive-roster-import-template.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExecCsvFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = String(ev.target?.result || '').replace(/^\uFEFF/, '');
      setExecCsvPasteInput(content);
      const msg = `Loaded "${file.name}". Click the green "Import Executive CSV" button below to add them.`;
      setExecImportSummaryNotice({ type: 'success', text: msg });
      showToast(msg);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleImportExecCsvSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setExecImportSummaryNotice(null);
    const targetId =
      selectedExecClub !== 'all' && selectedExecClub !== 'admin'
        ? selectedExecClub
        : execImportTargetClubId;
    if (!execCsvPasteInput.trim()) {
      const msg = 'Please choose a .csv file or paste executive rows before clicking Import Executive CSV.';
      setExecImportSummaryNotice({ type: 'error', text: msg });
      showToast(msg);
      return;
    }

    const result = ecosystemStore.importExecutiveOfficersCsv(targetId, execCsvPasteInput);
    if (result.error) {
      setExecImportSummaryNotice({ type: 'error', text: result.error });
      showToast(result.error);
      return;
    }

    if (result.added === 0 && result.skipped === 0 && result.invalid.length === 0) {
      const msg = 'No valid email rows detected. Check that your CSV includes an Official CUNY Email column.';
      setExecImportSummaryNotice({ type: 'error', text: msg });
      showToast(msg);
      return;
    }

    const parts = [`Imported ${result.added} executive officer(s)`];
    if (result.skipped > 0) parts.push(`${result.skipped} duplicate(s) already active — skipped`);
    if (result.invalid.length > 0) {
      parts.push(`${result.invalid.length} non-CUNY or invalid entry rejected (${result.invalid.slice(0, 3).join(', ')})`);
    }
    const summary = parts.join(' · ');
    setExecImportSummaryNotice({
      type: result.added > 0 ? 'success' : 'error',
      text: summary,
    });
    showToast(summary);
    if (result.added > 0) {
      setExecCsvPasteInput('');

      // Persist imported executive officers to Supabase when signed in as a verified (non-demo) admin
      if (!isDemoPersona(adminUser)) {
        const allExecs = ecosystemStore.getExecutiveOfficers();
        void upsertExecutiveProfilesToSupabase(allExecs).then((syncRes) => {
          if (syncRes.ok) {
            showToast(`Synced ${syncRes.count} executive profile(s) to Supabase.`);
          } else if (syncRes.error) {
            setExecImportSummaryNotice({
              type: 'error',
              text: `${summary} · Supabase sync failed: ${syncRes.error}`,
            });
          }
        });
      }
    }
  };

  const handleAdminDeleteEvent = async (eventId: string, title: string) => {
    if (!await ecosystemStore.deleteEvent(eventId)) return showToast('Could not save changes. Check your connection and access, then try again.');
    showToast(`Deleted event "${title}".`);
  };

  // Charter New Club Submit Handler (Admin Authority)
  const handleAddClubSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAddClubError(null);

    const name = newClubName.trim();
    const shortCode = newClubShortCode.trim().toUpperCase();
    const email = newClubEmail.trim().toLowerCase();
    const description = newClubDescription.trim();

    if (!name) {
      setAddClubError('Please enter the club name.');
      return;
    }
    if (!shortCode) {
      setAddClubError('Please enter a short code / acronym (e.g. ROBO, FIS).');
      return;
    }
    if (!email || !email.includes('@')) {
      setAddClubError('Please enter a valid institutional contact email.');
      return;
    }
    if (!description) {
      setAddClubError('Please provide a brief club description / mission.');
      return;
    }

    const createdClub = ecosystemStore.addClub({
      name,
      shortCode,
      category: newClubCategory,
      description,
      contactEmail: email,
      whoItWelcomes: newClubWelcomes.trim() || undefined,
      accentColor: newClubAccentColor,
      whatsapp: newClubWhatsapp.trim() || undefined,
      instagram: newClubInstagram.trim() || undefined,
      website: newClubWebsite.trim() || undefined,
    });

    setSelectedManageClubId(createdClub.clubId);
    setShowAddClubModal(false);
    setNewClubName('');
    setNewClubShortCode('');
    setNewClubEmail('');
    setNewClubDescription('');
    setNewClubWelcomes('');
    setNewClubWhatsapp('');
    setNewClubInstagram('');
    setNewClubWebsite('');

    showToast(`Chartered new student club: ${createdClub.name}! Live on public directory.`);
  };

  // Add Officer Submit Handler
  const handleAddOfficerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAddOfficerError(null);

    const name = newOfficerName.trim();
    const email = newOfficerEmail.trim().toLowerCase();
    const title = newOfficerTitle.trim();

    if (!name) {
      setAddOfficerError('Please enter the officer full name.');
      return;
    }

    if (!isValidCunyEmail(email)) {
      setAddOfficerError('Officer email must be an authentic CUNY email (@login.cuny.edu, @spsmail.cuny.edu, or @cuny.edu).');
      return;
    }

    if (!title) {
      setAddOfficerError('Please provide an official executive title.');
      return;
    }

    const club = CLUBS_DATA.find((c) => c.clubId === newOfficerClubId);

    ecosystemStore.addExecutiveOfficer({
      name,
      email,
      roleLayer: newOfficerLayer,
      title,
      departmentOrMajor: 'CUNY SPS Student',
      associatedClubId: newOfficerLayer === 'LEADER' ? newOfficerClubId : undefined,
      associatedClubName: newOfficerLayer === 'LEADER' ? (club?.name || 'Student Club') : undefined,
    });

    showToast(`Executive clearance granted to ${name} (${email}).`);
    setShowAddOfficerModal(false);
    setNewOfficerName('');
    setNewOfficerEmail('');
    setNewOfficerTitle('Club President');
  };

  // Replace Officer (Graduation Handover) Submit Handler
  const handleReplaceOfficerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!replacingOfficer) return;
    setReplaceError(null);

    const name = replacementName.trim();
    const email = replacementEmail.trim().toLowerCase();
    const title = replacementTitle.trim();

    if (!name) {
      setReplaceError('Please enter incoming successor name.');
      return;
    }

    if (!isValidCunyEmail(email)) {
      setReplaceError('Successor email must be an authentic CUNY email (@login.cuny.edu, @spsmail.cuny.edu, or @cuny.edu).');
      return;
    }

    const result = ecosystemStore.replaceExecutiveOfficer(replacingOfficer.id, {
      name,
      email,
      title: title || replacingOfficer.title,
    });

    if (result.success) {
      showToast(`Handover successful: ${replacingOfficer.name} archived (Graduated). Executive clearance transferred to ${name} (${email}).`);
      setReplacingOfficer(null);
      setReplacementName('');
      setReplacementEmail('');
      setReplacementTitle('');
    } else {
      setReplaceError('Failed to complete handover. Please try again.');
    }
  };

  // Filtered members for roster tab
  const displayedMembers = allMembers.filter((m) => {
    const matchClub = selectedClubRoster === 'all' || m.clubId === selectedClubRoster;
    const matchSearch =
      !searchMemberQuery ||
      m.name.toLowerCase().includes(searchMemberQuery.toLowerCase()) ||
      m.email.toLowerCase().includes(searchMemberQuery.toLowerCase()) ||
      m.clubName.toLowerCase().includes(searchMemberQuery.toLowerCase());
    return matchClub && matchSearch;
  });

  const pendingBudgetCount = budgetRequests.filter((b) => b.status === 'Submitted' || b.status === 'Under Review').length;
  const pendingSpaceCount = spaceRequests.filter((s) => s.status === 'Submitted' || s.status === 'Changes Requested').length;
  const pendingJoinCount = joinRequests.filter((j) => j.status === 'Pending').length;
  const totalPending = pendingBudgetCount + pendingSpaceCount + pendingJoinCount;
  const todayCampusDate = campusDate();
  const totalUpcomingEvents = ecosystemStore
    .getAllEvents()
    .filter((ev) => isEventUpcoming(ev, todayCampusDate, Date.now())).length;
  const selectedManageClubObj = CLUBS_DATA.find((c) => c.clubId === selectedManageClubId) || CLUBS_DATA[0];

  if (!isAuthorizedAdmin || !adminUser) {
    return (
      <div className="on-dark min-h-screen bg-slate-900 flex items-center justify-center p-4">
        <div className="on-dark max-w-md w-full bg-slate-800 border border-red-500/30 rounded-2xl p-6 text-center text-white space-y-4 shadow-xl">
          <div className="w-12 h-12 rounded-full bg-red-500/20 text-red-400 mx-auto flex items-center justify-center border border-red-500/30">
            <Shield className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-bold">Access Restricted</h2>
          <p className="text-xs text-slate-300 leading-relaxed">
            The CUNY SPS Administrative Governance Portal is strictly restricted to Level 3 Platform Administrators.
          </p>
          <button
            type="button"
            onClick={onExitToStudentView}
            className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 font-bold text-xs transition-colors cursor-pointer shadow-md"
          >
            Return to Student Hub
          </button>
        </div>
      </div>
    );
  }

  const removalLabel = removal?.kind === 'member' ? 'Remove member'
    : removal?.kind === 'revoke' && removal.person.roleLayer === 'LEADER' ? 'Mark as graduated'
    : removal?.person.status === 'Graduated' ? 'Remove archived record'
    : removal?.person.roleLayer === 'ADMIN' ? 'Remove administrator' : 'Remove leader';

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col font-sans">
      <dialog ref={removalDialog} aria-labelledby="removal-title" aria-describedby="removal-details"
        onCancel={e => { if (savingRemoval) e.preventDefault(); }}
        onClose={() => { setRemoval(null); setRemovalError(''); }}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-3xl p-6 bg-white text-slate-900 shadow-xl backdrop:bg-slate-950/60">
        {removal && <>
          <div className="flex items-center gap-3">
            <AlertTriangle aria-hidden="true" className="size-10 shrink-0 rounded-full bg-red-50 p-2 text-red-700" />
            <h2 id="removal-title" className="text-xl font-bold">{removalLabel}?</h2>
          </div>
          <div id="removal-details" className="my-5 space-y-4 text-sm leading-6 text-slate-700">
            <div className="rounded-xl bg-slate-50 p-3 [overflow-wrap:anywhere]">
              <strong className="block text-slate-950">{removal.person.name}</strong>
              {removal.person.email}
              <p>{removal.kind === 'member' ? removal.person.clubName : removal.person.associatedClubName || 'Platform administration'}</p>
            </div>
            <p>{removal.kind === 'member'
              ? 'This removes all matching active entries and leadership in this club. Other clubs and separate admin access are unchanged.'
              : removal.person.status === 'Graduated' ? 'This removes the archived roster entry.'
              : removal.person.roleLayer === 'ADMIN' ? 'This removes platform admin access. Club memberships and leadership assignments are preserved.'
              : removal.kind === 'revoke' ? 'This marks the person as alumni and ends their active membership and leadership in this club.'
              : 'This removes leadership in this club and keeps ordinary membership. Other roles are unchanged.'}</p>
            <p className="text-xs">{demoRole || isDemoPersona(adminUser) ? 'Demo changes reset when you refresh.' : 'This saves the change in Supabase. The sign-in account will remain intact.'}</p>
            {removalError && <p role="alert" className="text-red-700">{removalError}</p>}
          </div>
          <div className="flex flex-wrap justify-end gap-3">
            <button type="button" disabled={savingRemoval} onClick={() => removalDialog.current?.close()}
              className="min-h-11 rounded-xl border border-slate-300 px-4 font-semibold hover:bg-slate-100">Cancel</button>
            <button type="button" disabled={savingRemoval || !!removalError} onClick={confirmRemoval}
              className="min-h-11 rounded-xl bg-red-700 px-4 font-semibold text-white hover:bg-red-800 disabled:opacity-50">{savingRemoval ? 'Saving…' : removalLabel}</button>
          </div>
        </>}
      </dialog>
      {/* Top Admin Bar */}
      <header className="on-dark bg-[#0033A1] border-b border-[#011D49] text-white sticky top-0 z-40 shadow-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 sm:py-4 flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-amber-500/20 border border-amber-400/30 flex items-center justify-center text-amber-300 font-bold shrink-0">
              <Shield className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/30">
                  Student Association Admin
                </span>
                <span className="text-xs text-slate-300 truncate">{adminUser.name}</span>
              </div>
              <h1 className="text-base sm:text-xl font-bold tracking-tight truncate">
                CUNY SPS Student Association Admin Portal
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {onOpenLeaderPortal && (
              <button type="button" onClick={onOpenLeaderPortal}
                className="min-h-11 rounded-xl bg-amber-300 hover:bg-amber-200 border border-amber-400 px-4 py-2 text-xs font-bold text-slate-950">
                Switch to Leader Portal
              </button>
            )}
            <button
              onClick={onExitToStudentView}
              className="on-dark px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 flex items-center gap-1.5 transition-colors shadow-xs"
            >
              <ArrowLeft className="w-4 h-4 text-blue-400" />
              <span>Switch to Student Discovery View</span>
            </button>
            <button
              type="button"
              onClick={() => {
                ecosystemStore.logout();
                window.location.hash = '';
                onExitToStudentView?.();
              }}
              className="on-dark px-3.5 py-2 rounded-xl bg-red-600/90 hover:bg-red-500 text-white text-xs font-semibold border border-red-400/40 flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
              title="Sign out of Admin Portal"
            >
              <LogOut className="w-4 h-4" />
              <span>{demoRole ? 'Exit demo' : 'Sign Out'}</span>
            </button>
          </div>
        </div>

        {/* Status Toast */}
        <div className="sr-only" role="status" aria-atomic="true">{statusToast}</div>
        {statusToast && (
          <div className="bg-emerald-600 text-white text-xs font-semibold py-2 px-6 flex items-center justify-center gap-2 shadow-inner">
            <CheckCircle2 className="w-4 h-4" />
            <span>{statusToast}</span>
          </div>
        )}

        {/* Admin Navigation Tabs with Scroll Cues */}
        <div className="max-w-7xl mx-auto px-2 sm:px-6 relative flex items-center pt-1">
          <button
            type="button"
            onClick={() => adminTabRowRef.current?.scrollBy({ left: -180, behavior: 'smooth' })}
            className="hidden sm:flex items-center justify-center w-7 h-9 text-slate-400 hover:text-white shrink-0 cursor-pointer"
            aria-label="Scroll admin tabs left"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div
            ref={adminTabRowRef}
            className="flex flex-1 gap-2 overflow-x-auto no-scrollbar flex-nowrap text-xs font-semibold pt-1 scroll-smooth pr-6 sm:pr-2"
          >
          <button
            onClick={() => setActiveTab('requests')}
            className={`shrink-0 whitespace-nowrap py-3 px-4 border-b-2 flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === 'requests'
                ? 'border-amber-500 text-amber-400 bg-white/5 rounded-t-lg'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <Clock className="w-4 h-4 text-amber-400 shrink-0" />
            <span>Requests &amp; Approvals ({totalPending} Pending)</span>
          </button>

          <button type="button" aria-pressed={activeTab === 'media'} onClick={() => setActiveTab('media')}
            className="shrink-0 whitespace-nowrap py-3 px-4 border-b-2 flex items-center gap-2 border-transparent text-slate-300 hover:text-white aria-pressed:border-amber-500 aria-pressed:text-amber-400">
            <FolderOpen aria-hidden="true" className="size-4 text-amber-300" />
            Media &amp; Minutes
          </button>

          <button
            onClick={() => setActiveTab('executives')}
            className={`shrink-0 whitespace-nowrap py-3 px-4 border-b-2 flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === 'executives'
                ? 'border-amber-500 text-amber-400 bg-white/5 rounded-t-lg font-bold'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <KeyRound className="w-4 h-4 text-amber-300 shrink-0" />
            <span>Executive Officers &amp; Handover ({executiveOfficers.filter((o) => o.status === 'Active').length})</span>
          </button>

          <button
            onClick={() => setActiveTab('rosters')}
            className={`shrink-0 whitespace-nowrap py-3 px-4 border-b-2 flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === 'rosters'
                ? 'border-amber-500 text-amber-400 bg-white/5 rounded-t-lg'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <Users className="w-4 h-4 text-blue-400 shrink-0" />
            <span>Member Rosters &amp; Email Lists</span>
          </button>

          <button
            onClick={() => setActiveTab('clubs')}
            className={`shrink-0 whitespace-nowrap py-3 px-4 border-b-2 flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === 'clubs'
                ? 'border-amber-500 text-amber-400 bg-white/5 rounded-t-lg font-bold'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <Building2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Clubs, Channels &amp; Events</span>
          </button>

          <button
            onClick={() => setActiveTab('reports')}
            className={`shrink-0 whitespace-nowrap py-3 px-4 border-b-2 flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === 'reports'
                ? 'border-amber-500 text-amber-400 bg-white/5 rounded-t-lg font-bold'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <BarChart3 className="w-4 h-4 text-sky-400 shrink-0" />
            <span>Reports &amp; Analytics</span>
          </button>

          <button
            onClick={() => setActiveTab('announcements')}
            className={`shrink-0 whitespace-nowrap py-3 px-4 border-b-2 flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === 'announcements'
                ? 'border-amber-500 text-amber-400 bg-white/5 rounded-t-lg font-bold'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <Megaphone className="w-4 h-4 text-amber-400 shrink-0" />
            <span>Announcements ({announcements.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('tickets')}
            className={`shrink-0 whitespace-nowrap py-3 px-4 border-b-2 flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === 'tickets'
                ? 'border-amber-500 text-amber-400 bg-white/5 rounded-t-lg font-bold'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <Ticket className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
            <span>Support Tickets</span>
          </button>
          </div>
          <button
            type="button"
            onClick={() => adminTabRowRef.current?.scrollBy({ left: 180, behavior: 'smooth' })}
            className="hidden sm:flex items-center justify-center w-7 h-9 text-slate-400 hover:text-white shrink-0 cursor-pointer"
            aria-label="Scroll admin tabs right"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main id="main-content" tabIndex={-1} className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-6 flex-1 w-full space-y-6 outline-none">
        {/* TAB 1: Centralized Requests & Approvals */}
        {activeTab === 'requests' && (
          <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
                <div>
                  <h3 className="text-base font-bold text-slate-900">In-App Requests &amp; Decision Queue</h3>
                  <p className="text-xs text-slate-500">
                    Review incoming budget allocation requests and student membership applications.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => setRequestFilter('all')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      requestFilter === 'all' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    All ({budgetRequests.length + spaceRequests.length + joinRequests.length})
                  </button>
                  <button
                    onClick={() => setRequestFilter('budget')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      requestFilter === 'budget' ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    Budget ({budgetRequests.length})
                  </button>
                  <button
                    onClick={() => setRequestFilter('space')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      requestFilter === 'space' ? 'bg-purple-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    Event &amp; Space ({spaceRequests.length})
                  </button>
                  <button
                    onClick={() => setRequestFilter('joins')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      requestFilter === 'joins' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    Join Apps ({joinRequests.length})
                  </button>
                </div>
              </div>

              {requestActionError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{requestActionError}</span>
                </div>
              )}

              {/* Budget Requests Table/Cards */}
              {(requestFilter === 'all' || requestFilter === 'budget') && (
                <div className="space-y-4 pt-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <DollarSign className="w-4 h-4 text-emerald-600" />
                    <span>Club Leader &rarr; Admin Budget Allocation Requests</span>
                  </div>

                  <div className="grid grid-cols-1 gap-3">
                    {budgetRequests.map((bgt) => (
                      <div
                        key={bgt.id}
                        className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white hover:border-emerald-300 transition-all space-y-3"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-800">
                                {bgt.clubName}
                              </span>
                              <h4 className="text-sm font-bold text-slate-900">{bgt.title}</h4>
                            </div>
                            <div className="text-xs text-slate-500 mt-1">
                              Category: <strong>{bgt.category}</strong> • Submitted by {bgt.submittedBy} ({bgt.submitterEmail}) on {new Date(bgt.submittedAt).toLocaleDateString()}
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-lg px-2 py-1 text-xs">
                              <span className="text-slate-400 font-bold">$</span>
                              <input
                                type="number"
                                min={10}
                                value={approvedAmountInput[bgt.id] ?? String(bgt.amount)}
                                onChange={(e) =>
                                  setApprovedAmountInput({ ...approvedAmountInput, [bgt.id]: e.target.value })
                                }
                                aria-label={`Approved amount for ${bgt.title}`}
                                className="w-20 font-black text-slate-900 focus:outline-none"
                              />
                            </div>
                            <span
                              className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${
                                bgt.status === 'Approved'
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

                        <div className="p-3 bg-white rounded-lg text-xs text-slate-700 border border-slate-200/80">
                          <strong>Justification:</strong> {bgt.justification}
                        </div>

                        {bgt.adminDecisionNotes && (
                          <div className="text-xs text-amber-900 bg-amber-50 p-2.5 rounded-lg border border-amber-200">
                            <strong>Recorded Decision ({bgt.reviewedBy}):</strong>{' '}
                            {bgt.reviewedBy
                              ? bgt.adminDecisionNotes.replace('Student Association Admin', bgt.reviewedBy)
                              : bgt.adminDecisionNotes}
                          </div>
                        )}

                        {/* Admin Action Buttons */}
                        <div className="pt-2 border-t border-slate-200/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <input aria-label="Review notes (required if declining)"
                            type="text"
                            placeholder="Review notes (required if declining)..."
                            value={decisionNotesInput[bgt.id] || ''}
                            onChange={(e) =>
                              setDecisionNotesInput({ ...decisionNotesInput, [bgt.id]: e.target.value })
                            }
                            className="flex-1 p-2 rounded-lg border border-slate-300 text-xs bg-white focus:ring-2 focus:ring-amber-500 focus:outline-none"
                          />

                          <div className="flex items-center gap-2 self-end">
                            <button
                              onClick={() => handleBudgetDecision(bgt.id, 'Under Review')}
                              className="px-3 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-800 text-xs font-semibold transition-colors"
                            >
                              Under Review
                            </button>
                            <button
                              onClick={() => handleBudgetDecision(bgt.id, 'Rejected')}
                              className="px-3 py-1.5 rounded-lg bg-red-100 hover:bg-red-200 text-red-800 text-xs font-semibold transition-colors"
                            >
                              Decline
                            </button>
                            <button
                              onClick={() => handleBudgetDecision(bgt.id, 'Approved')}
                              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition-colors flex items-center gap-1"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Approve Allocation</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Event & Space Booking Requests Queue (A-05) */}
              {(requestFilter === 'all' || requestFilter === 'space') && (
                <div className="space-y-4 pt-6 border-t border-slate-200">
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <Building2 className="w-4 h-4 text-purple-600" />
                    <span>Event &amp; Campus Space Booking Requests</span>
                  </div>

                  {spaceRequests.length === 0 ? (
                    <div className="p-6 text-center bg-slate-50 border border-dashed border-slate-200 rounded-xl text-xs text-slate-500">
                      No pending space/venue requests from clubs.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-3">
                      {spaceRequests.map((sr) => (
                        <div key={sr.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-3 text-xs">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-100 text-purple-800">
                                  {sr.clubName}
                                </span>
                                <h4 className="text-sm font-bold text-slate-900">{sr.eventTitle}</h4>
                              </div>
                              <div className="text-slate-600 mt-1">
                                {sr.date} · {sr.startTime}–{sr.endTime} · Room/Venue: <strong>{sr.room}</strong> · Est. {sr.expectedAttendance} attendees · Cost: ${sr.estimatedCost}
                              </div>
                            </div>
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold self-start sm:self-center ${
                                sr.status === 'Approved'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : sr.status === 'Declined'
                                  ? 'bg-red-100 text-red-800'
                                  : sr.status === 'Changes Requested'
                                  ? 'bg-purple-100 text-purple-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {sr.status}
                            </span>
                          </div>
                          <div className="p-2.5 rounded-lg bg-white border border-slate-200 text-slate-700">
                            <strong>Setup Needs:</strong> {sr.setupNeeds} (Submitted by {sr.submittedBy})
                          </div>
                          {sr.adminFeedback && (
                            <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-950">
                              <strong>Admin Note ({sr.reviewedBy}):</strong> {sr.adminFeedback}
                            </div>
                          )}
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                            <input aria-label="Reviewer note"
                              type="text"
                              placeholder="Reviewer note (required to request changes or decline)..."
                              value={decisionNotesInput[sr.id] || ''}
                              onChange={(e) =>
                                setDecisionNotesInput({ ...decisionNotesInput, [sr.id]: e.target.value })
                              }
                              className="flex-1 p-2 rounded-lg border border-slate-300 text-xs bg-white"
                            />
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleSpaceDecision(sr, 'Changes Requested')}
                                className="px-2.5 py-1.5 rounded-lg bg-purple-100 hover:bg-purple-200 text-purple-800 font-semibold cursor-pointer"
                              >
                                Request Changes
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSpaceDecision(sr, 'Declined')}
                                className="px-2.5 py-1.5 rounded-lg bg-red-100 hover:bg-red-200 text-red-800 font-semibold cursor-pointer"
                              >
                                Decline
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSpaceDecision(sr, 'Approved', true)}
                                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer flex items-center gap-1"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Approve &amp; Publish Event</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Join Applications Section */}
              {(requestFilter === 'all' || requestFilter === 'joins') && (
                <div className="space-y-4 pt-6 border-t border-slate-200">
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <Users className="w-4 h-4 text-blue-600" />
                    <span>Campus-Wide Student Join Requests</span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {joinRequests.map((req) => (
                      <div
                        key={req.id}
                        className="p-4 rounded-xl border border-slate-200 bg-white shadow-xs space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                              {req.clubName}
                            </span>
                            <h5 className="text-sm font-bold text-slate-900 mt-1">{req.studentName}</h5>
                            <div className="text-xs text-slate-500 font-mono">{req.studentEmail}</div>
                          </div>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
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

                        <p className="text-xs text-slate-600 italic bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                          "{req.interestReason}"
                        </p>

                        {req.status === 'Pending' && (
                          <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
                            <button
                              onClick={() => handleJoinDecision(req.id, 'Rejected', req.studentName)}
                              className="px-2.5 py-1 rounded-lg border border-red-300 text-red-700 text-xs font-semibold hover:bg-red-50"
                            >
                              Decline
                            </button>
                            <button
                              onClick={() => handleJoinDecision(req.id, 'Approved', req.studentName)}
                              className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 flex items-center gap-1 shadow-xs"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Approve Member</span>
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB: Executive Leadership & Officer Access Control (Graduation Handover) */}
        {activeTab === 'executives' && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200">
              <div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300 mb-2">
                  <Shield className="w-3.5 h-3.5 text-amber-700" />
                  <span>Executive Access Control &amp; Handover</span>
                </div>
                <h3 className="text-lg font-bold text-slate-900">Official Club Executive Roster</h3>
                <p className="text-xs text-slate-500 max-w-2xl leading-relaxed mt-0.5">
                  Only email addresses listed on this active executive roster receive Level 2 (Leader) or Level 3 (Admin) clearance upon email verification. When student leaders graduate, replace or remove their emails below to seamlessly transfer club authority.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setShowImportExecPanel(!showImportExecPanel);
                    setExecImportSummaryNotice(null);
                  }}
                  className="px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>{showImportExecPanel ? 'Close CSV Import' : 'Import CSV'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadExecCsv}
                  className="px-3.5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Export CSV</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setNewOfficerName('');
                    setNewOfficerEmail('');
                    setNewOfficerTitle('Club President');
                    setNewOfficerClubId('club-ai');
                    setNewOfficerLayer('LEADER');
                    setAddOfficerError(null);
                    setShowAddOfficerModal(true);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center gap-2 transition-colors shadow-sm cursor-pointer shrink-0"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>+ Add Executive Member</span>
                </button>
              </div>
            </div>

            {showImportExecPanel && (
              <div className="bg-slate-50/90 rounded-2xl border border-emerald-200 p-4 sm:p-5 space-y-4 animate-in fade-in duration-150">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200">
                  <div>
                    <h4 className="text-sm font-extrabold text-slate-900">
                      Bulk Import Executive Officers via CSV
                    </h4>
                    <p className="text-xs text-slate-500">
                      Only official CUNY emails (@login.cuny.edu, @stu-mail.sps.cuny.edu, @spsmail.cuny.edu, @cuny.edu) are accepted.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <label htmlFor="exec-import-default-club" className="font-bold text-slate-700 shrink-0">
                      Default Charter (if blank):
                    </label>
                    <select
                      id="exec-import-default-club"
                      value={
                        selectedExecClub !== 'all' && selectedExecClub !== 'admin'
                          ? selectedExecClub
                          : execImportTargetClubId
                      }
                      onChange={(e) => {
                        setExecImportTargetClubId(e.target.value);
                        if (selectedExecClub !== 'all' && selectedExecClub !== 'admin') {
                          setSelectedExecClub(e.target.value);
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-bold text-xs max-w-xs min-w-0"
                    >
                      {CLUBS_DATA.map((c) => (
                        <option key={c.clubId} value={c.clubId}>
                          {c.name} ({c.shortCode})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <form onSubmit={handleImportExecCsvSubmit} className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-800">Upload CSV or Paste Executive Roster Rows</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleDownloadExecCsvTemplate}
                        className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-semibold text-[11px] cursor-pointer"
                      >
                        CSV Template
                      </button>
                      <label className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 font-semibold text-[11px] cursor-pointer">
                        <span>Choose .CSV File</span>
                        <input
                          type="file"
                          accept=".csv,.txt"
                          onChange={handleExecCsvFileUpload}
                          className="sr-only"
                        />
                      </label>
                    </div>
                  </div>

                  <textarea aria-label="Paste executive roster CSV"
                    rows={3}
                    value={execCsvPasteInput}
                    onChange={(e) => setExecCsvPasteInput(e.target.value)}
                    placeholder={
                      'Paste CSV rows or emails, e.g.\nExecutive Officer, Official CUNY Email, Charter / Organization, Access Role, Status\nSarah Chen, sarah.chen@login.cuny.edu, Artificial Intelligence Club, Level 2 Leader, Active'
                    }
                    className="w-full p-2.5 rounded-lg border border-slate-300 bg-white text-xs font-mono"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-500">
                      Template columns: Executive Officer, Official CUNY Email, Charter / Organization, Access Role, Status (Actions added automatically).
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      {execCsvPasteInput.trim() && (
                        <button
                          type="button"
                          onClick={() => {
                            setExecCsvPasteInput('');
                            setExecImportSummaryNotice(null);
                          }}
                          className="px-3 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-semibold text-xs cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                      <button
                        type="submit"
                        className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer flex items-center gap-1.5"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Import Executive CSV</span>
                      </button>
                    </div>
                  </div>

                  {execImportSummaryNotice && (
                    <div
                      className={`p-2.5 rounded-lg text-[11px] font-semibold flex items-center gap-2 ${
                        execImportSummaryNotice.type === 'success'
                          ? 'bg-emerald-100/80 border border-emerald-300 text-emerald-900'
                          : 'bg-red-50 border border-red-200 text-red-700'
                      }`}
                    >
                      {execImportSummaryNotice.type === 'success' ? (
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>{execImportSummaryNotice.text}</span>
                    </div>
                  )}
                </form>
              </div>
            )}

            {/* Filter and Search Bar */}
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="flex-1 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input aria-label="Search executive by name, title, or club"
                  type="text"
                  value={searchExecQuery}
                  onChange={(e) => setSearchExecQuery(e.target.value)}
                  placeholder="Search executive by name, title, or email..."
                  className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div className="flex items-center gap-2">
                <Filter className="w-4 h-4 text-slate-400 shrink-0" />
                <select
                  value={selectedExecClub}
                  onChange={(e) => setSelectedExecClub(e.target.value)}
                  className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500 min-w-0 max-w-full"
                  aria-label="Filter executives by club"
                >
                  <option value="all">All Charters &amp; Teams</option>
                  <option value="admin">Platform Administrators</option>
                  {CLUBS_DATA.map((club) => (
                    <option key={club.clubId} value={club.clubId}>
                      {club.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Executives Table / Card List */}
            <div className="overflow-x-auto border border-slate-200 rounded-2xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="px-4 py-3">Executive Officer</th>
                    <th className="px-4 py-3">Official CUNY Email</th>
                    <th className="px-4 py-3">Charter / Organization</th>
                    <th className="px-4 py-3">Access Role</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {executiveOfficers
                    .filter((exec) => {
                      if (selectedExecClub === 'admin' && exec.roleLayer !== 'ADMIN') return false;
                      if (selectedExecClub !== 'all' && selectedExecClub !== 'admin' && exec.associatedClubId !== selectedExecClub) return false;
                      if (searchExecQuery) {
                        const q = searchExecQuery.toLowerCase();
                        return (
                          exec.name.toLowerCase().includes(q) ||
                          exec.email.toLowerCase().includes(q) ||
                          exec.title.toLowerCase().includes(q) ||
                          (exec.associatedClubName && exec.associatedClubName.toLowerCase().includes(q))
                        );
                      }
                      return true;
                    })
                    .map((officer) => {
                      const clubSpecificRole = officer.associatedClubId
                        ? allMembers.find(
                            (m) =>
                              m.clubId === officer.associatedClubId &&
                              m.email.trim().toLowerCase() === officer.email.trim().toLowerCase()
                          )?.role
                        : undefined;
                      const displayTitle = clubSpecificRole || officer.title;
                      return (
                      <tr key={officer.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <div className="on-dark w-8 h-8 rounded-full bg-slate-900 text-amber-300 font-bold flex items-center justify-center text-xs shrink-0 shadow-2xs">
                              {officer.name.slice(0, 2).toUpperCase()}
                            </div>
                            <div>
                              <div className="font-bold text-slate-900">{officer.name}</div>
                              <div className="text-[11px] text-slate-500">{displayTitle}</div>
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-3 font-mono text-slate-700">
                          {officer.email}
                        </td>

                        <td className="px-4 py-3">
                          {officer.associatedClubName || (officer.roleLayer === 'ADMIN' ? 'Student Association / Platform' : 'Independent')}
                        </td>

                        <td className="px-4 py-3">
                          {officer.roleLayer === 'ADMIN' ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                              Level 3 Admin
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-900 border border-blue-200">
                              Level 2 Leader
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3">
                          {officer.status === 'Active' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                              Active
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-300">
                              Graduated (Revoked)
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3 text-right">
                          {officer.status === 'Active' ? (
                            <div className="flex flex-wrap items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setReplacingOfficer(officer);
                                  setReplacementName('');
                                  setReplacementEmail('');
                                  setReplacementTitle(officer.title);
                                  setReplaceError(null);
                                }}
                                className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold border border-indigo-200 text-[11px] transition-colors cursor-pointer flex items-center gap-1"
                                title="Transfer office to incoming student upon graduation"
                              >
                                <GraduationCap className="w-3.5 h-3.5" />
                                <span>Replace</span>
                              </button>

                              {officer.email.trim().toLowerCase() === adminUser.email.trim().toLowerCase() ? (
                                <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 border border-slate-200 text-[11px] font-semibold">
                                  Current Account
                                </span>
                              ) : (
                              <>
                              <button
                                type="button"
                                onClick={() => setRemoval({ kind: 'revoke', person: officer })}
                                className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-semibold transition-colors cursor-pointer flex items-center gap-1"
                                title="Mark as graduated on this roster"
                              >
                                <UserMinus className="w-3.5 h-3.5" />
                                <span>Revoke</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => setRemoval({ kind: 'remove', person: officer })}
                                className="px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-[11px] font-bold transition-colors cursor-pointer flex items-center gap-1"
                                title="Remove executive from roster"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Remove</span>
                              </button>
                              </>
                              )}
                            </div>
                          ) : (
                            <div className="flex items-center justify-end gap-2">
                              <span className="text-[10px] text-slate-400 font-medium">Archived</span>
                              <button
                                type="button"
                                onClick={() => setRemoval({ kind: 'remove', person: officer })}
                                className="px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-[11px] font-bold transition-colors cursor-pointer flex items-center gap-1"
                                title="Remove archived record from roster"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Remove</span>
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: Member Rosters & CSV Import (Matching Clubs, Channels & Events Layout) */}
        {activeTab === 'rosters' && (
          <div className="space-y-6 animate-in fade-in duration-200">
            {/* Top Control Bar: Select any club dropdown + Import CSV / Add Member */}
            <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-blue-600 block mb-1">
                  Verified Student Access Control (Roster Gate)
                </span>
                <h3 className="text-lg font-extrabold text-slate-900">Club Member Rosters &amp; CSV Import</h3>
                <p className="text-xs text-slate-500">
                  Select any club to inspect its roster, upload/paste Student Life approved CUNY emails, or remove members. Only listed members can receive 6-digit login codes.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="flex items-center gap-2 min-w-0 max-w-full">
                  <label htmlFor="roster-club-select" className="text-xs font-bold text-slate-700 shrink-0">
                    Select Club:
                  </label>
                  <select
                    id="roster-club-select"
                    value={selectedClubRoster}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedClubRoster(val);
                      if (val !== 'all') setImportTargetClubId(val);
                    }}
                    className="px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 max-w-xs truncate cursor-pointer shadow-xs min-w-0 max-w-full"
                  >
                    <option value="all">All {CLUBS_DATA.length} Clubs ({allMembers.length} Members Total)</option>
                    {CLUBS_DATA.map((c) => {
                      const count = allMembers.filter((m) => m.clubId === c.clubId).length;
                      return (
                        <option key={c.clubId} value={c.clubId}>
                          {c.name} ({c.shortCode}) · {count}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setShowImportMemberPanel(!showImportMemberPanel);
                    setImportSummaryNotice(null);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{showImportMemberPanel ? 'Close Import / Add' : 'Import CSV / Add Member'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleCopyEmails}
                  className="on-dark px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5 text-blue-400" />
                  <span>Copy Emails</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadCsv}
                  className="px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
              </div>
            </div>

            {/* Import CSV / Paste Student Emails / Add Single Member Panel */}
            {showImportMemberPanel && (
              <div className="bg-white rounded-2xl border border-emerald-200 shadow-sm p-5 sm:p-6 space-y-5 animate-in fade-in duration-150">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div>
                    <h4 className="text-sm font-extrabold text-slate-900">
                      Add Verified CUNY SPS Student Members to Roster
                    </h4>
                    <p className="text-xs text-slate-500">
                      Only official CUNY emails (@login.cuny.edu, @stu-mail.sps.cuny.edu, @spsmail.cuny.edu, @cuny.edu) are accepted.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <label htmlFor="import-target-club" className="font-bold text-slate-700 shrink-0">
                      Target Club:
                    </label>
                    <select
                      id="import-target-club"
                      value={selectedClubRoster !== 'all' ? selectedClubRoster : importTargetClubId}
                      onChange={(e) => {
                        setImportTargetClubId(e.target.value);
                        if (selectedClubRoster !== 'all') setSelectedClubRoster(e.target.value);
                      }}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 font-bold text-xs max-w-xs min-w-0"
                    >
                      {CLUBS_DATA.map((c) => (
                        <option key={c.clubId} value={c.clubId}>
                          {c.name} ({c.shortCode})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {importSummaryNotice && (
                  <div
                    className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                      importSummaryNotice.type === 'success'
                        ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                        : 'bg-red-50 border border-red-200 text-red-700'
                    }`}
                  >
                    {importSummaryNotice.type === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                    )}
                    <span>{importSummaryNotice.text}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Left: Single Quick Add Member */}
                  <form onSubmit={handleAddSingleMember} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
                    <h5 className="font-bold text-slate-900 flex items-center gap-1.5">
                      <UserPlus className="w-4 h-4 text-blue-600" />
                      <span>Add Single Student Member</span>
                    </h5>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input aria-label="Full Name"
                        type="text"
                        required
                        placeholder="Full Name *"
                        value={newMemberName}
                        onChange={(e) => setNewMemberName(e.target.value)}
                        className="p-2 rounded-lg border border-slate-300 bg-white text-xs"
                      />
                      <input aria-label="CUNY Email"
                        type="email"
                        required
                        placeholder="CUNY Email * (@login.cuny.edu)"
                        value={newMemberEmail}
                        onChange={(e) => setNewMemberEmail(e.target.value)}
                        className="p-2 rounded-lg border border-slate-300 bg-white text-xs font-mono"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input aria-label="Degree Program / Major (Optional)"
                        type="text"
                        placeholder="Degree Program / Major (Optional)"
                        value={newMemberMajor}
                        onChange={(e) => setNewMemberMajor(e.target.value)}
                        className="p-2 rounded-lg border border-slate-300 bg-white text-xs"
                      />
                      <select aria-label="Member role"
                        value={newMemberRole}
                        onChange={(e) => setNewMemberRole(e.target.value as ClubMemberRecord['role'])}
                        className="p-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold min-w-0 max-w-full"
                      >
                        <option value="Active Member">Active Member</option>
                        <option value="Social Media Lead">Social Media Lead</option>
                        <option value="Secretary">Secretary</option>
                        <option value="Treasurer">Treasurer</option>
                        <option value="Vice President">Vice President</option>
                        <option value="President / Co-Chair">President / Co-Chair</option>
                      </select>
                    </div>
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs cursor-pointer flex items-center gap-1.5"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Add Member to Roster</span>
                    </button>
                  </form>

                  {/* Right: Upload CSV / Paste Student Emails */}
                  <form onSubmit={handleImportCsvSubmit} className="p-4 rounded-xl bg-emerald-50/50 border border-emerald-200 space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h5 className="font-bold text-slate-900 flex items-center gap-1.5">
                        <Upload className="w-4 h-4 text-emerald-700" />
                        <span>Upload CSV or Paste Approved Emails</span>
                      </h5>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={handleDownloadCsvTemplate}
                          className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-semibold text-[11px] cursor-pointer"
                        >
                          CSV Template
                        </button>
                        <label className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 font-semibold text-[11px] cursor-pointer">
                          <span>Choose .CSV File</span>
                          <input
                            type="file"
                            accept=".csv,.txt"
                            onChange={handleCsvFileUpload}
                            className="sr-only"
                          />
                        </label>
                      </div>
                    </div>
                    <textarea aria-label="Paste CSV rows or emails"
                      rows={3}
                      value={csvPasteInput}
                      onChange={(e) => setCsvPasteInput(e.target.value)}
                      placeholder={'Paste CSV rows or emails, e.g.\nStudent Name, CUNY Email, Club Organization, Role Designation, Status\nJordan Alvarez, jordan.alvarez12@login.cuny.edu, Artificial Intelligence Club, Member, Active'}
                      className="w-full p-2.5 rounded-lg border border-slate-300 bg-white text-xs font-mono"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-500">Template columns: Student Name, CUNY Email, Club Organization, Role Designation, Status (Actions added automatically).</span>
                      <div className="flex items-center gap-2 shrink-0">
                        {csvPasteInput.trim() && (
                          <button
                            type="button"
                            onClick={() => {
                              setCsvPasteInput('');
                              setImportSummaryNotice(null);
                            }}
                            className="px-3 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-semibold text-xs cursor-pointer"
                          >
                            Clear
                          </button>
                        )}
                        <button
                          type="submit"
                          className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer flex items-center gap-1.5"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>Import CSV Roster</span>
                        </button>
                      </div>
                    </div>
                    {importSummaryNotice && (
                      <div
                        className={`p-2.5 rounded-lg text-[11px] font-semibold flex items-center gap-2 ${
                          importSummaryNotice.type === 'success'
                            ? 'bg-emerald-100/80 border border-emerald-300 text-emerald-900'
                            : 'bg-red-50 border border-red-200 text-red-700'
                        }`}
                      >
                        {importSummaryNotice.type === 'success' ? (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>{importSummaryNotice.text}</span>
                      </div>
                    )}
                  </form>
                </div>
              </div>
            )}

            {/* Roster Table Card */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div>
                  <h4 className="font-bold text-slate-900 text-sm">
                    {selectedClubRoster === 'all'
                      ? `All Recognized Clubs (${displayedMembers.length} matching members)`
                      : `${CLUBS_DATA.find((c) => c.clubId === selectedClubRoster)?.name || 'Club'} Roster (${displayedMembers.length} members)`}
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Students listed here as Active can verify via 6-digit OTP to open their Member Hub.
                  </p>
                </div>

                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-2" />
                  <input aria-label="Search by name, email, or club"
                    type="text"
                    placeholder="Search by name, email, or club..."
                    value={searchMemberQuery}
                    onChange={(e) => setSearchMemberQuery(e.target.value)}
                    className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 text-xs w-full sm:w-64 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <p id="roster-scroll-help" className="sr-only">
                Use the left and right arrow keys to scroll through the roster columns.
              </p>
              <div
                role="region"
                aria-label="Club member roster"
                aria-describedby="roster-scroll-help"
                tabIndex={0}
                className="overflow-x-auto border border-slate-200 rounded-xl focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue-800"
              >
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="p-3">Student Name</th>
                      <th className="p-3">CUNY Email</th>
                      <th className="p-3">Club Organization</th>
                      <th className="p-3">Role Designation</th>
                      <th className="p-3">Status</th>
                      <th className="p-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                    {displayedMembers.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-8 text-center text-slate-400 text-xs">
                          No members matching current criteria. Use &quot;Import CSV / Add Member&quot; above to add students.
                        </td>
                      </tr>
                    ) : (
                      displayedMembers.map((m) => (
                        <tr key={m.memberId} className="hover:bg-slate-50 transition-colors">
                          <td className="p-3 font-bold text-slate-900">{m.name}</td>
                          <td className="p-3 text-blue-600 font-mono">
                            <a href={`mailto:${m.email}`} className="hover:underline">
                              {m.email}
                            </a>
                          </td>
                          <td className="p-3 text-indigo-700">{m.clubName}</td>
                          <td className="p-3">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                m.role.includes('President') || m.role.includes('Chair')
                                  ? 'bg-amber-100 text-amber-800 border border-amber-300'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {m.role}
                            </span>
                          </td>
                          <td className="p-3">
                            <span
                              className={`font-semibold flex items-center gap-1 ${
                                m.status === 'Active' ? 'text-emerald-700' : 'text-slate-500'
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  m.status === 'Active' ? 'bg-emerald-500' : 'bg-slate-400'
                                }`}
                              ></span>
                              {m.status}
                            </span>
                          </td>
                          <td className="p-3 text-right">
                            <button
                              type="button"
                              onClick={() => setRemoval({ kind: 'member', person: m })}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-[11px] font-semibold transition-colors cursor-pointer"
                              title={`Remove ${m.name} from ${m.clubName}`}
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Remove Member</span>
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'media' && (
          <div className="space-y-5">
            <label className="block text-sm font-bold text-slate-900">
              Select club
              <select value={selectedManageClubId} onChange={e => {
                setSelectedManageClubId(e.target.value);
                refreshManageClub(e.target.value);
              }} className="mt-2 block w-full max-w-md rounded-xl border border-slate-300 bg-white p-3">
                {CLUBS_DATA.map(c => <option key={c.clubId} value={c.clubId}>{c.name}</option>)}
              </select>
            </label>
            <section aria-label="Manage club files" className="space-y-2">
              <h3 className="text-sm font-bold text-slate-900">Media &amp; Minutes · {selectedManageClubObj.name}</h3>
              <ClubMediaAndDocsPanel key={selectedManageClubObj.clubId}
                clubId={selectedManageClubObj.clubId} clubName={selectedManageClubObj.name}
                canManage={Boolean(isAuthorizedAdmin)} canViewMemberDocs={true}
                currentUserName={adminUser?.name} />
            </section>
          </div>
        )}

        {/* TAB 4: Manage Clubs, Channels & Events (Platform-wide Admin Access) */}
        {activeTab === 'clubs' && (
          <div className="space-y-6 animate-in fade-in duration-200">
            {/* Top Control Bar: Select any club */}
            <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-amber-600 block mb-1">
                  Platform Administration (Level 3)
                </span>
                <h3 className="text-lg font-extrabold text-slate-900">Manage Club Channels &amp; Calendar</h3>
                <p className="text-xs text-slate-500">
                  Select any recognized CUNY SPS student organization to update its WhatsApp, Instagram, and Website channels or publish campus calendar events.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowAddClubModal(true)}
                  className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>Charter New Club</span>
                </button>

                <div className="flex items-center gap-2 min-w-0 max-w-full">
                  <label htmlFor="AdminPortalView-selectedManageClubId" className="text-xs font-bold text-slate-700 shrink-0">Select Club:</label>
                  <select id="AdminPortalView-selectedManageClubId"
                    value={selectedManageClubId}
                    onChange={(e) => {
                      setSelectedManageClubId(e.target.value);
                      refreshManageClub(e.target.value);
                    }}
                    className="px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500 max-w-xs truncate cursor-pointer shadow-xs min-w-0 max-w-full"
                  >
                    {CLUBS_DATA.map((c) => (
                      <option key={c.clubId} value={c.clubId}>
                        {c.name} ({c.shortCode}){ecosystemStore.isClubSuspended(c.clubId) ? ' — Inactive' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold ${
                      adminClubSuspended
                        ? 'bg-red-100 text-red-800 border border-red-200'
                        : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                    }`}
                  >
                    {adminClubSuspended ? 'Status: Inactive' : 'Status: Active'}
                  </span>
                  <button
                    type="button"
                    onClick={handleToggleSuspendClub}
                    className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                      adminClubSuspended
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        : 'bg-red-50 hover:bg-red-100 text-red-700 border border-red-200'
                    }`}
                  >
                    <Ban className="w-3.5 h-3.5" />
                    <span>{adminClubSuspended ? 'Make Active' : 'Make Inactive'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Two Column Layout: Social Media on Left, Events on Right */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Card 1: Official Social Accounts (WhatsApp, Instagram, Website) */}
              <div className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                      <Share2 className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="font-extrabold text-slate-900 text-sm">Official Social Accounts</h4>
                      <p className="text-[11px] text-slate-500">
                        {selectedManageClubObj.name}
                      </p>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800">
                    Admin Access: All Clubs
                  </span>
                </div>

                <form onSubmit={handleAdminSocialsSubmit} className="space-y-4">
                  {/* WhatsApp */}
                  <div className="space-y-1.5">
                    <label htmlFor="AdminPortalView-adminWhatsappInput" className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                      <MessageCircle className="w-4 h-4 text-[#25D366]" />
                      <span>WhatsApp Group Invite URL</span>
                    </label>
                    <input id="AdminPortalView-adminWhatsappInput"
                      type="text"
                      value={adminWhatsappInput}
                      onChange={(e) => setAdminWhatsappInput(e.target.value)}
                      placeholder="https://chat.whatsapp.com/..."
                      className="w-full p-2.5 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-slate-50 font-mono"
                    />
                    <div className="text-[10px] text-slate-400">Example: https://chat.whatsapp.com/LiEAv8DRlII7pMqN60PGj6</div>
                  </div>

                  {/* Instagram */}
                  <div className="space-y-1.5">
                    <label htmlFor="AdminPortalView-adminInstagramInput" className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                      <Instagram className="w-4 h-4 text-pink-600" />
                      <span>Instagram Profile or Handle</span>
                    </label>
                    <input id="AdminPortalView-adminInstagramInput"
                      type="text"
                      value={adminInstagramInput}
                      onChange={(e) => setAdminInstagramInput(e.target.value)}
                      placeholder="@cuny_sps_ai_club or https://www.instagram.com/..."
                      className="w-full p-2.5 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-pink-500 focus:outline-none bg-slate-50 font-mono"
                    />
                    <div className="text-[10px] text-slate-400">Example: @cuny_sps_ai_club or https://www.instagram.com/cuny_sps_ai_club/</div>
                  </div>

                  {/* Website */}
                  <div className="space-y-1.5">
                    <label htmlFor="AdminPortalView-adminWebsiteInput" className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                      <Globe className="w-4 h-4 text-blue-600" />
                      <span>Official Website or OpenLab Hub</span>
                    </label>
                    <input id="AdminPortalView-adminWebsiteInput"
                      type="url"
                      value={adminWebsiteInput}
                      onChange={(e) => setAdminWebsiteInput(e.target.value)}
                      placeholder="https://openlab.sps.cuny.edu/..."
                      className="w-full p-2.5 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none bg-slate-50 font-mono"
                    />
                    <div className="text-[10px] text-slate-400">Example: https://openlab.sps.cuny.edu/ai-club/</div>
                  </div>

                  <div className="pt-2 flex items-center justify-between">
                    <button
                      type="submit"
                      className="on-dark px-4 py-2 rounded-xl bg-[#0033A1] hover:bg-[#011D49] text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      <span>Save Social Links</span>
                    </button>
                    <span className="text-[10px] text-slate-400">Live updates apply across all student directories</span>
                  </div>
                </form>

                {/* Preview */}
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                  <span className="text-[11px] font-bold text-slate-700 block">Configured Channels on Public Directory:</span>
                  <div className="flex flex-wrap gap-2">
                    {adminWhatsappInput.trim() && (
                      <span className="px-2.5 py-1 rounded-lg bg-[#0F7A3E] text-white text-[11px] font-bold flex items-center gap-1">
                        <MessageCircle className="w-3 h-3" /> WhatsApp
                      </span>
                    )}
                    {adminInstagramInput.trim() && (
                      <span className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-[#833AB4] via-[#FD1D1D] to-[#F77737] text-white text-[11px] font-bold flex items-center gap-1">
                        <Instagram className="w-3 h-3" /> Instagram
                      </span>
                    )}
                    {adminWebsiteInput.trim() && (
                      <span className="on-dark px-2.5 py-1 rounded-lg bg-[#0033A1] text-white text-[11px] font-bold flex items-center gap-1">
                        <Globe className="w-3 h-3" /> Website
                      </span>
                    )}
                    {!adminWhatsappInput.trim() && !adminInstagramInput.trim() && !adminWebsiteInput.trim() && (
                      <span className="text-[11px] text-slate-400 italic">No social media links active yet.</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Card 2: Club Events & Campus Calendar */}
              <div className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
                      <Calendar className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="font-extrabold text-slate-900 text-sm">Club Events &amp; Schedule</h4>
                      <p className="text-[11px] text-slate-500">
                        {adminEvents.length} meeting(s) for {selectedManageClubObj.name}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (showAdminAddEventForm) {
                        setShowAdminAddEventForm(false);
                        resetAdminEventForm();
                      } else {
                        resetAdminEventForm();
                        setShowAdminAddEventForm(true);
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{showAdminAddEventForm ? 'Cancel' : 'Add Event'}</span>
                  </button>
                </div>

                {/* Form to add event */}
                {showAdminAddEventForm && (
                  <form onSubmit={handleAdminAddEventSubmit} className="p-4 rounded-xl border border-amber-300 bg-amber-50/60 space-y-3 text-xs">
                    <span className="font-bold text-slate-900 block flex items-center gap-1.5">
                      <CalendarCheck className="w-4 h-4 text-amber-700" />
                      <span>{adminEditingEventId ? `Edit Event for ${selectedManageClubObj.name}` : `Add Event for ${selectedManageClubObj.name}`}</span>
                    </span>
                    {adminEventError && (
                      <div role="alert" className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
                        {adminEventError}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label htmlFor="AdminPortalView-adminEventTitle" className="block font-semibold text-slate-700 mb-1">Event Title *</label>
                        <input id="AdminPortalView-adminEventTitle"
                          type="text"
                          required
                          value={adminEventTitle}
                          onChange={(e) => setAdminEventTitle(e.target.value)}
                          placeholder="e.g. Student Leadership Symposium"
                          className="w-full p-2 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none bg-white"
                        />
                      </div>
                      <div>
                        <label htmlFor="AdminPortalView-adminEventDate" className="block font-semibold text-slate-700 mb-1">Date *</label>
                        <input id="AdminPortalView-adminEventDate"
                          type="date"
                          required
                          value={adminEventDate}
                          onChange={(e) => setAdminEventDate(e.target.value)}
                          className="w-full p-2 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none bg-white"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div>
                        <label htmlFor="AdminPortalView-adminEventTime" className="block font-semibold text-slate-700 mb-1">Time (EST) *</label>
                        <input id="AdminPortalView-adminEventTime"
                          type="text"
                          required
                          value={adminEventTime}
                          onChange={(e) => setAdminEventTime(e.target.value)}
                          placeholder="7:00 PM"
                          className="w-full p-2 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none bg-white"
                        />
                      </div>
                      <div>
                        <label htmlFor="AdminPortalView-adminEventFormat" className="block font-semibold text-slate-700 mb-1">Format *</label>
                        <select id="AdminPortalView-adminEventFormat"
                          value={adminEventFormat}
                          onChange={(e) => {
                            const nextFmt = e.target.value;
                            setAdminEventFormat(nextFmt);
                            setAdminEventLocation((prev) => resolveLocationOnFormatChange(nextFmt, prev));
                          }}
                          className="w-full p-2 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none bg-white font-medium"
                        >
                          <option value="Virtual">Virtual (Zoom / Teams)</option>
                          <option value="In-Person">In-Person</option>
                          <option value="Hybrid">Hybrid</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="AdminPortalView-adminEventLocation" className="block font-semibold text-slate-700 mb-1">Location</label>
                        <input id="AdminPortalView-adminEventLocation"
                          type="text"
                          value={adminEventLocation}
                          onChange={(e) => setAdminEventLocation(e.target.value)}
                          placeholder="Zoom link or room"
                          className="w-full p-2 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none bg-white"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="AdminPortalView-adminEventUrl" className="block font-semibold text-slate-700 mb-1">Link (Optional)</label>
                      <input id="AdminPortalView-adminEventUrl"
                        type="url"
                        value={adminEventUrl}
                        onChange={(e) => setAdminEventUrl(e.target.value)}
                        placeholder="https://openlab.sps.cuny.edu/..."
                        className="w-full p-2 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none bg-white"
                      />
                    </div>

                    <div>
                      <label htmlFor="AdminPortalView-adminEventDescription" className="block font-semibold text-slate-700 mb-1">Description (Optional)</label>
                      <textarea id="AdminPortalView-adminEventDescription"
                        rows={2}
                        value={adminEventDescription}
                        onChange={(e) => setAdminEventDescription(e.target.value)}
                        placeholder="Meeting agenda, topics, or speaker info..."
                        className="w-full p-2 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none bg-white"
                      />
                    </div>

                    <div className="flex justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setShowAdminAddEventForm(false);
                          resetAdminEventForm();
                        }}
                        className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-200/50 rounded-lg cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="on-dark px-4 py-1.5 bg-[#0033A1] hover:bg-[#011D49] text-[#FFB71B] font-bold text-xs rounded-lg shadow-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <CalendarCheck className="w-3.5 h-3.5" />
                        <span>{adminEditingEventId ? 'Save Changes' : 'Publish Event'}</span>
                      </button>
                    </div>
                  </form>
                )}

                {/* Event list */}
                <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                  {adminEvents.length === 0 ? (
                    <div className="p-6 text-center bg-slate-50 border border-slate-200 rounded-xl text-slate-500 text-xs">
                      No events currently scheduled for {selectedManageClubObj.name}.
                    </div>
                  ) : (
                    adminEvents.map((ev) => (
                      <div
                        key={ev.eventId}
                        className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 flex items-start justify-between gap-3 text-xs"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900">{ev.title}</span>
                            <span className="px-1.5 py-0.2 rounded-full text-[9px] font-bold bg-indigo-100 text-indigo-800">
                              {ev.format}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 flex flex-wrap gap-2">
                            <span>📅 {ev.date}</span>
                            <span>⏰ {ev.time}</span>
                            <span>📍 {formatEventLocationLabel(ev.format, ev.location)}</span>
                          </div>
                          {ev.description && (
                            <p className="text-[11px] text-slate-600 line-clamp-1">{ev.description}</p>
                          )}
                        </div>

                        {ev.eventId.startsWith('event-custom-') && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setAdminEditingEventId(ev.eventId);
                                setAdminEventTitle(ev.title);
                                setAdminEventDate(ev.date);
                                setAdminEventTime(ev.time);
                                setAdminEventFormat(ev.format);
                                setAdminEventLocation(ev.location);
                                setAdminEventUrl(ev.url || '');
                                setAdminEventDescription(ev.description || '');
                                setShowAdminAddEventForm(true);
                              }}
                              className="p-1 rounded text-slate-600 hover:bg-slate-200 cursor-pointer"
                              title="Edit custom event"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleAdminDeleteEvent(ev.eventId, ev.title)}
                              className="p-1 rounded text-red-500 hover:bg-red-50 cursor-pointer"
                              title="Delete custom event"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Governance, Advisor, Budget Cap & Suspend Controls (A-06) */}
            <form onSubmit={handleAdminGovernanceSave} className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div>
                  <h4 className="font-extrabold text-slate-900 text-sm">Club Charter Governance, Advisor &amp; Budget Cap</h4>
                  <p className="text-[11px] text-slate-500">
                    Manage advisor assignment, semester SAF funding cap and club standing.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleToggleSuspendClub}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer self-start ${
                    adminClubSuspended
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      : 'bg-red-50 hover:bg-red-100 text-red-700 border border-red-200'
                  }`}
                >
                  <Ban className="w-3.5 h-3.5" />
                  <span>{adminClubSuspended ? 'Set Club Active' : 'Set Club Inactive'}</span>
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label htmlFor="AdminPortalView-adminAdvisorInput" className="block font-bold text-slate-700 mb-1">Assigned Advisor (Internal Governance)</label>
                  <input id="AdminPortalView-adminAdvisorInput"
                    type="text"
                    value={adminAdvisorInput}
                    onChange={(e) => setAdminAdvisorInput(e.target.value)}
                    placeholder="Optional Student Life Advisor name"
                    className="w-full p-2.5 rounded-xl border border-slate-300 bg-slate-50 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="AdminPortalView-adminBudgetCapInput" className="block font-bold text-slate-700 mb-1">Semester Budget Cap ($500 max USD)</label>
                  <input id="AdminPortalView-adminBudgetCapInput"
                    type="number"
                    min={0}
                    max={500}
                    step={25}
                    value={adminBudgetCapInput}
                    onChange={(e) => setAdminBudgetCapInput(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-300 bg-slate-50 text-xs font-bold"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="submit"
                    className="on-dark w-full py-2.5 px-4 rounded-xl bg-[#0033A1] hover:bg-[#011D49] text-white font-bold text-xs cursor-pointer"
                  >
                    Save Club Governance Settings
                  </button>
                </div>
              </div>
            </form>
          </div>
        )}

        {/* TAB 5: Reports & Analytics (A-03) */}
        {activeTab === 'reports' && (
          <div className="space-y-6 animate-in fade-in duration-200">
            <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">Student Life Reports &amp; Club Analytics</h3>
                <p className="text-xs text-slate-500">
                  Live per-club metrics for membership, scheduled events, RSVPs, and budget allocations.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select aria-label="Filter reports by club"
                  value={reportClubFilter}
                  onChange={(e) => setReportClubFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs font-semibold min-w-0 max-w-full"
                >
                  <option value="all">All Clubs ({CLUBS_DATA.length})</option>
                  {CLUBS_DATA.map((c) => (
                    <option key={c.clubId} value={c.clubId}>
                      {c.name} ({c.shortCode})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    const csv = ecosystemStore.exportGovernanceReportCsv(reportClubFilter);
                    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                    const url = URL.createObjectURL(blob);
                    const link = document.createElement('a');
                    link.href = url;
                    link.download = `cuny-sps-club-analytics-${reportClubFilter}.csv`;
                    document.body.appendChild(link);
                    link.click();
                    document.body.removeChild(link);
                    URL.revokeObjectURL(url);
                    showToast('Exported analytics table to CSV.');
                  }}
                  className="on-dark px-3.5 py-2 rounded-xl bg-[#0033A1] hover:bg-[#011D49] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#FFB71B]" />
                  <span>Export CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Print / Save PDF</span>
                </button>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[11px]">
                    <th className="p-3.5">Student Organization</th>
                    <th className="p-3.5">Category</th>
                    <th className="p-3.5">Club Members</th>
                    <th className="p-3.5">Events</th>
                    <th className="p-3.5">Session RSVPs</th>
                    <th className="p-3.5">Budget Cap</th>
                    <th className="p-3.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(reportClubFilter === 'all' ? CLUBS_DATA : CLUBS_DATA.filter((c) => c.clubId === reportClubFilter)).map((club) => {
                    const memberTotal = ecosystemStore.getMembers(club.clubId).length;
                    const eventTotal = ecosystemStore.getClubEvents(club.clubId).length;
                    const rsvpTotal = ecosystemStore.getClubRsvps(club.clubId).length;
                    const gov = ecosystemStore.getClubGovernance(club.clubId);
                    return (
                      <tr key={club.clubId} className="hover:bg-slate-50/70">
                        <td className="p-3.5 font-bold text-slate-900">
                          {club.name} <span className="text-slate-400 font-mono">({club.shortCode})</span>
                        </td>
                        <td className="p-3.5 text-slate-600">{club.category}</td>
                        <td className="p-3.5 font-semibold text-blue-700">{memberTotal}</td>
                        <td className="p-3.5 font-semibold text-slate-900">{eventTotal}</td>
                        <td className="p-3.5 font-semibold text-indigo-700">{rsvpTotal}</td>
                        <td className="p-3.5 font-bold text-emerald-700">${gov.budgetCap}<span className="block text-xs text-slate-600">Approved {gov.budgetSpent} · Remaining {gov.budgetCap - gov.budgetSpent}</span></td>
                        <td className="p-3.5">
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                gov.suspended ? 'bg-red-100 text-red-800' : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {gov.suspended ? 'Inactive' : 'Active'}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleToggleClubActive(club.clubId, club.name)}
                              className="px-2 py-0.5 rounded-lg border border-slate-300 text-[10px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                            >
                              {gov.suspended ? 'Set Active' : 'Set Inactive'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 6: Platform Announcements (A-07) */}
        {activeTab === 'tickets' && (
          <AdminSupportTicketsPanel
            mode="admin"
            currentUserName={currentUser?.name ?? 'Student Life Admin'}
            currentUserEmail={currentUser?.email ?? ''}
          />
        )}

        {activeTab === 'announcements' && (
          <div className="space-y-6 animate-in fade-in duration-200">
            <form onSubmit={handleCreateAnnouncement} className="p-6 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">Post Campus-Wide Student Life Announcement</h3>
                <p className="text-xs text-slate-500">
                  Pinned announcements appear automatically at the top of every Club Officer and Club Member dashboard.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <input aria-label="Announcement Title"
                  type="text"
                  required
                  placeholder="Announcement Title *"
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                  className="sm:col-span-2 p-2.5 rounded-xl border border-slate-300 bg-slate-50"
                />
                <select aria-label="Announcement priority"
                  value={annPriority}
                  onChange={(e) => setAnnPriority(e.target.value as 'Normal' | 'Important' | 'Critical')}
                  className="p-2.5 rounded-xl border border-slate-300 bg-slate-50 font-semibold min-w-0 max-w-full"
                >
                  <option value="Normal">Normal Notice</option>
                  <option value="Important">Important Notice</option>
                  <option value="Critical">Critical Update</option>
                </select>
              </div>
              <textarea aria-label="Write announcement details"
                rows={2}
                required
                placeholder="Write announcement details, deadlines, or policy updates..."
                value={annMessage}
                onChange={(e) => setAnnMessage(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-300 bg-slate-50 text-xs"
              />
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex items-center gap-2">
                    <label htmlFor="AdminPortalView-annDeadline" className="font-semibold text-slate-700">Deadline (Optional):</label>
                    <input id="AdminPortalView-annDeadline"
                      type="date"
                      value={annDeadline}
                      onChange={(e) => setAnnDeadline(e.target.value)}
                      className="p-2 rounded-lg border border-slate-300 bg-slate-50 text-xs"
                    />
                  </div>
                  <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                    <input type="checkbox" checked={annPin} onChange={(e) => setAnnPin(e.target.checked)} />
                    <span>Pin to top of Officer &amp; Member dashboards</span>
                  </label>
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs cursor-pointer flex items-center gap-1.5"
                >
                  <Megaphone className="w-3.5 h-3.5" />
                  <span>Publish Announcement</span>
                </button>
              </div>
            </form>

            <div className="space-y-3">
              {announcements.map((ann) => (
                <div key={ann.id} className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {ann.pinned && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold flex items-center gap-1">
                          <Pin className="w-3 h-3" /> Pinned
                        </span>
                      )}
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          ann.priority === 'Critical'
                            ? 'bg-red-100 text-red-800'
                            : ann.priority === 'Important'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-blue-100 text-blue-800'
                        }`}
                      >
                        {ann.priority}
                      </span>
                      <span className="text-sm font-bold text-slate-900">{ann.title}</span>
                    </div>
                    <p className="text-slate-700">{ann.message}</p>
                    <div className="text-[11px] text-slate-400">
                      Posted by {ann.postedBy} {ann.deadline ? `· Deadline: ${ann.deadline}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        ecosystemStore.togglePinAnnouncement(ann.id);
                        showToast(ann.pinned ? 'Unpinned announcement.' : 'Pinned announcement to all dashboards.');
                      }}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-100 font-semibold cursor-pointer"
                    >
                      {ann.pinned ? 'Unpin' : 'Pin'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        ecosystemStore.deleteAnnouncement(ann.id);
                        showToast('Deleted announcement.');
                      }}
                      className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                      aria-label="Delete announcement"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Campus Summary Cards (Placed below active tab so tab content opens at top of screen) */}
        <section aria-label="Campus Overview Metrics" className="grid grid-cols-2 sm:grid-cols-5 gap-3 sm:gap-4 pt-2">
          <button
            type="button"
            onClick={() => setActiveTab('clubs')}
            className="text-left p-3.5 sm:p-4 bg-white rounded-2xl border border-slate-200 hover:border-amber-400 shadow-xs transition-all cursor-pointer"
          >
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Recognized Clubs</span>
            <div className="text-xl sm:text-2xl font-black text-slate-900 mt-1">{CLUBS_DATA.length}</div>
            <span className="text-[11px] text-emerald-600 font-semibold">Manage charters &rarr;</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('executives')}
            className="text-left p-3.5 sm:p-4 bg-white rounded-2xl border border-slate-200 hover:border-indigo-400 shadow-xs transition-all cursor-pointer"
          >
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Authorized Officers</span>
            <div className="text-xl sm:text-2xl font-black text-slate-900 mt-1">
              {executiveOfficers.filter((o) => o.status === 'Active').length}
            </div>
            <span className="text-[11px] text-indigo-600 font-semibold">Officer registry &rarr;</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('rosters')}
            className="text-left p-3.5 sm:p-4 bg-white rounded-2xl border border-slate-200 hover:border-blue-400 shadow-xs transition-all cursor-pointer"
          >
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Registered Members</span>
            <div className="text-xl sm:text-2xl font-black text-blue-700 mt-1">{allMembers.length}</div>
            <span className="text-[11px] text-blue-600 font-semibold">View member rosters &rarr;</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('requests')}
            className="text-left p-3.5 sm:p-4 bg-white rounded-2xl border border-slate-200 hover:border-amber-400 shadow-xs transition-all cursor-pointer"
          >
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Pending Review Queue</span>
            <div className="text-xl sm:text-2xl font-black text-amber-600 mt-1">{totalPending}</div>
            <span className="text-[11px] text-amber-600 font-semibold">Open approvals &rarr;</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('reports')}
            className="text-left p-3.5 sm:p-4 bg-white rounded-2xl border border-slate-200 hover:border-sky-400 shadow-xs transition-all cursor-pointer col-span-2 sm:col-span-1"
          >
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Upcoming Events</span>
            <div className="text-xl sm:text-2xl font-black text-slate-900 mt-1">{totalUpcomingEvents}</div>
            <span className="text-[11px] text-sky-600 font-semibold">Analytics &amp; CSV &rarr;</span>
          </button>
        </section>
      </main>

      {/* MODAL: Add New Executive Officer */}
      {showAddOfficerModal && (
        <div ref={containModalFocus} role="dialog" aria-modal="true" aria-labelledby="add-officer-title"
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              setShowAddOfficerModal(false);
              setAddOfficerError(null);
            }
          }}
          className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col">
            <div className="p-4 sm:p-5 bg-gradient-to-r from-slate-900 to-indigo-950 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-400/30 flex items-center justify-center text-amber-300">
                  <UserPlus className="w-5 h-5" />
                </div>
                <div>
                  <h3 id="add-officer-title" className="font-extrabold text-base text-white">Authorize Executive Officer</h3>
                  <p className="text-xs text-slate-300">Grant Level 2 or Level 3 executive clearance</p>
                </div>
              </div>
              <button aria-label="Close dialog"
                type="button"
                onClick={() => {
                  setShowAddOfficerModal(false);
                  setAddOfficerError(null);
                }}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddOfficerSubmit} className="overflow-y-auto p-5 space-y-4 text-xs">
              <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 text-blue-900 space-y-1">
                <span className="font-bold flex items-center gap-1.5 text-blue-950">
                  <KeyRound className="w-3.5 h-3.5 text-blue-600" />
                  <span>Security Rule: Verified CUNY Email Required</span>
                </span>
                <p className="text-[11px] text-blue-800 leading-relaxed">
                  Only emails registered on this roster can receive executive privileges upon entering their CUNY email verification code.
                </p>
              </div>

              <div>
                <label htmlFor="AdminPortalView-newOfficerName" className="block font-bold text-slate-700 mb-1">Officer Full Name:</label>
                <input id="AdminPortalView-newOfficerName"
                  type="text"
                  required
                  value={newOfficerName}
                  onChange={(e) => setNewOfficerName(e.target.value)}
                  placeholder="e.g. Jane Doe"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-900 font-medium"
                />
              </div>

              <div>
                <label htmlFor="AdminPortalView-newOfficerEmail" className="block font-bold text-slate-700 mb-1">CUNY Institutional Email:</label>
                <input id="AdminPortalView-newOfficerEmail"
                  type="email"
                  required
                  value={newOfficerEmail}
                  onChange={(e) => {
                    setNewOfficerEmail(e.target.value);
                    setAddOfficerError(null);
                  }}
                  placeholder="e.g. jane.doe42@login.cuny.edu"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-900 font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="AdminPortalView-newOfficerLayer" className="block font-bold text-slate-700 mb-1">Clearance Tier:</label>
                  <select id="AdminPortalView-newOfficerLayer"
                    value={newOfficerLayer}
                    onChange={(e) => setNewOfficerLayer(e.target.value as 'LEADER' | 'ADMIN')}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 font-semibold"
                  >
                    <option value="LEADER">Level 2: Club Executive</option>
                    <option value="ADMIN">Level 3: Platform Admin</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="AdminPortalView-newOfficerTitle" className="block font-bold text-slate-700 mb-1">Office / Title:</label>
                  <input id="AdminPortalView-newOfficerTitle"
                    type="text"
                    required
                    value={newOfficerTitle}
                    onChange={(e) => setNewOfficerTitle(e.target.value)}
                    placeholder="e.g. Club President, Treasurer"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-900 font-medium"
                  />
                </div>
              </div>

              {newOfficerLayer === 'LEADER' && (
                <div>
                  <label htmlFor="AdminPortalView-newOfficerClubId" className="block font-bold text-slate-700 mb-1">Chartered Student Club:</label>
                  <select id="AdminPortalView-newOfficerClubId"
                    value={newOfficerClubId}
                    onChange={(e) => setNewOfficerClubId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 font-medium"
                  >
                    {CLUBS_DATA.map((c) => (
                      <option key={c.clubId} value={c.clubId}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {addOfficerError && (
                <div role="alert" className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 font-medium text-[11px] flex items-center gap-1.5">
                  <X className="w-4 h-4 text-red-500 shrink-0" />
                  <span>{addOfficerError}</span>
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddOfficerModal(false);
                    setAddOfficerError(null);
                  }}
                  className="px-4 py-2 rounded-lg border border-slate-300 hover:bg-slate-100 text-slate-700 font-semibold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold transition-colors cursor-pointer flex items-center gap-1.5 shadow-xs"
                >
                  <Check className="w-4 h-4" />
                  <span>Grant Executive Clearance</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Replace Officer (Graduation Handover) */}
      {replacingOfficer && (
        <div ref={containModalFocus} role="dialog" aria-modal="true" aria-labelledby="handover-title"
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              setReplacingOfficer(null);
              setReplaceError(null);
            }
          }}
          className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col">
            <div className="p-4 sm:p-5 bg-gradient-to-r from-slate-900 to-indigo-950 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300">
                  <GraduationCap className="w-5 h-5" />
                </div>
                <div>
                  <h3 id="handover-title" className="font-extrabold text-base text-white">Officer Graduation Handover</h3>
                  <p className="text-xs text-slate-300">Transfer chartered office to incoming elected successor</p>
                </div>
              </div>
              <button aria-label="Close dialog"
                type="button"
                onClick={() => {
                  setReplacingOfficer(null);
                  setReplaceError(null);
                }}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleReplaceOfficerSubmit} className="overflow-y-auto p-5 space-y-4 text-xs">
              {/* Outgoing Officer Summary */}
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-amber-900 flex items-center gap-1">
                    <GraduationCap className="w-3.5 h-3.5 text-amber-600" />
                    <span>Graduating / Outgoing Officer:</span>
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-200 text-amber-900">
                    Will Be Revoked &amp; Archived
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-[11px] font-medium pt-1 border-t border-amber-200/60">
                  <div>
                    <span className="text-slate-500 block text-[10px]">Name:</span>
                    <strong className="text-slate-900">{replacingOfficer.name}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[10px]">Current Office:</span>
                    <span className="text-indigo-900 font-bold">{replacingOfficer.title}</span>
                  </div>
                  <div className="col-span-2">
                    <span className="text-slate-500 block text-[10px]">CUNY Email (Revoking):</span>
                    <span className="font-mono text-slate-700">{replacingOfficer.email}</span>
                  </div>
                </div>
              </div>

              {/* Incoming Successor Fields */}
              <div className="space-y-3 pt-1">
                <h4 className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                  <UserPlus className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Incoming Successor Details:</span>
                </h4>

                <div>
                  <label htmlFor="AdminPortalView-replacementName" className="block font-bold text-slate-700 mb-1">Incoming Student Name:</label>
                  <input id="AdminPortalView-replacementName"
                    type="text"
                    required
                    value={replacementName}
                    onChange={(e) => setReplacementName(e.target.value)}
                    placeholder="e.g. Alex Rivera"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-900 font-medium"
                  />
                </div>

                <div>
                  <label htmlFor="AdminPortalView-replacementEmail" className="block font-bold text-slate-700 mb-1">Incoming CUNY Institutional Email:</label>
                  <input id="AdminPortalView-replacementEmail"
                    type="email"
                    required
                    value={replacementEmail}
                    onChange={(e) => {
                      setReplacementEmail(e.target.value);
                      setReplaceError(null);
                    }}
                    placeholder="e.g. alex.rivera12@login.cuny.edu"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-900 font-mono"
                  />
                  <p className="text-[10px] text-slate-500 mt-1">
                    Must be @login.cuny.edu, @spsmail.cuny.edu, or @cuny.edu.
                  </p>
                </div>

                <div>
                  <label htmlFor="AdminPortalView-replacementTitle" className="block font-bold text-slate-700 mb-1">Assigned Title / Office:</label>
                  <input id="AdminPortalView-replacementTitle"
                    type="text"
                    required
                    value={replacementTitle}
                    onChange={(e) => setReplacementTitle(e.target.value)}
                    placeholder="e.g. AI Club President"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-900 font-medium"
                  />
                </div>
              </div>

              {replaceError && (
                <div role="alert" className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 font-medium text-[11px] flex items-center gap-1.5">
                  <X className="w-4 h-4 text-red-500 shrink-0" />
                  <span>{replaceError}</span>
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setReplacingOfficer(null);
                    setReplaceError(null);
                  }}
                  className="px-4 py-2 rounded-lg border border-slate-300 hover:bg-slate-100 text-slate-700 font-semibold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold transition-colors cursor-pointer flex items-center gap-1.5 shadow-xs"
                >
                  <GraduationCap className="w-4 h-4" />
                  <span>Complete Graduation Handover</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Charter New Student Organization */}
      {showAddClubModal && (
        <div ref={containModalFocus} role="dialog" aria-modal="true" aria-labelledby="add-club-title"
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              setShowAddClubModal(false);
              setAddClubError(null);
            }
          }}
          className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
            <div className="p-4 sm:p-5 bg-gradient-to-r from-slate-900 to-indigo-950 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-300">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 id="add-club-title" className="font-extrabold text-base text-white">Charter New Student Club</h3>
                  <p className="text-xs text-slate-300">Authorize and publish a recognized organization</p>
                </div>
              </div>
              <button aria-label="Close dialog"
                type="button"
                onClick={() => {
                  setShowAddClubModal(false);
                  setAddClubError(null);
                }}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddClubSubmit} className="p-5 space-y-4 text-xs overflow-y-auto">
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950 space-y-1">
                <span className="font-bold flex items-center gap-1.5 text-emerald-900">
                  <Building2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>CUNY SPS Student Organization Charter</span>
                </span>
                <p className="text-[11px] text-emerald-800 leading-relaxed">
                  Chartered clubs immediately appear in the student directory, campus calendar, executive rosters, and leadership portals.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label htmlFor="AdminPortalView-newClubName" className="block font-bold text-slate-700 mb-1">Club Full Name *</label>
                  <input id="AdminPortalView-newClubName"
                    type="text"
                    required
                    value={newClubName}
                    onChange={(e) => setNewClubName(e.target.value)}
                    placeholder="e.g. Finance & Investment Society"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-900 font-medium"
                  />
                </div>
                <div>
                  <label htmlFor="AdminPortalView-newClubShortCode" className="block font-bold text-slate-700 mb-1">Acronym / Code *</label>
                  <input id="AdminPortalView-newClubShortCode"
                    type="text"
                    required
                    value={newClubShortCode}
                    onChange={(e) => setNewClubShortCode(e.target.value)}
                    placeholder="e.g. FIS"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-900 font-mono font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="AdminPortalView-newClubCategory" className="block font-bold text-slate-700 mb-1">Official Category *</label>
                  <select id="AdminPortalView-newClubCategory"
                    value={newClubCategory}
                    onChange={(e) => setNewClubCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 font-medium"
                  >
                    <option value="Academic & Technology">Academic &amp; Technology</option>
                    <option value="Academic & Professional">Academic &amp; Professional</option>
                    <option value="Advocacy & Community">Advocacy &amp; Community</option>
                    <option value="Arts, Media & Creative">Arts, Media &amp; Creative</option>
                    <option value="Identity, Faith & Cultural">Identity, Faith &amp; Cultural</option>
                    <option value="Social & Special Interest">Social &amp; Special Interest</option>
                    <option value="Wellness & Peer Support">Wellness &amp; Peer Support</option>
                    <option value="Honor Societies">Honor Societies</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="AdminPortalView-newClubEmail" className="block font-bold text-slate-700 mb-1">Official Contact Email *</label>
                  <input id="AdminPortalView-newClubEmail"
                    type="email"
                    required
                    value={newClubEmail}
                    onChange={(e) => setNewClubEmail(e.target.value)}
                    placeholder="club@spsmail.cuny.edu"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-900 font-medium"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="AdminPortalView-newClubDescription" className="block font-bold text-slate-700 mb-1">Club Mission &amp; Overview *</label>
                <textarea id="AdminPortalView-newClubDescription"
                  rows={2}
                  required
                  value={newClubDescription}
                  onChange={(e) => setNewClubDescription(e.target.value)}
                  placeholder="Outline the purpose, activities, and goals of this student organization..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-900"
                />
              </div>

              <div>
                <label htmlFor="AdminPortalView-newClubWelcomes" className="block font-bold text-slate-700 mb-1">Who It Welcomes (Optional)</label>
                <input id="AdminPortalView-newClubWelcomes"
                  type="text"
                  value={newClubWelcomes}
                  onChange={(e) => setNewClubWelcomes(e.target.value)}
                  placeholder="Welcomes all undergraduate, graduate, online, and hybrid students..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-900"
                />
              </div>

              {/* Initial Channels */}
              <div className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5">
                <span className="font-bold text-slate-900 block flex items-center gap-1.5">
                  <Share2 className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Initial Communication Channels (Optional)</span>
                </span>

                <div className="space-y-2">
                  <input aria-label="WhatsApp invite link"
                    type="text"
                    value={newClubWhatsapp}
                    onChange={(e) => setNewClubWhatsapp(e.target.value)}
                    placeholder="WhatsApp invite link (https://chat.whatsapp.com/...)"
                    className="w-full p-2 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white font-mono"
                  />
                  <input aria-label="Instagram handle or URL"
                    type="text"
                    value={newClubInstagram}
                    onChange={(e) => setNewClubInstagram(e.target.value)}
                    placeholder="Instagram handle or URL (@club_name)"
                    className="w-full p-2 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-pink-500 focus:outline-none bg-white font-mono"
                  />
                  <input aria-label="Official website or OpenLab hub"
                    type="url"
                    value={newClubWebsite}
                    onChange={(e) => setNewClubWebsite(e.target.value)}
                    placeholder="Official website or OpenLab hub (https://...)"
                    className="w-full p-2 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none bg-white font-mono"
                  />
                </div>
              </div>

              {addClubError && (
                <div role="alert" className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 font-medium text-[11px] flex items-center gap-1.5">
                  <X className="w-4 h-4 text-red-500 shrink-0" />
                  <span>{addClubError}</span>
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddClubModal(false);
                    setAddClubError(null);
                  }}
                  className="px-4 py-2 rounded-lg border border-slate-300 hover:bg-slate-100 text-slate-700 font-semibold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold transition-colors cursor-pointer flex items-center gap-1.5 shadow-xs"
                >
                  <Check className="w-4 h-4" />
                  <span>Charter &amp; Publish Club</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
