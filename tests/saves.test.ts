import { test } from 'node:test';
import assert from 'node:assert/strict';
import { changedKeys, conflicts, crewWithoutRole, isTransientServerError, mergeCrew, restoreDraft, sameCrew, sheetProblem, withCompanions } from '../src/features/saves';

const c = (personnel: string, ...roles: string[]) => ({ personnel, roles, status: 'Assigned' });

test('ang binago lang ang ipinapadala', () => {
  assert.deepEqual(changedKeys({ title: 'A', venue: 'X', remarks: '' }, { title: 'A ', venue: 'Y', remarks: '' }), ['venue']);
  assert.deepEqual(withCompanions(['delivery']), ['delivery', 'dateDelivered']);
});

test('may ibang nagbago ng parehong field', () => {
  const opened = { venue: 'X', approvalStatus: 'For Endorsement' };
  assert.deepEqual(conflicts(opened, { ...opened, venue: 'Mine' }, { venue: 'Theirs', approvalStatus: 'For Approval' }), ['venue']);
  assert.deepEqual(conflicts(opened, { ...opened, venue: 'Mine' }, { venue: 'X', approvalStatus: 'For Approval' }), []);
  assert.deepEqual(conflicts(opened, { ...opened, venue: 'Same' }, { venue: 'Same', approvalStatus: 'x' }), []);
});

test('ang lumang draft ay hindi nagpapabalik ng status o venue', () => {
  const now = { approvalStatus: 'For Approval', venue: 'Bagong Hall', remarks: '' };
  const base = { approvalStatus: 'For Endorsement', venue: 'Lumang Hall', remarks: '' };
  assert.deepEqual(restoreDraft(now, { ...base, remarks: 'half-typed' }, base), { ...now, remarks: 'half-typed' });
  assert.deepEqual(restoreDraft(now, { ...base, remarks: 'half-typed' }, null), { ...now, remarks: 'half-typed' });
});

test('hindi nabubura ang crew na inilagay ng iba', () => {
  const opened = [c('Marx', 'Coordinator')];
  const mine = [c('Marx', 'Coordinator'), c('Aaron', 'Photographer')];
  const latest = [c('Marx', 'Coordinator'), c('Reiner', 'Camera Operator')];
  assert.deepEqual(mergeCrew(opened, mine, latest).map((x) => x.personnel).sort(), ['Aaron', 'Marx', 'Reiner']);
  // inalis ko si Marx: wala na siya kahit nasa sheet pa
  assert.deepEqual(mergeCrew(opened, [], latest).map((x) => x.personnel), ['Reiner']);
  // inalis siya ng iba habang hindi ko ginalaw: wala na rin
  assert.deepEqual(mergeCrew(opened, opened, []).map((x) => x.personnel), []);
  assert.ok(sameCrew([c('Pat', 'Editor', 'Photographer')], [c('pat', 'Photographer', 'Editor')]));
  assert.deepEqual(crewWithoutRole([c('Wendel'), c('Pat', 'Editor')]), ['Wendel']);
});

test('abala ang Google: inuulit, hindi itinatapon', () => {
  assert.ok(isTransientServerError('Exception: Lock timeout: another process was holding the lock for too long.'));
  assert.ok(isTransientServerError("We're sorry, a server error occurred. Please wait a bit and try again."));
  assert.ok(!isTransientServerError('A reason is required when the status is Declined.'));
});

test('ang error ng sheet ay hindi nagpapawala ng mga event sa screen', () => {
  assert.match(sheetProblem({ ok: false, error: 'Service invoked too many times' }, 150), /too many times/);
  assert.match(sheetProblem({ events: [] }, 150), /incomplete/);
  assert.match(sheetProblem({ events: [], production: [] }, 150, 1), /came back empty/);
  assert.equal(sheetProblem({ events: [], production: [] }, 150, 2), '');
  assert.equal(sheetProblem({ events: [{}], production: [] }, 150), '');
});
