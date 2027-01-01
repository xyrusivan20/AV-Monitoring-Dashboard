/**
 * ANG TEAM — sino ang nasa AV, mula kailan hanggang kailan, at sino ang tinutukoy ng
 * isang pangalang nakasulat sa record.
 *
 * Bakit may petsa: kapag nadagdagan ang team, hindi dapat magbago ang mga ulat ng
 * nakaraang taon. Ang "kulang sa tao" noong 2026 ay binibilang sa dami ng tao NOON.
 *
 * Purong helpers: walang React, hindi nag-i-import mula sa App.tsx.
 */

export interface Person {
  /** Maikling pangalan na gamit sa buong system, hal. Marx. Hindi na ito nagbabago. */
  key: string;
  fullName: string;
  designation: string;
  /** Tawag sa screen kung iba sa key, hal. "Ma'am Lotus". */
  label: string;
  /** Field crew ba? FALSE ang Supervising SRS. */
  team: boolean;
  active: boolean;
  admin: boolean;
  supervisor: boolean;
  joined: Date | null;
  left: Date | null;
}

const yes = (v: unknown) => v === true || /^(true|yes|y|1|oo)$/i.test(String(v ?? '').trim());
const no = (v: unknown) => v === false || /^(false|no|n|0|hindi)$/i.test(String(v ?? '').trim());

function dayOf(v: unknown): Date | null {
  if (v instanceof Date) return isNaN(v.getTime()) ? null : new Date(v.getFullYear(), v.getMonth(), v.getDate());
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v ?? '').trim());
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}

/** Ang listahan mula sa server. Ang walang pangalan at ang dobleng pangalan ay hindi isinasama. */
export function readPeople(rows: Record<string, unknown>[]): Person[] {
  const out: Person[] = [];
  rows.forEach((p) => {
    const key = String(p.key ?? p.name ?? '').trim();
    if (!key || key.length > 40 || out.some((x) => x.key.toLowerCase() === key.toLowerCase())) return;
    out.push({
      key,
      fullName: String(p.fullName ?? p.full_name ?? '').trim(),
      designation: String(p.designation ?? p.position ?? '').trim(),
      label: String(p.label ?? '').trim(),
      team: !no(p.team),
      active: !no(p.active),
      admin: yes(p.admin),
      supervisor: yes(p.supervisor),
      joined: dayOf(p.joined),
      left: dayOf(p.left),
    });
  });
  return out;
}

/** Nasa team ba siya sa araw na iyon? Ang umalis nang walang nakatalang petsa ay hindi na binibilang. */
export function onTeam(p: Person, day: Date): boolean {
  if (!p.team) return false;
  const t = new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();
  if (p.joined && p.joined.getTime() > t) return false;
  if (p.left) return p.left.getTime() >= t;
  return p.active;
}

/** Ilan ang tao ng seksyon sa araw na iyon. */
export function teamSize(people: Person[], day: Date): number {
  return people.filter((p) => onTeam(p, day)).length;
}

/** "4", o "4 to 6" kapag nagbago ang bilang sa loob ng panahon. */
export function teamSizeText(people: Person[], days: Date[]): string {
  const n = days.map((d) => teamSize(people, d));
  if (!n.length) return '0';
  const lo = Math.min(...n);
  const hi = Math.max(...n);
  return lo === hi ? String(lo) : `${lo} to ${hi}`;
}

/** Ang mga nasa team sa alinmang araw ng panahon, para sa ulat ng panahong iyon. */
export function teamDuring(people: Person[], from: Date | null, to: Date | null): Person[] {
  return people.filter((p) => {
    if (!p.team || (!p.active && !p.left)) return false;
    if (to && p.joined && p.joined.getTime() > to.getTime()) return false;
    if (from && p.left && p.left.getTime() < new Date(from.getFullYear(), from.getMonth(), from.getDate()).getTime()) return false;
    return true;
  });
}

/* ------------------------------------------------------------- NAMES -- */

type Named = { key: string; fullName: string };

/** " patrick alfonso " — buong salita ang pinagtutugma, kaya hindi nahuhuli ang "Ron" sa "Aaron". */
function wordsOf(s: string): string {
  const w = String(s || '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  return ` ${w.join(' ')} `;
}

const PARTICLES = new Set(['dela', 'del', 'los', 'las', 'san', 'sta', 'santa', 'van', 'von', 'jr', 'sr', 'iii']);

/** Mga salita ng buong pangalan na puwedeng pagkakilanlan: walang inisyal, "Ma.", "De" o "Jr". */
function nameWords(p: Named): string[] {
  return wordsOf(p.fullName)
    .trim()
    .split(' ')
    .filter((w) => w.length > 2 && !PARTICLES.has(w));
}

/**
 * Sino ang tinutukoy: pangalan sa Google account, email, o ang nakasulat sa Action Log.
 * '' kapag walang malinaw na isang tao — hindi nanghuhula.
 */
export function whoIs(name: string, people: Named[]): string {
  const text = wordsOf(name);
  if (!text.trim()) return '';
  let best = '';
  let top = 0;
  let tie = false;
  people.forEach((p) => {
    const words = nameWords(p);
    const hits = words.filter((w) => text.includes(` ${w} `));
    const first = !!words.length && hits.includes(words[0]);
    let score = 0;
    if (text.includes(wordsOf(p.key))) score = 100 + hits.length;
    else if (first || hits.length > 1) score = (first ? 10 : 0) + hits.length;
    if (!score) return;
    if (score > top) {
      best = p.key;
      top = score;
      tie = false;
    } else if (score === top && p.key !== best) tie = true;
  });
  return tie ? '' : best;
}

/** Nababanggit ba ang taong ito? Para sa lumang column na may ilang pangalan, hal. "Xyrus, Patrick". */
export function mentions(text: string, key: string, people: Named[]): boolean {
  const t = wordsOf(text);
  if (t.includes(wordsOf(key))) return true;
  const me = people.find((p) => p.key === key);
  const first = me ? nameWords(me)[0] : '';
  if (!first || !t.includes(` ${first} `)) return false;
  // Dalawang "Juan" sa team? Ang maikling pangalan na lang ang batayan.
  return !people.some((p) => p.key !== key && (nameWords(p)[0] === first || wordsOf(p.key).trim() === first));
}

/** Isang letra; dalawa kapag may kapareho siya ng unang letra. */
export function monogram(name: string, all: string[] = []): string {
  const c = Array.from(String(name || '').trim());
  if (!c.length) return '?';
  const first = c[0].toUpperCase();
  const same = all.some(
    (o) => o.trim().toLowerCase() !== c.join('').toLowerCase() && Array.from(o.trim())[0]?.toUpperCase() === first
  );
  return same && c[1] ? first + c[1].toLowerCase() : first;
}

/* -------------------------------------------------------- THE TEAM PAGE -- */

export type Access = 'admin' | 'staff' | 'none';

/** Ang buong detalye, para sa admin lang: kasama ang account sa pag-sign in. */
export interface TeamRow extends Person {
  email: string;
  access: Access;
  /** Saan nakatakda ang account niya: sa Team page, o sa USERS ng script. */
  setIn: 'team' | 'script' | '';
}

export interface PersonForm {
  key: string;
  fullName: string;
  designation: string;
  joined: string;
  email: string;
  access: Access;
}

export const OFFICE_DOMAIN = 'stii.dost.gov.ph';
const RESERVED = /^(all|team|everyone|dashboard|unknown|division chief|supervising srs|srs|dc|admin|staff)$/i;

export const isEmail = (v: string) => /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]{2,}$/.test(v.trim());

/** Ano ang mali sa form, bawat field. Walang laman kapag puwede nang i-save. Kapareho ng tsek ng server. */
export function checkPerson(
  f: PersonForm,
  others: { key: string; email: string; active: boolean }[],
  isNew: boolean
): Partial<Record<keyof PersonForm, string>> {
  const bad: Partial<Record<keyof PersonForm, string>> = {};
  const key = f.key.trim();
  if (isNew) {
    const same = others.find((p) => p.key.toLowerCase() === key.toLowerCase());
    if (!key) bad.key = 'Type the short name.';
    else if (key.length > 24) bad.key = 'Keep it under 25 letters.';
    else if (!/^\p{L}[\p{L}\p{M}0-9 .'-]*$/u.test(key)) bad.key = 'Letters only, for example: Marx.';
    else if (RESERVED.test(key)) bad.key = 'That word is used by the system. Use a name.';
    else if (same) bad.key = same.active ? `${same.key} is already on the list.` : `${same.key} was on the team before. Use “Add back” on that record.`;
  }
  if (/^[=+\-@]/.test(f.fullName.trim())) bad.fullName = 'Start with a letter.';
  if (/^[=+\-@]/.test(f.designation.trim())) bad.designation = 'Start with a letter.';
  const mail = f.email.trim().toLowerCase();
  if (f.access !== 'none' && !mail) bad.email = 'Add the email they will sign in with.';
  else if (mail && !isEmail(mail)) bad.email = 'This does not look like an email address.';
  else if (mail) {
    const holder = others.find((p) => p.email.toLowerCase() === mail && p.key.toLowerCase() !== key.toLowerCase());
    if (holder) bad.email = `This is already ${holder.key}’s account.`;
  }
  return bad;
}
