import { test } from 'node:test';
import assert from 'node:assert/strict';
import { monthlyReport, monthsCounted, previousYear, startYear, sum, yearsWith, type AccRow } from '../src/features/accomplishments';

const d = (s: string) => new Date(`${s}T00:00:00`);
const r = (date: string, o: Partial<AccRow> = {}): AccRow => ({ date: d(date), remarks: '', delivered: false, services: ['Photo Coverage'], approval: 'approved', ...o });
const rows = [
  r('2026-03-01', { delivered: true }), r('2026-03-09', { delivered: true, services: ['Photo Coverage', 'Video Coverage'] }),
  r('2026-03-11', { approval: 'declined' }), r('2026-04-02', { approval: 'cancelled' }), r('2026-04-05', { approval: 'rescheduled' }),
  r('2026-12-07', { approval: 'for-approval' }), r('2026-12-09'), r('2026-12-11', { approval: 'for-endorsement' }),
];

test('bawat request ay may isang kinalabasan lang, kaya nagta-tally ang bawat buwan', () => {
  const m = monthlyReport(rows, 2026);
  for (let i = 0; i < 12; i++) assert.equal(m.requests[i], m.served[i] + m.declined[i] + m.excluded[i] + m.open[i], `buwan ${i + 1}`);
  assert.equal(sum(m.requests), rows.length);
  assert.equal(sum(m.open), 3);
  assert.equal(sum(m.delivered), Object.values(m.lines).reduce((a, xs) => a + sum(xs), 0));
});

test('Enero 1, 2027: ang 2026 pa rin ang bubungad, buong labindalawang buwan', () => {
  const now = d('2027-01-01');
  const dates = rows.map((x) => x.date);
  assert.equal(startYear(dates, now), 2026);
  assert.equal(monthsCounted(2026, now, false), 12);
  assert.deepEqual(yearsWith(dates, now), [2027, 2026]);
  // pagdating ng unang record ng 2027, 2027 na
  assert.equal(startYear([...dates, d('2027-01-01')], now), 2027);
  // ang event sa susunod na taon ay hindi nagpapalit ng taon ng ulat
  assert.equal(startYear([...dates, d('2028-02-01')], now), 2026);
});

test('kasalukuyang taon: hanggang sa nakaraang buwan, maliban kung isasama ang ngayon', () => {
  assert.equal(monthsCounted(2026, d('2026-10-15'), false), 9);
  assert.equal(monthsCounted(2026, d('2026-10-15'), true), 10);
  assert.equal(monthsCounted(2027, d('2027-01-15'), false), 1);
});

test('naunang taon: opisyal na bilang ng 2025; ang 2026 ay mula sa records', () => {
  assert.equal(sum(previousYear(rows, 2026)!), 254);
  assert.equal(sum(previousYear(rows, 2027)!), sum(monthlyReport(rows, 2026).delivered));
  assert.equal(previousYear(rows, 2031), null);
});
