/**
 * LIGTAS NA PAG-SAVE — ang binago lang ang isinusulat.
 *
 * v7.5: bakit ito ginawa. Dati, bawat save ng event form ay ipinapadala ang BUONG
 * form (35 field) kahit isa lang ang binago. Kapag nakabukas ang form habang may
 * ibang nag-endorse, nag-approve o nagpalit ng venue, ibinabalik ng save ang lumang
 * laman — kaya "bumabalik" ang status at nawawala ang crew. Hindi rin mabasa sa
 * Action Log kung ano talaga ang nagbago.
 *
 * Purong helpers: walang React, hindi nag-i-import mula sa App.tsx.
 */

export type Flat = Record<string, string>;

const same = (a: unknown, b: unknown) => String(a ?? '').trim() === String(b ?? '').trim();

/** Mga field na iba na ang laman kumpara noong binuksan. */
export function changedKeys(before: Flat, after: Flat): string[] {
  return Object.keys(after).filter((k) => !same(before[k], after[k]));
}

/**
 * Mga field na sabay dapat ipadala. Ang backend ang nagtatatak ng petsa ngayon kapag
 * Done ang Client delivery at may kasamang (blangkong) Date served — kaya kailangang
 * kasama ito kahit hindi binago. Walang iba: pinagsasama ng backend ang patch at ang row.
 */
const SENT_WITH: Record<string, string[]> = { delivery: ['dateDelivered'] };

export function withCompanions(keys: string[]): string[] {
  return Array.from(new Set([...keys, ...keys.flatMap((k) => SENT_WITH[k] || [])]));
}

/**
 * Binago rin ng iba ang parehong field habang nakabukas ang form.
 * `opened` = laman noong binuksan, `mine` = laman ngayon, `latest` = nasa sheet na.
 */
export function conflicts(opened: Flat, mine: Flat, latest: Flat): string[] {
  return changedKeys(opened, mine).filter((k) => k in latest && !same(opened[k], latest[k]) && !same(mine[k], latest[k]));
}

/**
 * Pagbalik ng draft sa isang record na nagbago na. Ang binago lang ng gumagamit
 * ang ibinabalik; ang iba ay galing sa bagong record. Kapag walang kopya ng
 * pinanggalingan (lumang draft), ang mga blangko lang ang pinupunan — hindi
 * kailanman napapatungan ang mas bagong laman.
 */
export function restoreDraft(record: Flat, draft: Flat, draftBase?: Flat | null): Flat {
  const out: Flat = { ...record };
  Object.keys(draft).forEach((k) => {
    if (!(k in record)) return;
    if (draftBase) {
      if (!same(draft[k], draftBase[k])) out[k] = draft[k];
    } else if (!String(record[k] ?? '').trim()) {
      out[k] = draft[k];
    }
  });
  return out;
}

/* ---------------------------------------------------------------- CREW -- */

export interface CrewRow {
  personnel: string;
  roles: string[];
  status: string;
}

const crewKey = (c: CrewRow) => c.personnel.trim().toLowerCase();
const crewText = (c: CrewRow) => `${crewKey(c)}|${[...c.roles].map((r) => r.trim()).sort().join(',')}|${c.status.trim()}`;

/** May tao, pero walang papel: hindi ito naitatala kahit saan, kaya hindi dapat i-save. */
export function crewWithoutRole(rows: CrewRow[]): string[] {
  return rows.filter((c) => c.personnel.trim() && !c.roles.length).map((c) => c.personnel);
}

export function sameCrew(a: CrewRow[], b: CrewRow[]): boolean {
  const t = (rows: CrewRow[]) => rows.filter((c) => c.personnel.trim() && c.roles.length).map(crewText).sort().join(';');
  return t(a) === t(b);
}

/**
 * Pinapalitan ng backend ang BUONG crew sa bawat save. Kaya bago ipadala,
 * pinagsasama: ang binago ko, at ang inilagay ng iba habang nakabukas ang form.
 */
export function mergeCrew(opened: CrewRow[], mine: CrewRow[], latest: CrewRow[]): CrewRow[] {
  const by = (rows: CrewRow[]) => new Map(rows.filter((c) => c.personnel.trim()).map((c) => [crewKey(c), c] as [string, CrewRow]));
  const o = by(opened);
  const m = by(mine);
  const l = by(latest);
  const out: CrewRow[] = [];
  const order = Array.from(new Set([...m.keys(), ...l.keys()]));
  order.forEach((k) => {
    const was = o.get(k);
    const now = m.get(k);
    const there = l.get(k);
    const touched = (!!was !== !!now) || (!!was && !!now && crewText(was) !== crewText(now));
    const row = touched ? now : there ?? (was ? undefined : now);
    if (row && row.roles.length) out.push(row);
  });
  return out;
}

/* ------------------------------------------------------ SERVER ANSWERS -- */

/**
 * Pansamantalang problema ng Google, hindi pagtanggi sa save. Dati, itinuturing itong
 * pagtanggi: inaalis sa pila ang pagbabago, kaya "hindi nag-save" kapag sabay-sabay
 * kayong nagse-save. Ngayon, nananatili sa pila at inuulit.
 */
export function isTransientServerError(message: string): boolean {
  return /lock timeout|holding the lock|sheet is busy|server error occurred|service (spreadsheets|documents|invoked too many times in a short)|(temporarily|currently) unavailable|try again (later|in a)/i.test(
    String(message || '')
  );
}

/**
 * Buo ba ang sagot ng sheet? Dati, kapag error ang ibinalik ng Apps Script, nabubura
 * muna ang lahat ng event sa screen bago lumabas ang mensahe. Ngayon, sinusuri muna;
 * ang huling nakuha ang nananatili.
 *
 * `emptyReads` = ilang sunod-sunod na blangkong sagot na, kasama ito. Ang una ay hindi
 * pinaniniwalaan kapag may laman dati; ang ikalawa ay oo (baka nilinis talaga ang sheet).
 */
export function sheetProblem(raw: unknown, hadEvents: number, emptyReads = 1): string {
  if (Array.isArray(raw)) return ''; // lumang backend
  if (!raw || typeof raw !== 'object') return 'The AV Nexus sheet sent an empty answer.';
  const r = raw as { ok?: unknown; error?: unknown; events?: unknown; production?: unknown };
  if (r.ok === false) return String(r.error || 'The AV Nexus sheet reported an error.');
  if (!Array.isArray(r.events) || !Array.isArray(r.production)) return 'The AV Nexus sheet sent an incomplete answer.';
  if (r.events.length === 0 && hadEvents >= 5 && emptyReads < 2) {
    return 'The AV Nexus sheet came back empty. Showing the last records while it is checked again.';
  }
  return '';
}
