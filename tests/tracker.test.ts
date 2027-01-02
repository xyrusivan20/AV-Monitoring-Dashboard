import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countHolders, plainLog, sortTrack, trackForm, trackRow, type TrackInput } from '../src/features/tracker';

const d = (s: string) => new Date(`${s}T00:00:00`);
const today = d('2027-01-08');
const days = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / 864e5);
const names = { srs: "Ma'am Lotus", dc: 'the Division Chief', team: 'Marx (SRS II)' };
const base: TrackInput = {
  id: 'EVT-2027-0001', title: 'Forum', client: 'Office A', venue: 'PICC', services: ['Photo Coverage'], status: 'for-endorsement',
  eventDate: d('2027-01-20'), endDate: null, requested: d('2027-01-03'), endorsedBy: '', endorsedOn: null, approvedBy: '', approvedOn: null,
  delivered: false, deliveredOn: null, shot: false, closed: false, nextStep: 'Coordination', overdue: false, crew: [], reason: '', declinedBy: '',
  history: ['2027-01-03 09:00 · created · Marx', '2027-01-04 10:00 · for endorsement · Marx · from the dashboard, was "For Evaluation"'],
};
const row = (o: Partial<TrackInput> = {}) => trackRow({ ...base, ...o }, today, days, names);

test('nasaan na ang request, sino ang may hawak, gaano na katagal', () => {
  const r = row();
  assert.equal(r.holder, 'srs');
  assert.equal(r.waited, 4);
  assert.match(r.line, /With Ma'am Lotus for endorsement/);
  assert.deepEqual(r.steps.map((s) => s.state), ['done', 'done', 'now', 'next', 'next', 'next']);
  const a = row({ status: 'for-approval', endorsedBy: 'x', endorsedOn: d('2027-01-07') });
  assert.equal(a.holder, 'dc');
  assert.equal(a.waited, 1);
  const w = row({ status: 'approved', endorsedBy: 'x', endorsedOn: d('2027-01-05'), approvedOn: d('2027-01-06') });
  assert.equal(w.holder, 'crew');
  assert.ok(w.flags.includes('No crew yet'));
});

test('lumaktaw kay Ma\'am Lotus: nakamarka, hindi itinatago', () => {
  const r = row({ status: 'approved', approvedOn: d('2027-01-05'), history: ['2027-01-03 09:00 · imported · Marx'] });
  assert.equal(r.skipped, true);
  assert.equal(r.steps.find((s) => s.key === 'endorsed')!.state, 'skip');
  assert.ok(r.flags.some((f) => /Did not pass through Ma'am Lotus/.test(f)));
});

test('naihatid na pero walang approval: bukas pa rin, at hindi binibilang na tapos', () => {
  const r = row({ status: 'for-approval', endorsedBy: 'x', endorsedOn: d('2026-12-01'), delivered: true, eventDate: d('2026-12-07') });
  assert.equal(r.bucket, 'waiting');
  assert.equal(r.holder, 'dc');
  assert.ok(r.flags.some((f) => /not counted as served/.test(f)));
});

test('ang bilang ng may hawak ay laging kapareho ng bilang ng bukas', () => {
  const rows = [
    row(), row({ id: '2', status: 'for-evaluation' }), row({ id: '3', status: 'approved', approvedOn: d('2027-01-05'), endorsedBy: 'x' }),
    row({ id: '4', status: 'approved', delivered: true, endorsedBy: 'x' }), row({ id: '5', status: 'declined' }), row({ id: '6', status: 'cancelled' }),
    trackForm({ ref: 'REQ-1', title: 'Bago', agency: 'B', venue: '', services: [], start: d('2027-02-01'), end: null, submitted: d('2027-01-07') }, today, days, names),
  ];
  const n = countHolders(rows);
  assert.equal(n.team + n.srs + n.dc + n.crew, n.open);
  assert.equal(n.open, rows.filter((r) => r.bucket === 'waiting' || r.bucket === 'working').length);
  assert.equal(rows.length, n.open + rows.filter((r) => r.bucket === 'done').length + rows.filter((r) => r.bucket === 'stopped').length);
  assert.equal(sortTrack(rows)[0].bucket, 'waiting');
});

test('ang kasaysayan ay nababasa ng kahit sino', () => {
  const t = (l: string) => plainLog(l).text;
  assert.equal(t('2027-01-03 09:00 · created · Marx'), 'Marx logged the request');
  assert.equal(t('2027-01-04 10:00 · for approval · Ma\'am Lotus · from the dashboard'), "Ma'am Lotus endorsed it to the Division Chief");
  assert.equal(t('2027-01-05 10:00 · edited · Pat · venue, eventDate'), 'Pat changed the venue, the event date');
  assert.equal(plainLog('2027-01-03 09:00 · created · Marx').when, '3 Jan 2027, 09:00');
});
