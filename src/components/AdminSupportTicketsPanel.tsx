import React, { useCallback, useEffect, useState } from 'react';
import {
  Ticket,
  Plus,
  CheckCircle2,
  Clock,
  AlertCircle,
  Filter,
  Send,
} from 'lucide-react';
import { demoRole, getSupabaseClient } from '../lib/supabaseClient';
import type {
  SupportTicket,
  SupportTicketCategory,
  SupportTicketStatus,
} from '../types';

export interface AdminOption {
  name: string;
  email: string;
  title?: string;
}

interface AdminSupportTicketsPanelProps {
  mode: 'admin' | 'requester';
  currentUserName: string;
  currentUserEmail: string;
  clubId?: string;
  clubName?: string;
  adminOptions?: AdminOption[];
}

const CATEGORIES: SupportTicketCategory[] = [
  'Event Approval',
  'Zoom Request',
  'Budget & Reimbursement',
  'Roster & Access',
  'General Question',
];

const STATUSES: SupportTicketStatus[] = ['Open', 'In Progress', 'Resolved', 'Closed'];

export function AdminSupportTicketsPanel({
  mode,
  currentUserName,
  currentUserEmail,
  clubId,
  clubName,
  adminOptions,
}: AdminSupportTicketsPanelProps) {
  const [tickets, setTickets] = useState<SupportTicket[]>(()=>demoRole && mode==='admin' ? [{
    id:'sample', requesterName:'Demo member', requesterEmail:'sample@example.org', category:'General Question',
    subject:'Sample ticket · Room booking', description:'How can our club reserve a room for a meeting?',
    priority:'Normal', status:'Open', createdAt:new Date().toISOString(), updatedAt:new Date().toISOString()
  }] : []);
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'All' | SupportTicketStatus>('All');
  const [showForm, setShowForm] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // New ticket form state
  const [category, setCategory] = useState<SupportTicketCategory>('Event Approval');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<'Low' | 'Normal' | 'High'>('Normal');
  const [assignedAdminEmail, setAssignedAdminEmail] = useState<string>('');
  const [availableAdmins, setAvailableAdmins] = useState<AdminOption[]>(
    adminOptions && adminOptions.length > 0
      ? adminOptions
      : demoRole ? [
          { name: 'Parsh', email: 'parsh@example.invalid', title: 'Student Life · Demo' },
          { name: 'Sample administrator', email: 'admin@example.invalid', title: 'Level 3 · Demo' },
        ] : []
  );
  const [directoryError,setDirectoryError] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const loadTickets = useCallback(async () => {
    const sb = getSupabaseClient();
    if (!sb) return;
    setLoading(true);
    setError('');
    try {
      let query = sb
        .from('support_tickets')
        .select('*')
        .order('created_at', { ascending: false });

      if (mode === 'requester' && clubId) {
        query = query.eq('club_id', clubId);
      }

      const { data, error: fetchErr } = await query;
      if (fetchErr) throw fetchErr;
      if (data) {
        setTickets(
          data.map((row: Record<string, unknown>) => ({
            id: String(row.id),
            clubId: row.club_id ? String(row.club_id) : undefined,
            requesterName: String(row.requester_name),
            requesterEmail: String(row.requester_email),
            assignedAdminEmail: row.assigned_admin_email ? String(row.assigned_admin_email) : undefined,
            category: row.category as SupportTicketCategory,
            subject: String(row.subject),
            description: String(row.description),
            priority: row.priority as 'Low' | 'Normal' | 'High',
            status: row.status as SupportTicketStatus,
            adminNotes: row.admin_notes ? String(row.admin_notes) : undefined,
            createdAt: String(row.created_at),
            updatedAt: String(row.updated_at),
          }))
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load support tickets.');
    } finally {
      setLoading(false);
    }
  }, [mode, clubId]);

  useEffect(() => {
    void loadTickets();
    const sb = getSupabaseClient();
    if (!sb || (adminOptions && adminOptions.length > 0)) return;
    void sb
      .rpc('hub_ticket_admins')
      .then(({ data, error }) => {
        setDirectoryError(Boolean(error) || !data?.length);
        if (data && data.length > 0) {
          setAvailableAdmins(
            data.map((row: Record<string, unknown>) => ({
              name: String(row.name || 'Student Life Admin'),
              email: String(row.email || ''),
              title: row.title ? String(row.title) : undefined,
            }))
          );
        }
      });
  }, [loadTickets, adminOptions]);

  useEffect(() => {
    window.addEventListener('focus', loadTickets);
    return () => window.removeEventListener('focus', loadTickets);
  }, [loadTickets]);

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!subject.trim() || !description.trim()) {
      setError('Subject and description are required.');
      return;
    }

    const nowIso = new Date().toISOString();
    const newTicket: SupportTicket = {
      id: `tkt-${Date.now()}`,
      clubId,
      requesterName: currentUserName,
      requesterEmail: currentUserEmail,
      assignedAdminEmail: assignedAdminEmail || undefined,
      category,
      subject: subject.trim(),
      description: description.trim(),
      priority,
      status: 'Open',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    setSubmitting(true);
    try {
      const sb = getSupabaseClient();
      if (sb) {
        const { error: insertErr } = await sb.from('support_tickets').insert({
          id: newTicket.id,
          club_id: newTicket.clubId ?? null,
          requester_name: newTicket.requesterName,
          requester_email: newTicket.requesterEmail,
          assigned_admin_email: newTicket.assignedAdminEmail ?? null,
          category: newTicket.category,
          subject: newTicket.subject,
          description: newTicket.description,
          priority: newTicket.priority,
          status: 'Open',
          created_at: nowIso,
          updated_at: nowIso,
        });
        if (insertErr) throw insertErr;
      }
      setTickets((prev) => [newTicket, ...prev]);
      setSubject('');
      setDescription('');
      setPriority('Normal');
      setAssignedAdminEmail('');
      setShowForm(false);
      setNotice(!sb ? 'Preview only. This ticket was not sent.' : `Submitted ticket "${newTicket.subject}" to Student Life.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit ticket.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (ticketId: string, nextStatus: SupportTicketStatus) => {
    if (mode !== 'admin') return;
    setError('');
    setNotice('');
    const nowIso = new Date().toISOString();
    try {
      const sb = getSupabaseClient();
      if (sb) {
        const { error: updErr } = await sb
          .from('support_tickets')
          .update({ status: nextStatus, updated_at: nowIso })
          .eq('id', ticketId).select('id').single();
        if (updErr) throw updErr;
      }
      setTickets((prev) =>
        prev.map((t) => (t.id === ticketId ? { ...t, status: nextStatus, updatedAt: nowIso } : t))
      );
      setNotice(!sb ? 'Preview only. Status was not saved.' : `Ticket status updated to ${nextStatus}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update ticket status.');
    }
  };

  const filteredTickets =
    statusFilter === 'All' ? tickets : tickets.filter((t) => t.status === statusFilter);

  return (
    <section
      aria-label="Student Life Support Tickets"
      className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden"
    >
      <div className="p-4 sm:p-5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Ticket className="w-5 h-5 text-[#0033A1]" aria-hidden="true" />
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              {mode === 'admin' ? 'Admin Support Tickets & Requests' : `Student Life Support Tickets${clubName ? ` — ${clubName}` : ''}`}
            </h3>
            <p className="text-xs text-slate-500">
              {mode === 'admin'
                ? 'Change a ticket’s status using the menu on its card.'
                : 'Tickets open automatically. Only Student Life admins can change their status.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            <Filter className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
            <span>Filter by status</span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'All' | SupportTicketStatus)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs"
            >
              <option value="All">All Statuses ({tickets.length})</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>

          {mode === 'requester' && (
            <button
              type="button"
              onClick={() => setShowForm((prev) => !prev)}
              className="min-h-[44px] sm:min-h-0 px-3.5 py-2 rounded-xl bg-[#0033A1] hover:bg-blue-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>{showForm ? 'Cancel' : 'New Ticket'}</span>
            </button>
          )}
        </div>
      </div>

      <div aria-live="polite" className="px-4 sm:px-5 pt-3">
        {demoRole && mode==='admin' && <p className="text-xs text-slate-600">Sample ticket for testing. Status changes reset when you leave this panel.</p>}
      {notice && (
          <p className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 mb-3">
            {notice}
          </p>
        )}
        {error && (
          <p role="alert" className="text-xs font-medium text-red-800 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mb-3">
            {error}
          </p>
        )}
      </div>

      {mode === 'requester' && showForm && (
        <form onSubmit={handleSubmitTicket} className="mx-4 sm:mx-5 mb-5 p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block text-xs font-semibold text-slate-700">
              Category
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as SupportTicketCategory)}
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 text-xs"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-semibold text-slate-700">
              Priority
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as 'Low' | 'Normal' | 'High')}
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 text-xs"
              >
                <option value="Low">Low</option>
                <option value="Normal">Normal</option>
                <option value="High">High (Time-Sensitive Event)</option>
              </select>
            </label>
          </div>

          <label className="block text-xs font-semibold text-slate-700">
            Send to (optional)
            <select
              value={assignedAdminEmail}
              onChange={(e) => setAssignedAdminEmail(e.target.value)}
              className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 text-xs"
            >
              <option value="">Student Life · Any available admin</option>
              {availableAdmins.map((admin) => (
                <option key={admin.email} value={admin.email}>
                  {admin.name}{admin.title ? ` — ${admin.title}` : ''}
                </option>
              ))}
            </select>
          </label>
          <p className="text-xs text-slate-600" role="status">
            {directoryError ? 'The admin directory is unavailable. You can still send to the shared queue.'
              : 'Choose a Level 3 admin or leave it with Student Life. Other admins can still see this ticket.'}
          </p>

          <label className="block text-xs font-semibold text-slate-700">
            Subject *
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g., Request Zoom link for Spring Kickoff Meeting"
              className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 text-xs"
            />
          </label>

          <label className="block text-xs font-semibold text-slate-700">
            Details *
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Include event date, club name, or specific question for Student Life..."
              className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 text-xs"
            />
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="min-h-[44px] sm:min-h-0 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{submitting ? 'Submitting...' : 'Submit Ticket'}</span>
          </button>
        </form>
      )}

      <div className="p-4 sm:p-5">
        {loading ? (
          <p className="text-xs text-slate-500 py-6 text-center">Loading tickets...</p>
        ) : filteredTickets.length === 0 ? (
          <p className="text-xs text-slate-500 py-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
            No support tickets found for this filter.
          </p>
        ) : (
          <ul className="space-y-3">
            {filteredTickets.map((tkt) => (
              <li key={tkt.id} className="p-4 rounded-xl border border-slate-200 bg-white space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-800 border border-blue-200">
                      {tkt.category}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                      {tkt.status === 'Resolved' || tkt.status === 'Closed' ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                      ) : tkt.status === 'In Progress' ? (
                        <Clock className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                      ) : (
                        <AlertCircle className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
                      )}
                      {tkt.status}
                    </span>
                  </div>

                  {mode === 'admin' && (
                    <select
                      aria-label={`Update status for ticket ${tkt.subject}`}
                      value={tkt.status}
                      onChange={(e) => handleStatusChange(tkt.id, e.target.value as SupportTicketStatus)}
                      className="px-2.5 py-1 rounded-lg border border-slate-300 bg-slate-50 text-xs font-semibold text-slate-800"
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <h4 className="text-sm font-bold text-slate-900">{tkt.subject}</h4>
                <p className="text-xs text-slate-600 leading-relaxed">{tkt.description}</p>
                <p className="text-[11px] text-slate-500">
                  Submitted by {tkt.requesterName} · Priority: {tkt.priority}
                  {tkt.assignedAdminEmail && (
                    <>
                      {' · Assigned to: '}
                      {availableAdmins.find((a) => a.email === tkt.assignedAdminEmail)?.name || 'Assigned Admin'}
                    </>
                  )}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
