import type { DiscoveryEvent } from '../data/clubDiscoveryData';
import { campusDate, campusTimeMs, shiftCalendarDate } from './calendarDates';

export const CUNY_SPS_CALENDAR_LINKS = {
  openlabStudentLife: 'https://openlab.sps.cuny.edu/groups/cuny-sps-student-life/events/',
  openlabCampus: 'https://openlab.sps.cuny.edu/events/',
  openlabCalendar: 'https://openlab.sps.cuny.edu/groups/cuny-sps-student-life/events/',
  officialNewsEvents: 'https://sps.cuny.edu/news-events/events',
  academicCalendar: 'https://sps.cuny.edu/academics/academic-calendar',
  eventSubmissionForm: 'https://forms.office.com/pages/responsepage.aspx?id=s_BgbwZfCU6XFZiduozH2OUWoTTGNHdIl-sDDEQRP3xUNDgwSTVMSkVKRVMwS0s1WTlSQkQ1M0E0NC4u',
  studentWebmailCalendar: 'https://outlook.office.com/calendar/',
};

export const CUSTOM_EVENTS_STORAGE_KEY = 'cuny_sps_custom_club_events';

function escapeIcs(value: string): string {
  return (value || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function parseClockParts(timeStr: string): { hh: number; mm: number } | null {
  const match = (timeStr || '').trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?(?:\s*(?:EST|EDT|ET))?$/i);
  if (!match) return null;
  let hh = parseInt(match[1], 10);
  const mm = match[2] ? parseInt(match[2], 10) : 0;
  const meridiem = match[3] ? match[3].toUpperCase() : null;
  if (mm < 0 || mm > 59) return null;
  if (meridiem) {
    if (hh < 1 || hh > 12) return null;
    if (meridiem === 'PM' && hh < 12) hh += 12;
    if (meridiem === 'AM' && hh === 12) hh = 0;
  } else if (hh < 0 || hh > 23) {
    return null;
  }
  return { hh, mm };
}

function format12HourTime(hh: number, mm: number): string {
  const period = hh >= 12 ? 'PM' : 'AM';
  const hour12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${hour12}:${String(mm).padStart(2, '0')} ${period}`;
}

function parseEventTime(dateStr: string, timeStr: string, addHours = 0): { y: number; m: number; d: number; hh: number; mm: number } {
  const [y, m, d] = dateStr.split('-').map((n) => Number(n) || 0);
  const parsed = parseClockParts(timeStr || '6:00 PM') ?? (() => {
    const loose = (timeStr || '').match(/(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?/i);
    if (!loose) return { hh: 18, mm: 0 };
    let hh = parseInt(loose[1], 10);
    const mm = loose[2] ? parseInt(loose[2], 10) : 0;
    const meridiem = loose[3]?.toUpperCase();
    if (meridiem === 'PM' && hh < 12) hh += 12;
    if (meridiem === 'AM' && hh === 12) hh = 0;
    return { hh, mm };
  })();
  return { y, m: m - 1, d, hh: parsed.hh + addHours, mm: parsed.mm };
}

function formatIcsDateTimeLocal(dateStr: string, timeStr: string, addHours = 0): string {
  const { y, m, d, hh, mm } = parseEventTime(dateStr, timeStr, addHours);
  const base = new Date(Date.UTC(y, m, d, hh, mm, 0));
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${base.getUTCFullYear()}${pad(base.getUTCMonth() + 1)}${pad(base.getUTCDate())}T${pad(base.getUTCHours())}${pad(base.getUTCMinutes())}00`;
}

function formatIcsStampUtc(): string {
  return new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

/**
 * Builds an RFC-5545 iCalendar VEVENT block for a club event.
 */
export function buildVEventBlock(ev: DiscoveryEvent): string {
  const dtStart = formatIcsDateTimeLocal(ev.date, ev.time, 0);
  const dtEnd = formatIcsDateTimeLocal(ev.date, ev.time, 1);
  const summary = escapeIcs(`[${ev.clubName}] ${ev.title}`);
  const location = escapeIcs(sanitizeEventLocationForFormat(ev.format, ev.location));
  const zoomLine = ev.zoomUrl
    ? `\nZoom Meeting Link: ${ev.zoomUrl}${ev.zoomPasscode ? ` (Passcode: ${ev.zoomPasscode})` : ''}`
    : '';
  const description = escapeIcs(
    `${ev.description}\n\nOrganization: ${ev.clubName}\nMeeting Format: ${ev.format}${zoomLine}\nDirect URL: ${ev.url || CUNY_SPS_CALENDAR_LINKS.openlabStudentLife}`
  );

  return [
    'BEGIN:VEVENT',
    `UID:${ev.eventId}@cunysps-clubhub`,
    `DTSTAMP:${formatIcsStampUtc()}`,
    `DTSTART;TZID=America/New_York:${dtStart}`,
    `DTEND;TZID=America/New_York:${dtEnd}`,
    `SUMMARY:${summary}`,
    `LOCATION:${location}`,
    `DESCRIPTION:${description}`,
    (ev.zoomUrl || ev.url) ? `URL:${ev.zoomUrl || ev.url}` : '',
    'END:VEVENT'
  ].filter(Boolean).join('\r\n');
}

/**
 * Builds a complete .ics calendar string containing one or multiple events.
 */
export function buildFullCalendarIcs(events: DiscoveryEvent[], calendarTitle = 'CUNY SPS Club Events'): string {
  const vEvents = events.map(buildVEventBlock).join('\r\n');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//CUNY SPS//Club Social Hub Calendar//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcs(calendarTitle)}`,
    'X-WR-TIMEZONE:America/New_York',
    vEvents,
    'END:VCALENDAR',
    ''
  ].join('\r\n');
}

/**
 * Triggers an immediate browser download of an .ics file.
 */
export function triggerIcsDownload(icsContent: string, filename: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.ics') ? filename : `${filename}.ics`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/**
 * Downloads a single event as an .ics file (compatible with Apple Calendar, Outlook, Google).
 */
export function downloadSingleEventIcs(ev: DiscoveryEvent): void {
  const slug = ev.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32);
  const content = buildFullCalendarIcs([ev], `${ev.clubName} - ${ev.title}`);
  triggerIcsDownload(content, `${slug || ev.eventId}.ics`);
}

/**
 * Downloads all upcoming campus events into a single master calendar file.
 */
export function downloadAllEventsIcs(events: DiscoveryEvent[]): void {
  const content = buildFullCalendarIcs(events, 'CUNY SPS Campus Club Calendar');
  triggerIcsDownload(content, 'cuny-sps-club-calendar.ics');
}

/**
 * Generates an Outlook Web Calendar (CUNY Student Webmail / Microsoft 365) deeplink.
 * Converts New York local time (EST/EDT) into exact UTC ISO instants so events open at the correct local hour.
 */
export function getOutlookCalendarUrl(ev: DiscoveryEvent): string {
  const { y, m, d, hh, mm } = parseEventTime(ev.date, ev.time, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  const wall24 = `${pad(hh)}:${pad(mm)}:00`;
  let startMs = campusTimeMs(ev.date, wall24);

  if (Number.isNaN(startMs)) {
    // Fallback assuming standard EST (UTC-5) if date/time could not be parsed cleanly
    startMs = Date.UTC(y, m, d, hh + 5, mm, 0);
  }
  const endMs = startMs + 60 * 60 * 1000; // 1 hour duration

  const formatIsoUtc = (ms: number) =>
    new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');

  const details = `${ev.description}\n\nHosted by: ${ev.clubName}\nFormat: ${ev.format}\nDirect Link: ${ev.url || CUNY_SPS_CALENDAR_LINKS.openlabStudentLife}`;

  const params = new URLSearchParams({
    path: '/calendar/action/compose',
    rru: 'addevent',
    subject: `[${ev.clubName}] ${ev.title}`,
    startdt: formatIsoUtc(startMs),
    enddt: formatIsoUtc(endMs),
    body: details,
    location: sanitizeEventLocationForFormat(ev.format, ev.location),
  });

  return `https://outlook.office.com/calendar/0/deeplink/compose?${params.toString()}`;
}

/**
 * Generates a Google Calendar Web event compose URL.
 * Sends local wall time in YYYYMMDDTHHMMSS format paired with ctz=America/New_York
 * so 6 PM+ / 7 PM+ events and daylight saving transitions remain on the exact right day and hour.
 */
export function getGoogleCalendarUrl(ev: DiscoveryEvent): string {
  const startCode = formatIcsDateTimeLocal(ev.date, ev.time, 0);
  const endCode = formatIcsDateTimeLocal(ev.date, ev.time, 1);
  const details = `${ev.description}\n\nOrganization: ${ev.clubName}\nMeeting Format: ${ev.format}\nOfficial Event Link: ${ev.url || CUNY_SPS_CALENDAR_LINKS.openlabStudentLife}`;

  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(
    `[${ev.clubName}] ${ev.title}`
  )}&dates=${startCode}/${endCode}&ctz=America%2FNew_York&details=${encodeURIComponent(details)}&location=${encodeURIComponent(
    sanitizeEventLocationForFormat(ev.format, ev.location)
  )}`;
}

/**
 * Parses an event time string (e.g. "7:00 PM", "12:30 AM", "18:00") into zero-padded 24-hour "HH:MM".
 */
export function parseEventTimeTo24h(time: string): string | null {
  const parts = parseClockParts(time);
  if (!parts) return null;
  return `${String(parts.hh).padStart(2, '0')}:${String(parts.mm).padStart(2, '0')}`;
}

export const DEFAULT_EVENT_DURATION_MS = 60 * 60 * 1000;

/**
 * Determines whether an event is still upcoming: rolls off 1 hour after start time, New York time.
 * If nowMs is omitted, falls back to date-only comparison (rolls off after 11:59 PM).
 */
export function isEventUpcoming(ev: DiscoveryEvent, currentCampusDate: string, nowMs?: number): boolean {
  if (ev.date < currentCampusDate) return false;
  if (ev.date > currentCampusDate) return true;
  if (nowMs === undefined) return true; // date-only mode (keeps existing tests valid)
  const hhmm = parseEventTimeTo24h(ev.time || '');
  if (!hhmm) return true;
  const start = campusTimeMs(ev.date, hhmm);
  if (Number.isNaN(start)) return true;
  return nowMs < start + DEFAULT_EVENT_DURATION_MS;
}

/**
 * Returns dynamic status badges for events.
 */
export function getEventDateBadge(ev: DiscoveryEvent, currentCampusDate: string, nowMs?: number): {
  label: string;
  badgeStyle: string;
  isUpcoming: boolean;
} {
  const tomorrowStr = shiftCalendarDate(currentCampusDate, 1, 'day');

  if (ev.date === currentCampusDate && nowMs !== undefined && !isEventUpcoming(ev, currentCampusDate, nowMs)) {
    return {
      label: 'Passed',
      badgeStyle: 'bg-slate-200 text-slate-600',
      isUpcoming: false,
    };
  }

  if (ev.date === currentCampusDate) {
    return {
      label: 'Today',
      badgeStyle: 'bg-emerald-500 text-white animate-pulse',
      isUpcoming: true,
    };
  }
  if (ev.date === tomorrowStr) {
    return {
      label: 'Tomorrow',
      badgeStyle: 'bg-amber-400 text-slate-950 font-black',
      isUpcoming: true,
    };
  }
  if (ev.date > currentCampusDate) {
    return {
      label: 'Upcoming',
      badgeStyle: 'bg-[#0033A1] text-[#FFB71B]',
      isUpcoming: true,
    };
  }
  return {
    label: 'Passed',
    badgeStyle: 'bg-slate-200 text-slate-600',
    isUpcoming: false,
  };
}

let memoryCustomEvents: DiscoveryEvent[] = [];

/**
 * Loads custom user-submitted events from local storage (or in-memory cache).
 */
export function loadCustomEvents(): DiscoveryEvent[] {
  if (typeof localStorage === 'undefined') return memoryCustomEvents;
  try {
    const raw = localStorage.getItem(CUSTOM_EVENTS_STORAGE_KEY);
    if (!raw) return memoryCustomEvents;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      memoryCustomEvents = parsed;
      return memoryCustomEvents;
    }
    return memoryCustomEvents;
  } catch {
    return memoryCustomEvents;
  }
}

/**
 * Saves a new event to local storage so it immediately persists and joins the school calendar.
 */
export function saveCustomEvent(newEvent: DiscoveryEvent): DiscoveryEvent[] {
  const existing = loadCustomEvents();
  memoryCustomEvents = [newEvent, ...existing.filter((e) => e.eventId !== newEvent.eventId)];
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(CUSTOM_EVENTS_STORAGE_KEY, JSON.stringify(memoryCustomEvents));
    } catch {
      // ignore
    }
  }
  return memoryCustomEvents;
}

/**
 * Updates an existing custom event by eventId.
 */
export function updateCustomEvent(eventId: string, updates: Partial<DiscoveryEvent>): DiscoveryEvent[] {
  const existing = loadCustomEvents();
  const next = existing.map((e) => (e.eventId === eventId ? { ...e, ...updates } : e));
  memoryCustomEvents = next;
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(CUSTOM_EVENTS_STORAGE_KEY, JSON.stringify(memoryCustomEvents));
    } catch {
      // ignore
    }
  }
  return memoryCustomEvents;
}

/**
 * Deletes a custom event from local storage by event ID.
 */
export function deleteCustomEvent(eventId: string): DiscoveryEvent[] {
  const existing = loadCustomEvents();
  memoryCustomEvents = existing.filter((e) => e.eventId !== eventId);
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(CUSTOM_EVENTS_STORAGE_KEY, JSON.stringify(memoryCustomEvents));
    } catch {
      // ignore
    }
  }
  return memoryCustomEvents;
}

const FORMAT_DEFAULT_LOCATIONS = {
  virtual: 'Zoom (Virtual)',
  inPerson: 'CUNY SPS Campus (119 W 31st St, Room TBD)',
  hybrid: 'CUNY SPS Campus + Zoom (Hybrid)',
} as const;

/**
 * Returns a sensible default location label matching the chosen event format.
 */
export function getDefaultLocationForFormat(format?: string): string {
  const f = (format || '').toLowerCase();
  if (f.includes('hybrid')) return FORMAT_DEFAULT_LOCATIONS.hybrid;
  if (f.includes('in-person') || f.includes('in person')) return FORMAT_DEFAULT_LOCATIONS.inPerson;
  return FORMAT_DEFAULT_LOCATIONS.virtual;
}

/**
 * Updates the Location input when switching formats if it still holds a blank or default placeholder.
 */
export function resolveLocationOnFormatChange(nextFormat: string, currentLocation: string): string {
  const trimmed = currentLocation.trim().toLowerCase();
  const isDefault =
    !trimmed ||
    trimmed === FORMAT_DEFAULT_LOCATIONS.virtual.toLowerCase() ||
    trimmed === FORMAT_DEFAULT_LOCATIONS.inPerson.toLowerCase() ||
    trimmed === FORMAT_DEFAULT_LOCATIONS.hybrid.toLowerCase();
  return isDefault ? getDefaultLocationForFormat(nextFormat) : currentLocation;
}

/**
 * Ensures saved or displayed event location never shows stale "Zoom (Virtual)" when format is In-Person.
 */
export function sanitizeEventLocationForFormat(format?: string, location?: string): string {
  const f = (format || '').toLowerCase();
  const loc = (location || '').trim();
  const isInPersonOnly =
    (f.includes('in-person') || f.includes('in person')) && !f.includes('hybrid') && !f.includes('virtual');
  const isVirtualOnly =
    (f.includes('virtual') || f.includes('online') || f.includes('zoom')) && !f.includes('hybrid') && !f.includes('in-person');

  if (!loc) return getDefaultLocationForFormat(format);
  if (isInPersonOnly && loc.toLowerCase() === FORMAT_DEFAULT_LOCATIONS.virtual.toLowerCase()) {
    return FORMAT_DEFAULT_LOCATIONS.inPerson;
  }
  if (isVirtualOnly && loc.toLowerCase() === FORMAT_DEFAULT_LOCATIONS.inPerson.toLowerCase()) {
    return FORMAT_DEFAULT_LOCATIONS.virtual;
  }
  return loc;
}

/**
 * Determines which RSVP attendance modes (In-Person and/or Online) apply to an event
 * based on its format (priority) and location strings.
 */
export function getAllowedRsvpModes(
  format?: string,
  location?: string
): { allowInPerson: boolean; allowOnline: boolean } {
  const fmt = (format || '').toLowerCase().trim();
  const fmtHasOnline =
    fmt.includes('virtual') || fmt.includes('zoom') || fmt.includes('online') || fmt.includes('teams');
  const fmtHasInPerson = fmt.includes('in-person') || fmt.includes('in person');

  if (fmt.includes('hybrid') || (fmtHasInPerson && fmtHasOnline)) {
    return { allowInPerson: true, allowOnline: true };
  }
  if (fmtHasOnline) {
    return { allowInPerson: false, allowOnline: true };
  }
  if (fmtHasInPerson) {
    return { allowInPerson: true, allowOnline: false };
  }

  const loc = (location || '').toLowerCase();
  const locHasOnline = loc.includes('virtual') || loc.includes('zoom') || loc.includes('online') || loc.includes('teams');
  const locHasInPerson = loc.includes('in-person') || loc.includes('in person');
  if (locHasOnline && !locHasInPerson) return { allowInPerson: false, allowOnline: true };
  if (locHasInPerson && !locHasOnline) return { allowInPerson: true, allowOnline: false };
  return { allowInPerson: true, allowOnline: true };
}

/**
 * Formats an event location cleanly alongside its format label without duplicating "(Virtual)" / "(Hybrid)".
 */
export function formatEventLocationLabel(format?: string, location?: string): string {
  const sanitized = sanitizeEventLocationForFormat(format, location);
  const f = (format || '').toLowerCase();
  let cleaned = sanitized;
  if (f.includes('virtual') && !f.includes('hybrid')) {
    cleaned = cleaned.replace(/\s*\(virtual\)\s*$/i, '').trim();
  } else if (f.includes('hybrid')) {
    cleaned = cleaned.replace(/\s*\(hybrid\)\s*$/i, '').trim();
  } else if (f.includes('in-person') || f.includes('in person')) {
    cleaned = cleaned.replace(/\s*\(in-person\)\s*$/i, '').trim();
  }
  return cleaned || sanitized;
}

export interface EventFormInput {
  title: string;
  date: string;
  time: string;
  format: string;
  location: string;
  url?: string;
  description?: string;
  clubName: string;
  minDate?: string;
}

export interface ValidatedEventData {
  title: string;
  date: string;
  time: string;
  format: string;
  location: string;
  url?: string;
  description: string;
}

/**
 * Validates and normalizes event form inputs across public, leader, and admin event modals.
 */
export function validateAndNormalizeEventInput(
  input: EventFormInput
): { ok: true; data: ValidatedEventData } | { ok: false; error: string } {
  const title = (input.title || '').trim();
  if (title.length < 2) {
    return { ok: false, error: 'Please enter an event title (at least 2 characters).' };
  }

  const date = (input.date || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(campusTimeMs(date, '12:00'))) {
    return { ok: false, error: 'Please choose a valid calendar date.' };
  }
  if (input.minDate && date < input.minDate) {
    return { ok: false, error: `Event date cannot be in the past (must be on or after ${input.minDate}).` };
  }

  const rawTime = (input.time || '').trim() || '7:00 PM';
  const parsedTime = parseClockParts(rawTime);
  if (!parsedTime) {
    return { ok: false, error: 'Please enter a valid time (for example, 7:00 PM or 19:00).' };
  }
  const normalizedTime = format12HourTime(parsedTime.hh, parsedTime.mm);

  const rawUrl = (input.url || '').trim();
  let normalizedUrl: string | undefined;
  if (rawUrl) {
    try {
      const parsedUrl = new URL(rawUrl);
      if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
        return { ok: false, error: 'Event link must start with https:// or http://.' };
      }
      normalizedUrl = parsedUrl.toString();
    } catch {
      return { ok: false, error: 'Please enter a valid event link (including https://).' };
    }
  }

  const format = (input.format || 'Virtual').trim() || 'Virtual';
  const location = sanitizeEventLocationForFormat(format, input.location);
  const description =
    (input.description || '').trim() ||
    `Scheduled session hosted by ${input.clubName}. Review meeting format details or add directly to your calendar.`;

  return {
    ok: true,
    data: {
      title,
      date,
      time: normalizedTime,
      format,
      location,
      url: normalizedUrl,
      description,
    },
  };
}
