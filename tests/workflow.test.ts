import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  canMove, formMode, handOf, importStop, isPastRecord, lastMoveDay, movesFor, skippedEndorsement, statusOptions, whoDeclined, type Status,
} from '../src/features/workflow';

const d = (s: string) => new Date(`${s}T00:00:00`);
const today = d('2027-01-01');

test('walang makakarating sa Approved nang hindi dumadaan kay Ma\'am Lotus', () => {
  const ALL: Status[] = ['for-evaluation', 'for-endorsement', 'for-approval', 'approved', 'declined', 'rescheduled', 'cancelled'];
  // Ang tanging makakapag-Approve ay ang DC, mula lang sa "for-approval"…
  for (const hand of ['evaluator', 'srs', 'dc', 'none'] as const)
    for (const from of ['new', ...ALL] as const)
      if (from !== 'approved' && canMove(hand, from, 'approved')) assert.deepEqual([hand, from], ['dc', 'for-approval']);
  // …at ang tanging makakapagdala sa "for-approval" ay ang SRS mula sa "for-endorsement", o ang DC na muling nagbubukas ng tinanggihan niya.
  for (const hand of ['evaluator', 'srs', 'dc', 'none'] as const)
    for (const from of ['new', ...ALL] as const)
      if (from !== 'for-approval' && canMove(hand, from, 'for-approval'))
        assert.ok((hand === 'srs' && from === 'for-endorsement') || (hand === 'dc' && from === 'declined'), `${hand} ${from}`);
});

test('ang "Approved" sa online form ay OK lang ng SRS II: paparating → endorsement', () => {
  assert.equal(formMode('Approved', d('2027-01-20'), today), 'endorse');
  assert.equal(formMode('Ongoing', d('2027-01-20'), today), 'endorse');
  assert.equal(formMode('', d('2027-01-20'), today), 'triage');
  assert.equal(formMode('Disapproved', d('2027-01-20'), today), 'triage');
  assert.equal(formMode('Approved', d('2027-01-01'), today), 'endorse', 'ang event ngayong araw ay hindi pa tapos');
  assert.equal(formMode('Approved', null, today), 'endorse', 'walang petsa: hindi ituturing na tapos');
  assert.equal(formMode('Approved', d('2026-12-20'), today), 'done');
  assert.equal(formMode('Disapproved', d('2026-12-20'), today), 'declined');
  assert.equal(formMode('Cancelled', d('2027-02-20'), today), 'cancelled');
});

test('ang import ay para sa tapos na', () => {
  assert.match(importStop('approved', d('2027-02-01'), today), /approval chain/);
  assert.match(importStop('for-approval', d('2026-02-01'), today), /New request/);
  assert.equal(importStop('approved', d('2026-12-31'), today), '');
  assert.equal(importStop('for-evaluation', d('2027-02-01'), today), '');
});

test('mga button ng bawat papel', () => {
  const labels = (role: string, ev: boolean, st: Status) => movesFor(handOf(role, ev), st, "Ma'am Lotus").map((m) => m.label);
  assert.equal(labels('admin', true, 'for-evaluation')[0], "Send to Ma'am Lotus");
  assert.deepEqual(labels('srs', false, 'for-endorsement').slice(0, 3), ['Endorse to the Division Chief', 'Return to the AV team', 'Decline']);
  assert.deepEqual(labels('dc', false, 'for-approval').slice(0, 3), ['Approve', 'Decline', "Return to Ma'am Lotus"]);
  assert.deepEqual(labels('dc', false, 'for-endorsement'), []);
  assert.deepEqual(labels('admin', true, 'for-endorsement'), []);
  assert.deepEqual(statusOptions('evaluator', 'for-evaluation'), ['for-evaluation', 'for-endorsement', 'rescheduled', 'cancelled']);
  // May dahilan dapat ang bawat hindi itinuloy.
  assert.ok(movesFor('srs', 'for-endorsement').filter((m) => m.kind === 'stop' || m.kind === 'client').every((m) => m.needsReason));
});

const rec = (o = {}) => ({ status: 'approved' as Status, endorsedBy: '', endorsedOn: null, approvedBy: '', eventEnd: d('2027-01-20'), history: ['2026-12-20 10:00 · created · Marx'], ...o });

test('sino ang lumaktaw sa endorsement', () => {
  assert.equal(skippedEndorsement(rec()), true);
  assert.equal(skippedEndorsement(rec({ endorsedBy: 'Supervising SRS' })), false);
  assert.equal(skippedEndorsement(rec({ status: 'for-endorsement' })), false);
  // naitala matapos ang event: hindi lumaktaw
  assert.equal(isPastRecord(rec({ eventEnd: d('2026-12-01') })), true);
  assert.equal(skippedEndorsement(rec({ eventEnd: d('2026-12-01') })), false);
});

test('sino ang tumanggi, at kailan huling lumipat', () => {
  const srs = (w: string) => /lotus|supervising/i.test(w);
  const h = ['2026-12-01 13:00 · created · Marx', '2026-12-02 09:00 · for endorsement · Marx · from the dashboard', '2026-12-03 13:28 · declined · lotuslei@x.ph · Walang tao'];
  assert.equal(whoDeclined(rec({ status: 'declined', history: h }), srs), 'srs');
  assert.equal(lastMoveDay(h), '2026-12-03');
  assert.equal(lastMoveDay([...h, '2026-12-10 09:00 · edited · Marx · venue']), '2026-12-03', 'ang simpleng edit ay hindi paglipat');
});
