#!/usr/bin/env node
/**
 * Fetches the official CUNY SPS Student Life OpenLab iCal feed and merges any
 * new upcoming club events into src/data/clubDiscoveryData.ts without duplicating
 * existing events.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_FILE = path.join(ROOT_DIR, 'src/data/clubDiscoveryData.ts');
const DEFAULT_ICAL_URL = 'https://openlab.sps.cuny.edu/groups/cuny-sps-student-life/events/ical/';
const CAMPUS_TIME_ZONE = 'America/New_York';
// OpenLab WordPress exports its iCal UTC timestamps using a fixed UTC-4 offset year-round
// (making winter EST events 1 hour early if converted with America/New_York UTC-5).
const OPENLAB_FEED_OFFSET_ZONE = 'Etc/GMT+4';

export function unfoldIcsLines(raw) {
  return raw.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '').split(/\r?\n/);
}

export function unescapeIcsValue(value = '') {
  return value
    .replace(/\\n/gi, ' ')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .replace(/\u00A0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatCampusDateAndTime(dtStartLine) {
  const match = dtStartLine.match(/(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?/);
  if (!match) return null;
  const [, y, m, d, hh, mm, ss, isUtc] = match;

  let instant;
  if (isUtc) {
    instant = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), Number(ss)));
  } else {
    // Wall time in America/New_York
    const datePart = `${y}-${m}-${d}`;
    const hourNum = Number(hh);
    const period = hourNum >= 12 ? 'PM' : 'AM';
    const hour12 = hourNum % 12 === 0 ? 12 : hourNum % 12;
    return {
      date: datePart,
      time: `${hour12}:${mm} ${period}`,
    };
  }

  const date = new Intl.DateTimeFormat('en-CA', {
    timeZone: OPENLAB_FEED_OFFSET_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(instant);

  const timeParts = new Intl.DateTimeFormat('en-US', {
    timeZone: OPENLAB_FEED_OFFSET_ZONE,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(instant);

  return {
    date,
    time: timeParts.replace(/\s+/g, ' ').trim(),
  };
}

/**
 * @typedef {{
 *   uid?: string,
 *   dtStart?: string,
 *   summary?: string,
 *   description?: string,
 *   location?: string,
 *   url?: string
 * }} OpenLabIcsEvent
 */

/** @param {string} icsText @returns {OpenLabIcsEvent[]} */
export function parseOpenLabIcs(icsText) {
  const lines = unfoldIcsLines(icsText);
  /** @type {OpenLabIcsEvent[]} */
  const events = [];
  /** @type {OpenLabIcsEvent | null} */
  let current = null;

  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') {
      current = {};
      continue;
    }
    if (line === 'END:VEVENT') {
      if (current) events.push(current);
      current = null;
      continue;
    }
    if (!current) continue;

    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const key = line.slice(0, colonIdx).split(';')[0].toUpperCase();
    const val = line.slice(colonIdx + 1).trim();

    if (key === 'UID') current.uid = val;
    else if (key === 'DTSTART') current.dtStart = val;
    else if (key === 'SUMMARY') current.summary = unescapeIcsValue(val);
    else if (key === 'DESCRIPTION') current.description = unescapeIcsValue(val);
    else if (key === 'LOCATION') current.location = unescapeIcsValue(val);
    else if (key === 'URL') current.url = val;
  }

  return events;
}

const CLUB_ALIAS_PATTERNS = [
  { clubId: 'club-ai', pattern: /\b(artificial intelligence|ai club)\b/i },
  { clubId: 'club-msa', pattern: /\b(muslim student|msa)\b/i },
  { clubId: 'club-creative-writing', pattern: /\b(creative writing|literary arts|literacy arts|laps)\b/i },
  { clubId: 'club-hian', pattern: /\b(hian|health information)\b/i },
  { clubId: 'club-melo', pattern: /\b(melo|management and entrepreneur)\b/i },
  { clubId: 'club-bsu', pattern: /\b(black student union|bsu)\b/i },
  { clubId: 'club-sasu', pattern: /\b(south asian student|sasu)\b/i },
  { clubId: 'club-jsu', pattern: /\b(jewish student|jsu)\b/i },
  { clubId: 'club-delta-alpha-pi', pattern: /\b(delta alpha pi|dapi)\b/i },
  { clubId: 'club-sigma-beta-delta', pattern: /\b(sigma beta delta)\b/i },
  { clubId: 'club-disability-access', pattern: /\b(disability and access)\b/i },
  { clubId: 'club-film-tv', pattern: /\b(film\s*&?\s*television|film club)\b/i },
  { clubId: 'club-psychology', pattern: /\b(psychology club)\b/i },
  { clubId: 'club-photography', pattern: /\b(photography club)\b/i },
  { clubId: 'club-stock-market', pattern: /\b(stock market|investors club)\b/i },
  { clubId: 'club-makeup-beauty', pattern: /\b(makeup|beauty club)\b/i },
  { clubId: 'club-animal-advocacy', pattern: /\b(animal advocacy)\b/i },
  { clubId: 'club-mental-health', pattern: /\b(mental health)\b/i },
  { clubId: 'club-museum-studies', pattern: /\b(museum studies)\b/i },
  { clubId: 'club-youth-studies', pattern: /\b(youth studies)\b/i },
  { clubId: 'club-women-stem', pattern: /\b(women in stem)\b/i },
  { clubId: 'club-svo', pattern: /\b(student veterans|veterans organization)\b/i },
  { clubId: 'club-shrm', pattern: /\b(shrm)\b/i },
  { clubId: 'club-anime', pattern: /\b(anime club)\b/i },
  { clubId: 'club-book', pattern: /\b(book club)\b/i },
  { clubId: 'club-green', pattern: /\b(green club)\b/i },
  { clubId: 'club-parent', pattern: /\b(parent club)\b/i },
  { clubId: 'club-neurodiversity', pattern: /\b(neurodiversity)\b/i },
  { clubId: 'club-latinx', pattern: /\b(latinx)\b/i },
  { clubId: 'club-christian-fellowship', pattern: /\b(christian fellowship)\b/i },
  { clubId: 'club-arts-crafts', pattern: /\b(arts and crafts)\b/i },
  { clubId: 'club-retail-therapy', pattern: /\b(retail therapy)\b/i },
  { clubId: 'club-social-impact', pattern: /\b(social impact)\b/i },
  { clubId: 'club-study-lounge', pattern: /\b(study lounge)\b/i },
  { clubId: 'club-human-relations-soc', pattern: /\b(human relations|sociology club)\b/i },
];

export function matchClubForEvent(summary, clubs) {
  const lower = (summary || '').toLowerCase();
  for (const club of clubs) {
    if (lower.includes(club.name.toLowerCase())) return club;
  }
  for (const alias of CLUB_ALIAS_PATTERNS) {
    if (alias.pattern.test(summary || '')) {
      const found = clubs.find((c) => c.clubId === alias.clubId);
      if (found) return found;
    }
  }
  return null;
}

export function extractZoomUrl(...candidates) {
  for (const text of candidates) {
    if (!text) continue;
    const match = String(text).match(/https?:\/\/(?:[a-z0-9-]+\.)?zoom\.us\/(?:j|my|meeting\/register)\/[^\s<>"'\\]+/i);
    if (match) return match[0].replace(/[.,;)]+$/, "");
  }
  return undefined;
}

function normalizeUrl(url = '') {
  return url.trim().replace(/\/+$/, '').toLowerCase();
}

export function extractArrayLiteral(source, exportName) {
  const marker = `export const ${exportName}`;
  const startIdx = source.indexOf(marker);
  if (startIdx === -1) throw new Error(`Could not find ${exportName}`);
  const eqIdx = source.indexOf('=', startIdx);
  const arrStart = source.indexOf('[', eqIdx);
  let depth = 0;
  let inString = false;
  let stringChar = '';
  let escaped = false;

  for (let i = arrStart; i < source.length; i++) {
    const ch = source[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === stringChar) inString = false;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      inString = true;
      stringChar = ch;
      continue;
    }
    if (ch === '[') depth++;
    else if (ch === ']') {
      depth--;
      if (depth === 0) {
        return { start: arrStart, end: i + 1, data: JSON.parse(source.slice(arrStart, i + 1)) };
      }
    }
  }
  throw new Error(`Could not parse array literal for ${exportName}`);
}

export function mergeOpenLabEvents({ icsText, clubs, existingEvents, todayDate }) {
  const parsed = parseOpenLabIcs(icsText);
  const existingUrls = new Set(existingEvents.map((e) => normalizeUrl(e.url)).filter(Boolean));
  const existingKeys = new Set(
    existingEvents.map((e) => `${e.clubId}|${e.date}|${(e.time || '').toUpperCase()}`)
  );

  const added = [];
  let nextIdx = existingEvents.length + 1;

  for (const raw of parsed) {
    if (!raw.dtStart || !raw.summary) continue;
    const dt = formatCampusDateAndTime(raw.dtStart);
    if (!dt || dt.date < todayDate) continue;

    const club = matchClubForEvent(raw.summary, clubs);
    if (!club) continue;

    const normUrl = normalizeUrl(raw.url || '');
    const key = `${club.clubId}|${dt.date}|${dt.time.toUpperCase()}`;
    if ((normUrl && existingUrls.has(normUrl)) || existingKeys.has(key)) {
      continue;
    }

    const isInPerson = /manhattan|119\s*w\.?\s*31|room\s*\d|campus/i.test(raw.location || raw.description || '');
    const isHybrid = /hybrid/i.test(raw.summary + ' ' + (raw.description || ''));
    const format = isHybrid ? 'Hybrid' : isInPerson ? 'In-Person' : 'Virtual';
    const location =
      raw.location ||
      (format === 'Virtual' ? 'Zoom (Virtual)' : 'CUNY SPS Manhattan Campus');

    const zoomUrl = extractZoomUrl(raw.location, raw.description, raw.url);

    const descClean = (raw.description || `${club.name} campus event listed on CUNY SPS OpenLab.`)
      .replace(/https?:\/\/\S+/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 220);

    const newEvent = {
      clubId: club.clubId,
      clubName: club.name,
      title: raw.summary,
      description: descClean || `${club.name} event hosted on CUNY SPS OpenLab.`,
      date: dt.date,
      time: dt.time,
      format,
      location,
      url: raw.url || 'https://openlab.sps.cuny.edu/groups/cuny-sps-student-life/events/',
      ...(zoomUrl ? { zoomUrl } : {}),
      eventId: `evt-${club.clubId.replace(/^club-/, '')}-${dt.date.replace(/-/g, '')}-${nextIdx++}`,
    };

    added.push(newEvent);
    if (normUrl) existingUrls.add(normUrl);
    existingKeys.add(key);
  }

  if (added.length === 0) {
    return { added: [], merged: existingEvents };
  }

  const merged = [...existingEvents, ...added].sort((a, b) => a.date.localeCompare(b.date));
  return { added, merged };
}

async function main() {
  const args = process.argv.slice(2);
  const fileFlagIdx = args.indexOf('--file');
  const dryRun = args.includes('--dry-run');

  let icsText;
  if (fileFlagIdx !== -1 && args[fileFlagIdx + 1]) {
    icsText = fs.readFileSync(args[fileFlagIdx + 1], 'utf8');
  } else {
    const res = await fetch(DEFAULT_ICAL_URL, {
      headers: { 'User-Agent': 'CUNY-SPS-Club-Social-Hub-Sync/1.0' },
    });
    if (!res.ok) {
      throw new Error(`Failed to fetch OpenLab iCal feed: HTTP ${res.status}`);
    }
    icsText = await res.text();
  }

  const source = fs.readFileSync(DATA_FILE, 'utf8');
  const clubsBlock = extractArrayLiteral(source, 'CLUBS_DATA');
  const eventsBlock = extractArrayLiteral(source, 'EVENTS_DATA');

  const todayDate = new Intl.DateTimeFormat('en-CA', {
    timeZone: CAMPUS_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

  const { added, merged } = mergeOpenLabEvents({
    icsText,
    clubs: clubsBlock.data,
    existingEvents: eventsBlock.data,
    todayDate,
  });

  if (added.length === 0) {
    console.log('[OpenLab iCal Sync] No new upcoming club events found.');
    return;
  }

  console.log(`[OpenLab iCal Sync] Found ${added.length} new upcoming event(s):`);
  for (const ev of added) {
    console.log(`  + ${ev.date} ${ev.time} | ${ev.clubName} | ${ev.title}`);
  }

  if (!dryRun) {
    const updatedSource =
      source.slice(0, eventsBlock.start) +
      JSON.stringify(merged, null, 2) +
      source.slice(eventsBlock.end);
    fs.writeFileSync(DATA_FILE, updatedSource, 'utf8');
    console.log(`[OpenLab iCal Sync] Updated ${path.relative(ROOT_DIR, DATA_FILE)}`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error('[OpenLab iCal Sync] Error:', err);
    process.exit(1);
  });
}
