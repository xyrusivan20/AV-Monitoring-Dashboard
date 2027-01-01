import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkPerson, mentions, monogram, onTeam, readPeople, teamDuring, teamSize, teamSizeText, whoIs } from '../src/features/team';

const d = (s: string) => new Date(`${s}T00:00:00`);
const PEOPLE = readPeople([
  { key: 'Xyrus', fullName: 'Xyrus Ivan B. De Gracia', designation: 'AVAT IV', team: true, active: true },
  { key: 'Marx', fullName: 'Marx Lenin G. Halili', designation: 'SRS II', team: true, active: true },
  { key: 'Reiner', fullName: 'Reiner M. Zagada', team: true, active: true },
  { key: 'Pat', fullName: 'Patrick James Lee C. Alfonso', team: true, active: true },
  { key: 'Lotus', fullName: 'Ma. Lotuslei P. Dimagiba', label: "Ma'am Lotus", team: false, active: true, supervisor: true },
  { key: 'Aaron', team: true, active: true, joined: '2027-01-01' },
  { key: 'Wendel', team: true, active: true, joined: '2027-01-01' },
]);

test('ang bilang ng tao ay ayon sa petsa: 4 noong 2026, 6 ngayong 2027', () => {
  assert.equal(teamSize(PEOPLE, d('2026-10-15')), 4);
  assert.equal(teamSize(PEOPLE, d('2026-12-31')), 4);
  assert.equal(teamSize(PEOPLE, d('2027-01-01')), 6);
  assert.equal(teamSizeText(PEOPLE, [d('2026-11-01'), d('2026-12-01')]), '4');
  assert.equal(teamSizeText(PEOPLE, [d('2026-12-01'), d('2027-02-01')]), '4 to 6');
});

test('ang umalis ay binibilang hanggang sa huling araw niya', () => {
  const [p] = readPeople([{ key: 'Ben', team: 'TRUE', active: 'FALSE', joined: '2026-03-01', left: '2026-08-31' }]);
  assert.equal(onTeam(p, d('2026-02-28')), false);
  assert.equal(onTeam(p, d('2026-08-31')), true);
  assert.equal(onTeam(p, d('2026-09-01')), false);
  const [q] = readPeople([{ key: 'Cy', team: true, active: false }]);
  assert.equal(onTeam(q, d('2026-05-01')), false, 'walang petsa ng pag-alis: hindi na binibilang');
});

test('ang ulat ng 2026 ay walang Aaron at Wendel; ang ulat ng 2027 ay mayroon', () => {
  const names = (a: string, b: string) => teamDuring(PEOPLE, d(a), d(b)).map((p) => p.key).join(',');
  assert.equal(names('2026-01-01', '2026-12-31'), 'Xyrus,Marx,Reiner,Pat');
  assert.equal(names('2027-01-01', '2027-03-31'), 'Xyrus,Marx,Reiner,Pat,Aaron,Wendel');
});

test('kilala ang tao sa pangalan, email at buong pangalan', () => {
  for (const [name, key] of [
    ['Marx', 'Marx'], ['marx.halili@example.ph', 'Marx'], ['Patrick James Lee C. Alfonso', 'Pat'],
    ['patrick.alfonso@example.ph', 'Pat'], ['Pat', 'Pat'], ['lotuslei.dimagiba@example.ph', 'Lotus'],
    ['Xyrus Ivan B. De Gracia', 'Xyrus'], ['aaron', 'Aaron'], ['Division Chief', ''], ['Supervising SRS', ''], ['', ''],
    ['Ivan Reyes', ''], ['youtube@example.ph', ''],
  ]) assert.equal(whoIs(name, PEOPLE), key, name);
});

test('ang bagong "Ron" o "Patricia" ay hindi napagkakamalang si Aaron o si Pat', () => {
  const more = [...PEOPLE, ...readPeople([{ key: 'Ron', fullName: 'Ronaldo Cruz' }, { key: 'Trish', fullName: 'Patricia Santos' }])];
  assert.equal(whoIs('Aaron', more), 'Aaron');
  assert.equal(whoIs('Ron', more), 'Ron');
  assert.equal(whoIs('Patricia Santos', more), 'Trish');
  assert.equal(mentions('Aaron', 'Ron', more), false);
  assert.equal(mentions('Patricia', 'Pat', more), false);
});

test('dalawang magkapareho ng unang pangalan: hindi nanghuhula', () => {
  const two = readPeople([{ key: 'JP', fullName: 'Juan Paulo Cruz' }, { key: 'JM', fullName: 'Juan Miguel Santos' }]);
  assert.equal(whoIs('Juan', two), '');
  assert.equal(whoIs('Juan Miguel Santos', two), 'JM');
  assert.equal(mentions('Juan', 'JP', two), false);
});

test('mga pangalan sa lumang column ng DMC', () => {
  assert.equal(mentions('Xyrus, Patrick', 'Pat', PEOPLE), true);
  assert.equal(mentions('XYRUS/MARX', 'Marx', PEOPLE), true);
  assert.equal(mentions('Reiner & Pat', 'Xyrus', PEOPLE), false);
});

test('initials: isang letra, dalawa kapag may kapareho', () => {
  const all = ['Xyrus', 'Marx', 'Reiner', 'Pat', 'Aaron', 'Wendel'];
  assert.deepEqual(all.map((n) => monogram(n, all)), ['X', 'M', 'R', 'P', 'A', 'W']);
  const more = [...all, 'Resty'];
  assert.equal(monogram('Reiner', more), 'Re');
  assert.equal(monogram('Resty', more), 'Re');
  assert.equal(monogram('Marx', more), 'M');
});

test('form ng bagong tao: bawal ang doble, kulang na email at maling pangalan', () => {
  const have = [{ key: 'Marx', email: 'marx@x.ph', active: true }, { key: 'Ben', email: '', active: false }];
  const f = { key: 'Aaron', fullName: '', designation: '', joined: '2027-01-01', email: '', access: 'none' as const };
  assert.deepEqual(checkPerson(f, have, true), {});
  assert.match(checkPerson({ ...f, key: 'marx' }, have, true).key!, /already on the list/);
  assert.match(checkPerson({ ...f, key: 'Ben' }, have, true).key!, /Add back/);
  assert.match(checkPerson({ ...f, key: 'Team' }, have, true).key!, /used by the system/);
  assert.match(checkPerson({ ...f, key: '=A1' }, have, true).key!, /Letters only/);
  assert.match(checkPerson({ ...f, access: 'staff' }, have, true).email!, /Add the email/);
  assert.match(checkPerson({ ...f, access: 'staff', email: 'aaron@' }, have, true).email!, /does not look like/);
  assert.match(checkPerson({ ...f, access: 'staff', email: 'MARX@x.ph' }, have, true).email!, /already Marx/);
  assert.deepEqual(checkPerson({ ...f, key: 'Marx', access: 'admin', email: 'marx@x.ph' }, have, false), {});
  assert.equal(checkPerson({ ...f, key: 'Peña' }, have, true).key, undefined);
});
