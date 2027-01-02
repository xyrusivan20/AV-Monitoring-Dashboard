import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compare, findSame, gapDays, plainTitle, prepare, samePairs, type Rec } from '../src/features/dedupe.ts';

const d = (s: string) => new Date(`${s}T00:00:00`);
let n = 0;
const rec = (title: string, client: string, start: string, o: Partial<Rec> = {}): Rec => ({
  id: `E${++n}`, title, client, start: start ? d(start) : null, refs: [], ...o,
});
const hit = (a: Rec, b: Rec) => compare(prepare(a), prepare(b));

test('bold na Unicode at tuldik: pareho ang anyo ng karaniwang titik', () => {
  assert.equal(plainTitle('𝗖𝗹𝗶𝗰𝗸, 𝗟𝗲𝗮𝗿𝗻'), 'click learn');
  assert.equal(plainTitle('Araw ng Niño'), 'araw ng nino');
});

test('parehong ref ng form = iisang record, kahit iba ang pamagat at petsa', () => {
  const a = rec('Forum', 'Office A', '2026-03-01', { refs: ['REQ-1'] });
  const b = rec('Iba ang pamagat', 'Office B', '2026-09-01', { refs: ['REQ-1'] });
  assert.equal(hit(a, b)?.level, 'same');
});

test('parehong pamagat at petsa = iisang record', () => {
  assert.equal(hit(rec('Ocean Talk', 'Office A', '2026-03-01'), rec('OCEAN  TALK!', 'Office A', '2026-03-01'))?.level, 'same');
  assert.equal(hit(rec('Ocean Talk', 'DOST-STII', '2026-03-01'), rec('Ocean Talk', 'STII', '2026-03-01'))?.level, 'same');
  assert.equal(hit(rec('Ocean Talk', 'Office A', '2026-03-01'), rec('Ocean Talk', '', '2026-03-01'))?.level, 'same');
});

test('parehong pamagat at petsa pero magkaibang opisina: itatanong, hindi haharangin', () => {
  const h = hit(rec('RSTW', 'DOST Region VII', '2026-07-12'), rec('RSTW', 'DOST Region VIII', '2026-07-12'));
  assert.equal(h?.level, 'likely');
});

test('mahabang pangalan at rehiyon, sa tulong ng alias', () => {
  const alias = (s: string) =>
    ` ${plainTitle(s)} `
      .replace(' regional science technology and innovation week ', ' rstw ')
      .replace(/ (region vii|central visayas) /, ' reg7 ')
      .replace(/ (region viii|eastern visayas) /, ' reg8 ')
      .trim();
  const go = (a: Rec, b: Rec) => compare(prepare(a, alias), prepare(b, alias));
  const a = rec('RSTW - DOST Region VII', 'DOST Region VII', '2026-07-12');
  assert.equal(go(a, rec('2026 Regional Science, Technology, and Innovation Week', 'DOST- Central Visayas', '2026-07-13'))?.level, 'likely');
  assert.equal(go(a, rec('RSTW - DOST Region VIII', 'DOST Region VIII', '2026-07-13')), null);
  assert.equal(go(rec('R-Scene 2026', 'DOST Region VIII', '2026-10-05'), rec('2026 RSCENE/ e Turo', 'DOST- Eastern Visayas', '2026-10-06', { end: d('2026-10-08') }))?.level, 'likely');
});

test('parehong pamagat, mali ng isang linggo ang petsa = malamang iisa', () => {
  const h = hit(rec('Gender Planning Workshop for 2027', 'Office A', '2026-09-07'), rec('Gender Planning Workshop for 2027', 'Office A', '2026-09-15', { end: d('2026-09-17') }));
  assert.equal(h?.level, 'likely');
  assert.match(h!.why, /8 days apart/);
});

test('may dagdag na "Seminar titled" at naka-bold = malamang iisa', () => {
  const h = hit(rec('Look, Listen, Try: Kitchen Science for Families', 'DOST-STII', '2026-10-19'), rec('Office A Hybrid Seminar Series “𝗟𝗼𝗼𝗸, 𝗟𝗶𝘀𝘁𝗲𝗻, 𝗧𝗿𝘆: 𝗞𝗶𝘁𝗰𝗵𝗲𝗻 𝗦𝗰𝗶𝗲𝗻𝗰𝗲 𝗳𝗼𝗿 𝗙𝗮𝗺𝗶𝗹𝗶𝗲𝘀”', 'DOST-STII', '2026-10-12'));
  assert.equal(h?.level, 'likely');
});

test('baligtad ang ayos ng salita = malamang iisa', () => {
  assert.equal(hit(rec('NSTW 2026 Teaser', 'DOST-STII', '2026-10-15'), rec('Teaser for the 2026 NSTW', 'DOST-STII', '2026-10-17'))?.level, 'likely');
  assert.equal(hit(rec('ABC Oathtaking', 'DOST-NAST', '2026-11-19'), rec('13th ABC Oathtaking Ceremony', 'NAST-PHL', '2026-11-19'))?.level, 'likely');
  assert.equal(hit(rec('XYZ MOU Signing @ Main', 'DOST-STII', '2026-01-19'), rec('XYZ MOA Signing - Green Hour', 'DOST-STII', '2026-01-20'))?.level, 'likely');
  assert.equal(hit(rec('R-Scene 2026', 'Office A', '2026-10-05'), rec('2026 RSCENE / e-Turo', 'Office A', '2026-10-06'))?.level, 'likely');
});

test('dalawang AVP na malayo ang petsa: production lang ang maluwag', () => {
  const a = rec('Bughaw Festival 2026', 'DOST-STII', '2026-10-17', { production: true });
  const b = rec('Official AVP of the 2026 Bughaw Festival', 'DOST-STII', '2026-12-14', { production: true });
  assert.equal(hit(a, b)?.level, 'likely');
  assert.equal(hit({ ...a, production: false }, b), null);
});

test('magkaibang event: hindi dapat mapagkamalan', () => {
  const no: [Rec, Rec][] = [
    [rec('Draft IRR Public Consultations (Visayas Leg)', 'Office A', '2026-01-11'), rec('Draft IRR Public Consultations (Mindanao Leg)', 'Office A', '2026-01-19')],
    [rec('RSTW - DOST Region VII', 'DOST Region VII', '2026-07-12'), rec('RSTW - DOST Region VIII', 'DOST Region VIII', '2026-07-15')],
    [rec('Science Fair Day 1', 'Office A', '2026-07-12'), rec('Science Fair Day 2', 'Office A', '2026-07-13')],
    [rec('Book Launch', 'Office A', '2026-07-12'), rec('Product Launch', 'Office A', '2026-07-12')],
    [rec('Asec Cruz Video Shoot for ORBIT', 'DOST-STII', '2026-09-09'), rec('STARLIGHT Shoot for Asec Cruz', 'DOST-STII', '2026-09-09')],
    [rec('Press Conference on Taal', 'Office A', '2026-07-12'), rec('Press Conference on Mayon', 'Office A', '2026-07-12')],
    [rec('Management Review', 'Office A', '2026-01-10'), rec('Management Review', 'Office A', '2026-07-10')],
  ];
  no.forEach(([a, b]) => assert.equal(hit(a, b), null, `${a.title} <> ${b.title}`));
});

test('pagitan ng petsa: nagsasapawan = 0; ang maling End date ay hindi pinapansin', () => {
  assert.equal(gapDays(rec('a', '', '2026-09-10', { end: d('2026-09-14') }), rec('b', '', '2026-09-12')), 0);
  assert.equal(gapDays(rec('a', '', '2026-09-08', { end: d('2026-11-10') }), rec('b', '', '2026-10-08')), 30);
});

test('findSame: ang sigurado ang inuuna', () => {
  const list = [rec('Ocean Talk Series', 'Office A', '2026-03-02'), rec('Ocean Talk', 'Office A', '2026-03-01')].map((r) => prepare(r));
  const f = findSame(list, prepare(rec('Ocean Talk', 'Office A', '2026-03-01', { id: 'new' } as Partial<Rec>)));
  assert.equal(f?.hit.level, 'same');
  assert.equal(f?.rec.title, 'Ocean Talk');
});

test('samePairs: bawat pares, isang beses', () => {
  const list = [
    rec('Ocean Talk', 'Office A', '2026-03-01', { refs: ['REQ-9'] }),
    rec('Talk about the ocean', 'Office A', '2026-06-01', { refs: ['REQ-9'] }),
    rec('Robotics Cup', 'Office B', '2026-03-01'),
  ].map((r) => prepare(r));
  assert.equal(samePairs(list).length, 1);
});
