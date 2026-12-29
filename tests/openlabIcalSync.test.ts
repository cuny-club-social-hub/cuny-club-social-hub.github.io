import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseOpenLabIcs,
  formatCampusDateAndTime,
  mergeOpenLabEvents,
  extractZoomUrl,
} from '../scripts/sync-openlab-ical.mjs';
import { CLUBS_DATA, EVENTS_DATA } from '../src/data/clubDiscoveryData';

test('OpenLab iCal Sync: unfolds lines and converts UTC DTSTART to New York EST/EDT', () => {
  const sampleIcs = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'BEGIN:VEVENT',
    'UID:test-winter-1@openlab',
    'DTSTART:20261220T230000Z',
    'SUMMARY: Artificial Intelligence Club Meeting',
    'DESCRIPTION: Hands-on workshop\\, open to all',
    '  students.',
    'URL;VALUE=URI:https://openlab.sps.cuny.edu/events/event/ai-club-dec20/',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'UID:test-spring-1@openlab',
    'DTSTART:20270415T230000Z',
    'SUMMARY: Muslim Student Association (MSA) Spring Social',
    'DESCRIPTION: Community gathering',
    'URL;VALUE=URI:https://openlab.sps.cuny.edu/events/event/msa-spring-social/',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const parsed = parseOpenLabIcs(sampleIcs);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].description, 'Hands-on workshop, open to all students.');

  // Dec 20 23:00Z (OpenLab fixed UTC-4 export) = 7:00 PM EST
  assert.deepEqual(formatCampusDateAndTime('20261220T230000Z'), {
    date: '2026-12-20',
    time: '7:00 PM',
  });
  // Dec 17 22:00Z (Stock Market Club on OpenLab) = 6:00 PM EST
  assert.deepEqual(formatCampusDateAndTime('20261217T220000Z'), {
    date: '2026-12-17',
    time: '6:00 PM',
  });
  // Apr 15 23:00Z = 7:00 PM EDT
  assert.deepEqual(formatCampusDateAndTime('20270415T230000Z'), {
    date: '2027-04-15',
    time: '7:00 PM',
  });

  const { added } = mergeOpenLabEvents({
    icsText: sampleIcs,
    clubs: CLUBS_DATA,
    existingEvents: EVENTS_DATA,
    todayDate: '2026-12-08',
  });

  assert.equal(added.length, 2);
  assert.equal(added[0].clubId, 'club-ai');
  assert.equal(added[1].clubId, 'club-msa');

  // Re-running with the merged list must deduplicate cleanly (0 added)
  const secondPass = mergeOpenLabEvents({
    icsText: sampleIcs,
    clubs: CLUBS_DATA,
    existingEvents: [...EVENTS_DATA, ...added],
    todayDate: '2026-12-08',
  });
  assert.equal(secondPass.added.length, 0);
});


test('OpenLab iCal Sync: extracts native Zoom meeting URLs before cleaning descriptions', () => {
  assert.equal(
    extractZoomUrl('Join us at https://cuny.zoom.us/j/89123456789?pwd=abc123.'),
    'https://cuny.zoom.us/j/89123456789?pwd=abc123'
  );

  const zoomIcs = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'BEGIN:VEVENT',
    'UID:test-zoom-1@openlab',
    'DTSTART:20270501T220000Z',
    'SUMMARY: Artificial Intelligence Club Zoom Workshop',
    'DESCRIPTION: Hands-on demo. Join on Zoom: https://cuny.zoom.us/j/98765432100',
    'URL;VALUE=URI:https://openlab.sps.cuny.edu/events/event/ai-zoom-workshop/',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const { added } = mergeOpenLabEvents({
    icsText: zoomIcs,
    clubs: CLUBS_DATA,
    existingEvents: EVENTS_DATA,
    todayDate: '2027-04-01',
  });

  assert.equal(added.length, 1);
  assert.equal(added[0].zoomUrl, 'https://cuny.zoom.us/j/98765432100');
  assert.ok(!added[0].description.includes('https://'));
});
