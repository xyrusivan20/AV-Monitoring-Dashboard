/**
 * APPROVAL CHAIN — PM-CRPD-AV-08-04 Rev 7, seksyon 5.2 at 5.3.
 *
 *   SRS II (evaluate) → Supervising SRS (endorse) → Division Chief (approve)
 *
 * Ito ang IISANG lugar ng tuntunin. Dito nagtatanong ang event form, ang My work
 * (phone), ang tracker, ang import at ang pag-save. Kapag may babaguhin sa daloy,
 * dito — at sa CHAIN_MOVES ng AVNexus.gs, na siya pa ring huling hukom. Dapat
 * magkapareho ang dalawa.
 *
 * v7.5: bakit ito ginawa. Dati, tatlong daan ang lumalaktaw sa Supervising SRS:
 *   1. ang request mula sa online form na may "Approved" na sa form sheet
 *      ("Log as approved") — diretso Approved, walang endorsement. Ang "Approved"
 *      doon ay OK lang ng SRS II, hindi ng Division Chief;
 *   2. ang Division Chief ay nakakapag-approve kahit nasa SRS pa ang request;
 *   3. ang AV team ay nakakapag-decline nang hindi dumadaan kaninuman.
 *
 * Purong helpers: walang React, hindi nag-i-import mula sa App.tsx.
 */

export type Status =
  | 'for-evaluation'
  | 'for-endorsement'
  | 'for-approval'
  | 'approved'
  | 'declined'
  | 'rescheduled'
  | 'cancelled';

/** Kaninong kamay: ang SRS II o admin, ang Supervising SRS, ang Division Chief, o wala. */
export type Hand = 'evaluator' | 'srs' | 'dc' | 'none';

export function handOf(role: string, evaluator: boolean): Hand {
  if (role === 'srs') return 'srs';
  if (role === 'dc') return 'dc';
  return evaluator ? 'evaluator' : 'none';
}

/**
 * Saan puwedeng ilipat ng bawat kamay ang request, mula sa kasalukuyang status.
 * Ang wala rito ay hindi puwede. `new` = bagong record pa lang.
 *
 * Ang rescheduled at cancelled ay desisyon ng kliyente, kaya naitatala kahit
 * aprubado na. Ang pagbabalik (return) ay laging isang hakbang lang pabalik.
 */
const MOVES: Record<Hand, Partial<Record<Status | 'new', Status[]>>> = {
  evaluator: {
    new: ['for-evaluation', 'for-endorsement', 'rescheduled', 'cancelled'],
    'for-evaluation': ['for-endorsement', 'rescheduled', 'cancelled'],
  },
  srs: {
    'for-endorsement': ['for-approval', 'for-evaluation', 'declined', 'rescheduled', 'cancelled'],
    // Ang pagbawi sa sariling endorsement, habang wala pang desisyon ang DC.
    'for-approval': ['for-endorsement', 'rescheduled', 'cancelled'],
    approved: ['rescheduled', 'cancelled'],
    declined: ['for-evaluation'],
    rescheduled: ['for-evaluation'],
    cancelled: ['for-evaluation'],
  },
  dc: {
    'for-approval': ['approved', 'declined', 'for-endorsement', 'rescheduled', 'cancelled'],
    approved: ['declined', 'rescheduled', 'cancelled'],
    declined: ['for-approval'],
  },
  none: {},
};

export function movesFrom(hand: Hand, from: Status | 'new'): Status[] {
  return MOVES[hand][from] || [];
}

/** Ang parehong status ay laging puwede: walang inililipat. */
export function canMove(hand: Hand, from: Status | 'new', to: Status): boolean {
  return from === to || movesFrom(hand, from).includes(to);
}

/** Para sa dropdown: ang kasalukuyan muna, saka ang mga puwedeng puntahan. */
export function statusOptions(hand: Hand, from: Status | 'new'): Status[] {
  const next = movesFrom(hand, from);
  return from === 'new' ? next : [from, ...next];
}

export interface Move {
  to: Status;
  label: string;
  /** go = ang susunod na hakbang; back = ibinabalik; stop = hindi itutuloy; client = desisyon ng kliyente. */
  kind: 'go' | 'back' | 'stop' | 'client';
  /** Audit Item 40: kailangan ng dahilan ang bawat hindi itinuloy. */
  needsReason: boolean;
}

/** Ang mga puwedeng gawin ngayon, sa salita ng gumagawa — hindi sa pangalan ng status. */
export function movesFor(hand: Hand, from: Status, supervisor = 'the Supervising SRS'): Move[] {
  const closed = from === 'declined' || from === 'cancelled' || from === 'rescheduled';
  return movesFrom(hand, from).map((to): Move => {
    switch (to) {
      case 'for-endorsement':
        return hand === 'evaluator'
          ? { to, label: `Send to ${supervisor}`, kind: 'go', needsReason: false }
          : hand === 'dc'
          ? { to, label: `Return to ${supervisor}`, kind: 'back', needsReason: false }
          : { to, label: 'Take back my endorsement', kind: 'back', needsReason: false };
      case 'for-approval':
        return closed
          ? { to, label: 'Reopen for approval', kind: 'back', needsReason: false }
          : { to, label: 'Endorse to the Division Chief', kind: 'go', needsReason: false };
      case 'approved':
        return { to, label: 'Approve', kind: 'go', needsReason: false };
      case 'for-evaluation':
        return { to, label: closed ? 'Reopen for evaluation' : 'Return to the AV team', kind: 'back', needsReason: false };
      case 'declined':
        return { to, label: 'Decline', kind: 'stop', needsReason: true };
      case 'cancelled':
        return { to, label: 'Client cancelled', kind: 'client', needsReason: true };
      default:
        return { to, label: 'Client moved the date', kind: 'client', needsReason: true };
    }
  });
}

/** Bakit hindi puwedeng galawin ang status ngayon — sa salitang maiintindihan agad. */
export function whyLocked(hand: Hand, from: Status, supervisor = 'the Supervising SRS'): string {
  if (from === 'for-evaluation') {
    return hand === 'srs' || hand === 'dc'
      ? 'The SRS II is still evaluating this request. It reaches you after that.'
      : 'Only the SRS II and the admin can evaluate a request.';
  }
  if (from === 'for-endorsement') {
    return hand === 'dc'
      ? `This request is still with ${supervisor}. You can decide once it is endorsed to you.`
      : `This request is with ${supervisor} for endorsement.`;
  }
  if (from === 'for-approval') return 'This request is with the Division Chief for approval.';
  if (from === 'approved') return 'Approved. Only an approver can record a change, for example when the client cancels.';
  return 'This request is closed. Only an approver can reopen it.';
}

/* ---------------------------------------------------------- ONLINE FORM -- */

export type FormMode = 'done' | 'declined' | 'cancelled' | 'endorse' | 'triage';

/**
 * Ano ang gagawin sa isang sagot sa online request form.
 *
 * v7.5: ang "Approved" o "Ongoing" sa form sheet ay OK LANG NG SRS II. Kapag
 * hindi pa nangyayari ang event, ang susunod ay ang Supervising SRS (endorse) —
 * hindi kailanman Approved agad. Ang "Disapproved" ng paparating na event ay
 * rekomendasyon lang din, kaya dumadaan sa evaluation.
 *
 * Ang tapos nang event ay itinatala bilang past record: wala nang aaprubahan.
 * Ang kinansela ng kliyente ay kinansela na, kailan man ang petsa.
 */
export function formMode(sheetStatus: string, end: Date | null, today: Date): FormMode {
  const st = String(sheetStatus || '').toLowerCase();
  if (/cancel/.test(st)) return 'cancelled';
  const declined = /disapprov|declin/.test(st);
  if (hasEnded(end, today)) return declined ? 'declined' : 'done';
  return !declined && /approv|ongoing/.test(st) ? 'endorse' : 'triage';
}

/** Lumipas na ba ang huling araw ng event? Ang event ngayong araw ay hindi pa. */
export function hasEnded(end: Date | null, today: Date): boolean {
  return !!end && dayNumber(end) < dayNumber(today);
}

/**
 * Bakit hindi puwedeng i-import ang hilerang ito. Blangko kapag puwede.
 * Ang import ay para sa tapos na; ang paparating ay dumadaan sa chain.
 */
export function importStop(status: Status, end: Date | null, today: Date): string {
  if (status === 'for-endorsement' || status === 'for-approval') {
    return 'Import is for finished events. Log this one with New request.';
  }
  if ((status === 'approved' || status === 'declined') && !hasEnded(end, today)) {
    return 'This event has not happened yet. Log it with New request so it goes through the approval chain.';
  }
  return '';
}

/* ------------------------------------------------------------- RECORDS -- */

export interface ChainRecord {
  status: Status;
  endorsedBy: string;
  endorsedOn: Date | null;
  approvedBy: string;
  /** Huling araw ng event. */
  eventEnd: Date | null;
  /** Mga linya ng Action Log, pinakaluma muna. */
  history: string[];
}

export interface LogLine {
  day: string;
  time: string;
  action: string;
  who: string;
  rest: string;
}

/** "yyyy-MM-dd HH:mm · action · who · iba pa" — kapareho ng isinusulat ng AVNexus.gs. */
export function readLog(line: string): LogLine {
  const p = String(line || '').split(' · ');
  const at = String(p[0] || '').trim();
  return {
    day: at.slice(0, 10),
    time: at.slice(11, 16),
    action: String(p[1] || '').trim(),
    who: String(p[2] || '').trim(),
    rest: p.slice(3).join(' · ').trim(),
  };
}

/** Naitala ba ito matapos ang event (backfill o "Log as done")? Hindi na ito dumadaan sa chain. */
export function isPastRecord(r: ChainRecord): boolean {
  if (!r.history.length) return true; // lumang record na walang log: walang mapapatunayan, huwag sisihin
  const first = readLog(r.history[0]).day;
  return !!r.eventEnd && /^\d{4}-\d{2}-\d{2}$/.test(first) && dayText(r.eventEnd) < first;
}

/**
 * Nakarating sa Division Chief (o naaprubahan) nang walang endorsement ng
 * Supervising SRS. Ito ang listahang hinahanap ng auditor.
 */
export function skippedEndorsement(r: ChainRecord): boolean {
  if (r.status !== 'approved' && r.status !== 'for-approval') return false;
  if (r.endorsedBy.trim() || r.endorsedOn) return false;
  return !isPastRecord(r);
}

/** Ang linyang naglipat ng status, kahit sa email, sa dashboard (v7.5) o sa lumang "edited" ginawa. */
function movedStatus(l: LogLine): boolean {
  if (/^(for (evaluation|endorsement|approval)|approved|declined|cancelled|rescheduled)$/i.test(l.action)) return true;
  if (!/^edited$/i.test(l.action)) return false;
  // Ang lumang dashboard ay nagpapadala ng buong form (35 field) kahit walang inilipat.
  const keys = l.rest.split(',').map((x) => x.trim());
  return keys.includes('approvalStatus') && keys.length < 20;
}

/** Kailan huling lumipat ang status, ayon sa Action Log. yyyy-MM-dd, o blangko. */
export function lastMoveDay(history: string[]): string {
  for (let i = history.length - 1; i >= 0; i--) {
    const l = readLog(history[i]);
    if (movedStatus(l)) return l.day;
  }
  return '';
}

export type Decider = 'srs' | 'dc' | 'form' | 'team';

/**
 * Sino ang tumanggi. Dati, "Declined by the Division Chief" ang nakasulat sa
 * lahat — kahit ang Supervising SRS ang tumanggi, o ang AV team mismo.
 * `isSrs` = ang pangalan o email ba sa log ay ang Supervising SRS?
 */
export function whoDeclined(r: ChainRecord, isSrs: (who: string) => boolean): Decider {
  const log = r.history.map(readLog);
  for (let i = log.length - 1; i >= 0; i--) {
    if (!movedStatus(log[i])) continue;
    if (isSrs(log[i].who)) return 'srs';
    // Sa email, dalawa lang ang puwedeng tumanggi: ang SRS at ang Division Chief.
    return /^declined$/i.test(log[i].action) ? 'dc' : /division chief/i.test(log[i].who) ? 'dc' : 'team';
  }
  return log[0]?.action === 'imported' ? 'form' : 'team';
}

/* --------------------------------------------------------------- dates -- */

function dayNumber(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

function dayText(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
