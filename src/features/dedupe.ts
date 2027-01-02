/**
 * ISANG EVENT, ISANG RECORD.
 *
 * v7.5: bakit ito hinigpitan. Ang dating tuntunin ay "halos parehong pamagat sa
 * loob ng 2 araw". Nakakalusot ang mga ito:
 *   - parehong pamagat pero mali ng isang linggo ang petsa ng isa;
 *   - pamagat na naka-bold na Unicode mula sa Facebook ("𝗖𝗹𝗶𝗰𝗸") — nagiging
 *     blangko ang mga titik kaya walang kapareho;
 *   - baligtad ang ayos ng salita, o may dagdag na "Seminar titled …".
 * At babala lang ito: puwede pa ring i-save. Ngayon, ang siguradong kapareho ay
 * hindi na masi-save, at ang mukhang kapareho ay kailangang kumpirmahin.
 *
 * Purong helpers: walang React, hindi nag-i-import mula sa App.tsx.
 */

export interface Rec {
  id: string;
  title: string;
  client: string;
  start: Date | null;
  end?: Date | null;
  /** Mga ref ng online request form na nakaugnay rito. */
  refs: string[];
  /** Ang AVP ay walang tunay na petsa ng event, kaya mas maluwag ang pagitan. */
  production?: boolean;
}

/** same = iisang record talaga; likely = malamang, kailangan ng tao. */
export type Level = 'same' | 'likely';

export interface Hit {
  level: Level;
  /** Maikling paliwanag para sa screen. */
  why: string;
}

/**
 * Pamagat sa iisang anyo. Ang NFKD ay ginagawang karaniwang titik ang bold,
 * italic at full-width na Unicode, at inaalis ang tuldik (ñ → n).
 */
export function plainTitle(s: string): string {
  return String(s || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const STOP = new Set([
  'the', 'and', 'for', 'with', 'from', 'through', 'titled', 'entitled', 'sa', 'ng', 'mga', 'ang', 'para', 'dost', 'stii',
]);

/** Karaniwang salita sa pamagat: hindi sapat para sabihing iisa ang event. */
const GENERIC = new Set([
  'annual', 'national', 'regional', 'international', 'meeting', 'forum', 'seminar', 'series', 'hybrid', 'workshop', 'training',
  'conference', 'convention', 'summit', 'ceremony', 'program', 'launch', 'launching', 'opening', 'closing', 'celebration',
  'anniversary', 'photo', 'video', 'shoot', 'photoshoot', 'coverage', 'production', 'livestream', 'press', 'day', 'week',
  'month', 'event', 'activity', 'awarding', 'awards', 'visit', 'session', 'official', 'avp', 'teaser', 'interview', 'message',
]);

/** Magkaibang lugar = magkaibang event, kahit pareho ang natitirang pamagat. */
const PLACES = new Set([
  'luzon', 'visayas', 'mindanao', 'ncr', 'car', 'ilocos', 'cagayan', 'bicol', 'mimaropa', 'calabarzon', 'caraga', 'davao',
  'soccsksargen', 'zamboanga', 'zampen', 'barmm', 'cordillera', 'eastern', 'western', 'northern', 'southern', 'central',
  'north', 'south', 'east', 'west', 'i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii', 'xiii',
]);

/** reg7, reg4a, regncr… — ang anyo ng rehiyon pagkatapos dumaan sa matchText ng App.tsx. */
const isPlace = (w: string) => PLACES.has(w) || /^reg(\d+[ab]?|ncr|car)$/.test(w);

export interface Prepared {
  rec: Rec;
  title: string;
  squash: string;
  words: Set<string>;
  strong: Set<string>;
  places: Set<string>;
  nums: string;
  office: string;
  refs: string[];
}

/** Magkaibang baybay, iisang ibig sabihin. */
const SAME_WORD: Record<string, string> = { mou: 'moa', oathtaking: 'oath', libraries: 'library', photoshoot: 'shoot' };
/** Hindi nakakatulong sa pagkilala ng opisina. */
const OFFICE_NOISE = new Set(['dost', 'phl', 'ph', 'office', 'department', 'of', 'the', 'and', 'region']);

const isYear = (w: string) => /^(19|20)\d\d$/.test(w);
const isOrdinal = (w: string) => /^\d+(st|nd|rd|th)$/.test(w);

/**
 * `alias` = ang nagpapalit ng mahabang pangalan sa maikli (matchText sa App.tsx):
 * "Regional Science, Technology, and Innovation Week" → "rstw", "Central Visayas" → "reg7".
 */
export function prepare(rec: Rec, alias: (s: string) => string = plainTitle): Prepared {
  const title = plainTitle(rec.title);
  const plain = title.split(' ').filter(Boolean);
  const all = plainTitle(alias(rec.title))
    .split(' ')
    .filter(Boolean)
    .map((w) => SAME_WORD[w] || w);
  const words = new Set(all.filter((w) => w.length > 2 && !STOP.has(w) && !isYear(w) && !isOrdinal(w) && !/^\d+$/.test(w)));
  return {
    rec,
    title,
    squash: plain
      .map((w) => SAME_WORD[w] || w)
      .filter((w) => !isYear(w))
      .join(''),
    words,
    strong: new Set(Array.from(words).filter((w) => !GENERIC.has(w) && !isPlace(w))),
    places: new Set(all.filter(isPlace)),
    // "Day 1" ay hindi "Day 2". Hindi kasama ang taon at ang "13th".
    nums: plain.filter((w) => /^\d+$/.test(w) && !isYear(w)).join(' '),
    office: plainTitle(alias(rec.client))
      .split(' ')
      .filter((w) => w && !OFFICE_NOISE.has(w))
      .join(' '),
    refs: rec.refs.map((r) => r.trim()).filter(Boolean),
  };
}

function dayIndex(d: Date): number {
  return Math.round(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / 86400000);
}

/** Ilang araw ang pagitan ng dalawang event. 0 kapag nagsasapawan ang mga petsa. */
export function gapDays(a: Rec, b: Rec): number | null {
  if (!a.start || !b.start) return null;
  const a0 = dayIndex(a.start);
  const b0 = dayIndex(b.start);
  // Maling End date (baligtad, o lampas isang buwan)? Ang simula na lang ang gamitin.
  const last = (first: number, end: Date | null | undefined) => {
    const e = end ? dayIndex(end) : first;
    return e >= first && e - first <= 31 ? e : first;
  };
  const a1 = last(a0, a.end);
  const b1 = last(b0, b.end);
  if (a1 >= b0 && b1 >= a0) return 0;
  return b0 > a1 ? b0 - a1 : a0 - b1;
}

const shared = (a: Set<string>, b: Set<string>) => {
  let n = 0;
  a.forEach((w) => {
    if (b.has(w)) n += 1;
  });
  return n;
};

/** Buong salita ang tinitingnan: ang "vii" ay hindi "viii". */
function officesMatch(a: string, b: string): boolean {
  if (!a || !b) return false;
  const [x, y] = [a.split(' '), b.split(' ')].sort((m, n) => m.length - n.length);
  return x.every((w) => y.includes(w));
}

const days = (n: number) => (n === 0 ? 'same dates' : `${n} day${n === 1 ? '' : 's'} apart`);

/** Iisang event ba? null kapag hindi. */
export function compare(a: Prepared, b: Prepared): Hit | null {
  if (a.refs.length && b.refs.length && a.refs.some((r) => b.refs.includes(r))) {
    return { level: 'same', why: 'same online form request' };
  }
  if (!a.title || !b.title) return null;
  const gap = gapDays(a.rec, b.rec);
  const sameTitle = a.title === b.title;
  const sameOffice = officesMatch(a.office, b.office);
  if (sameTitle && (gap === null ? !a.rec.start && !b.rec.start : gap === 0)) {
    // Magkaibang opisina: puwedeng dalawang event talaga ("RSTW" ng dalawang rehiyon). Tao ang magsasabi.
    return sameOffice || !a.office || !b.office
      ? { level: 'same', why: 'same title and date' }
      : { level: 'likely', why: 'same title and date, different office' };
  }
  if (gap === null) return null;
  if (a.nums && b.nums && a.nums !== b.nums) return null;
  if (a.places.size && b.places.size && !shared(a.places, b.places)) return null;

  if (sameTitle && a.title.length >= 10 && gap <= 45) return { level: 'likely', why: `same title, ${days(gap)}` };

  const common = shared(a.words, b.words);
  const small = Math.min(a.words.size, b.words.size);
  const contained = small ? common / small : 0;
  const either = a.words.size + b.words.size - common;
  const strong = shared(a.strong, b.strong);
  const strongEither = a.strong.size + b.strong.size - strong;
  /** Walang natatanging salita ang mas maikling pamagat na wala sa isa. */
  const inside = strong > 0 && strong === Math.min(a.strong.size, b.strong.size);
  const near = days(gap);

  if (gap <= 2) {
    if (strong >= 1 && either > 0 && common / either >= 0.7) return { level: 'likely', why: `similar title, ${near}` };
    if (strong >= 2 && strong / strongEither >= 0.7) return { level: 'likely', why: `similar title, ${near}` };
    if (Math.min(a.title.length, b.title.length) >= 12 && (a.title.includes(b.title) || b.title.includes(a.title))) {
      return { level: 'likely', why: `similar title, ${near}` };
    }
  }
  if (gap <= 14 && small >= 3 && strong >= 2 && contained >= 0.8) return { level: 'likely', why: `similar title, ${near}` };
  if (gap <= 3 && sameOffice && contained >= 0.6 && (inside || strong >= 3)) {
    return { level: 'likely', why: `same office and similar title, ${near}` };
  }
  if (gap <= 2 && sameOffice) {
    const [s, l] = a.squash.length < b.squash.length ? [a.squash, b.squash] : [b.squash, a.squash];
    if (s.length >= 6 && l.includes(s)) return { level: 'likely', why: `same office and similar title, ${near}` };
  }
  if (a.rec.production && b.rec.production && gap <= 75 && strong >= 2 && inside) {
    return { level: 'likely', why: `similar production, ${near}` };
  }
  return null;
}

/** Ang pinakamalapit na kapareho sa listahan. Ang sigurado ang inuuna. */
export function findSame(list: Prepared[], candidate: Prepared): { rec: Rec; hit: Hit } | null {
  let best: { rec: Rec; hit: Hit; gap: number } | null = null;
  for (const p of list) {
    if (p.rec.id === candidate.rec.id) continue;
    const hit = compare(p, candidate);
    if (!hit) continue;
    const gap = gapDays(p.rec, candidate.rec) ?? 0;
    if (!best || (hit.level === 'same' && best.hit.level !== 'same') || (hit.level === best.hit.level && gap < best.gap)) {
      best = { rec: p.rec, hit, gap };
      if (hit.level === 'same' && gap === 0) break;
    }
  }
  return best ? { rec: best.rec, hit: best.hit } : null;
}

/** Lahat ng pares na mukhang iisa. 75 araw ang pinakamalayong tinitingnan (para sa production). */
export function samePairs(list: Prepared[]): [string, string, Hit][] {
  const out: [string, string, Hit][] = [];
  // 1. Parehong sagot sa form — kahit gaano kalayo ang petsa.
  const byRef = new Map<string, Prepared>();
  list.forEach((p) =>
    p.refs.forEach((r) => {
      const prev = byRef.get(r);
      if (prev && prev.rec.id !== p.rec.id) out.push([prev.rec.id, p.rec.id, { level: 'same', why: 'same online form request' }]);
      else byRef.set(r, p);
    })
  );
  // 2. Magkakalapit na petsa.
  const dated = list.filter((p) => p.rec.start).sort((a, b) => a.rec.start!.getTime() - b.rec.start!.getTime());
  for (let i = 0; i < dated.length; i++) {
    for (let j = i + 1; j < dated.length; j++) {
      if (dayIndex(dated[j].rec.start!) - dayIndex(dated[i].rec.start!) > 75) break;
      const hit = compare(dated[i], dated[j]);
      if (hit) out.push([dated[i].rec.id, dated[j].rec.id, hit]);
    }
  }
  return out;
}
