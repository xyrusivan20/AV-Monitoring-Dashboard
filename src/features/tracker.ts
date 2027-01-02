/**
 * REQUEST TRACKER — nasaan na ang bawat request, sino ang may hawak, at ilang
 * working days na itong naghihintay. Babasahin lang; walang binabago.
 *
 * Purong helpers: walang React, hindi nag-i-import mula sa App.tsx.
 */
import { readLog, skippedEndorsement, isPastRecord, lastMoveDay, type Status } from './workflow';

export type StepKey = 'received' | 'evaluated' | 'endorsed' | 'approved' | 'covered' | 'delivered';

/**
 * done = tapos; now = dito nakahinto; next = hindi pa; skip = nalaktawan;
 * stop = dito hindi na tumuloy; past = naitala na lang matapos ang event.
 */
export type StepState = 'done' | 'now' | 'next' | 'skip' | 'stop' | 'past';

export interface TrackStep {
  key: StepKey;
  label: string;
  state: StepState;
  /** Kailan natapos. null kapag walang nakatalang petsa — hindi hinuhulaan. */
  on: Date | null;
  note: string;
}

/** Sino ang may hawak ngayon. */
export type Holder = 'team' | 'srs' | 'dc' | 'crew' | 'none';
export type Bucket = 'waiting' | 'working' | 'done' | 'stopped';

export interface TrackInput {
  id: string;
  title: string;
  client: string;
  venue: string;
  services: string[];
  status: Status;
  eventDate: Date | null;
  endDate: Date | null;
  requested: Date | null;
  endorsedBy: string;
  endorsedOn: Date | null;
  approvedBy: string;
  approvedOn: Date | null;
  delivered: boolean;
  deliveredOn: Date | null;
  /** Tapos na ang shoot o coverage. */
  shot: boolean;
  /** Sarado na ang record: pati DMC transfer at CSM form ay tapos. */
  closed: boolean;
  nextStep: string;
  overdue: boolean;
  crew: string[];
  reason: string;
  declinedBy: string;
  history: string[];
}

export interface TrackRow {
  id: string;
  title: string;
  client: string;
  venue: string;
  services: string[];
  eventDate: Date | null;
  endDate: Date | null;
  steps: TrackStep[];
  holder: Holder;
  bucket: Bucket;
  /** Kailan napunta sa may hawak ngayon. */
  since: Date | null;
  /** Ilang working days na itong nasa kanya. */
  waited: number | null;
  /** Isang pangungusap: ano ang nangyayari ngayon. */
  line: string;
  /** Naghihintay pa ng desisyon pero malapit na o lumipas na ang event. */
  urgent: string;
  flags: string[];
  crew: string[];
  history: string[];
  /** Nasa online form pa lang; wala pang record. */
  formOnly: boolean;
  skipped: boolean;
}

export interface TrackNames {
  srs: string;
  dc: string;
  team: string;
}

const ORDER: { key: StepKey; label: string }[] = [
  { key: 'received', label: 'Received' },
  { key: 'evaluated', label: 'Evaluation' },
  { key: 'endorsed', label: 'Endorsement' },
  { key: 'approved', label: 'Approval' },
  { key: 'covered', label: 'Production' },
  { key: 'delivered', label: 'Delivery' },
];

function logDate(day: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}

/** Ang araw ng huling linya na may ganitong action. */
function actionDay(history: string[], action: string): Date | null {
  for (let i = history.length - 1; i >= 0; i--) {
    const l = readLog(history[i]);
    if (l.action.toLowerCase() === action) return logDate(l.day);
  }
  return null;
}

/** Ilang araw mula ngayon (negatibo kapag lumipas na), sa kalendaryo. */
function daysUntil(d: Date, today: Date): number {
  const z = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  return Math.round((z(d) - z(today)) / 86400000);
}

/** Working days mula sa araw na iyon hanggang ngayon. */
type WorkDays = (from: Date, to: Date) => number;

export function trackRow(r: TrackInput, today: Date, workDays: WorkDays, names: TrackNames): TrackRow {
  const chain = {
    status: r.status,
    endorsedBy: r.endorsedBy,
    endorsedOn: r.endorsedOn,
    approvedBy: r.approvedBy,
    eventEnd: r.endDate || r.eventDate,
    history: r.history,
  };
  const closedStatus = r.status === 'declined' || r.status === 'rescheduled' || r.status === 'cancelled';
  const past = isPastRecord(chain) && (r.status === 'approved' || closedStatus);
  const skipped = skippedEndorsement(chain);
  const created = r.history.length ? logDate(readLog(r.history[0]).day) : null;
  const moved = logDate(lastMoveDay(r.history));

  // Ilang hakbang na ang tapos. Ang hindi tumuloy ay humihinto sa huling naabot.
  const reached = closedStatus
    ? r.approvedOn
      ? 4
      : r.endorsedOn
      ? 3
      : actionDay(r.history, 'for endorsement')
      ? 2
      : 1
    : r.status === 'for-evaluation'
    ? 1
    : r.status === 'for-endorsement'
    ? 2
    : r.status === 'for-approval'
    ? 3
    : r.delivered
    ? 6
    : r.shot
    ? 5
    : 4;
  const on: Record<StepKey, Date | null> = {
    received: r.requested || created,
    // Ang ipinasa agad kay Ma'am Lotus pagka-log ay na-evaluate na sa araw ding iyon.
    evaluated: actionDay(r.history, 'for endorsement') || (/for av evaluation/i.test(r.history[0] || '') ? null : created),
    endorsed: r.endorsedOn || actionDay(r.history, 'for approval'),
    approved: r.approvedOn || actionDay(r.history, 'approved'),
    covered: null,
    delivered: r.deliveredOn,
  };
  const steps = ORDER.map(({ key, label }, i): TrackStep => {
    const signed = key === 'evaluated' || key === 'endorsed' || key === 'approved';
    let state: StepState = i < reached ? 'done' : i > reached ? 'next' : closedStatus ? 'stop' : 'now';
    let note = '';
    if (past && signed && state === 'done') {
      state = 'past';
      note = 'Logged after the event';
    } else if (skipped && key === 'endorsed') {
      state = 'skip';
      note = `No endorsement by ${names.srs} on record`;
    }
    return { key, label, state, on: state === 'done' ? on[key] : null, note };
  });

  let holder: Holder = 'none';
  let bucket: Bucket = 'done';
  let since: Date | null = null;
  let line = '';
  const flags: string[] = [];
  if (r.status === 'for-evaluation') {
    holder = 'team';
    bucket = 'waiting';
    since = moved || r.requested || created;
    line = `With ${names.team} for evaluation`;
  } else if (r.status === 'for-endorsement') {
    holder = 'srs';
    bucket = 'waiting';
    since = moved || created;
    line = `With ${names.srs} for endorsement`;
  } else if (r.status === 'for-approval') {
    holder = 'dc';
    bucket = 'waiting';
    since = r.endorsedOn || moved;
    line = `With ${names.dc} for approval`;
  } else if (r.status === 'approved' && !r.delivered) {
    holder = 'crew';
    bucket = 'working';
    since = r.approvedOn || moved;
    line = r.nextStep ? `With the crew. Next: ${r.nextStep}` : 'With the crew';
    if (!r.crew.length) flags.push('No crew yet');
    if (r.overdue) flags.push('Past the target date');
  } else if (r.status === 'approved') {
    line = r.closed ? 'Complete' : `Delivered. Next: ${r.nextStep || 'close the record'}`;
  } else {
    bucket = 'stopped';
    line =
      r.status === 'declined'
        ? r.declinedBy || 'Declined'
        : r.status === 'cancelled'
        ? 'Cancelled by the client'
        : 'Moved to another date by the client';
    if (r.reason.trim()) line += `: ${r.reason.trim()}`;
  }
  if (r.delivered && bucket === 'waiting') {
    flags.push('Already delivered, but not counted as served until it is approved');
  }
  if (skipped) flags.push(`Did not pass through ${names.srs}`);
  return {
    id: r.id,
    title: r.title,
    client: r.client,
    venue: r.venue,
    services: r.services,
    eventDate: r.eventDate,
    endDate: r.endDate,
    steps,
    holder,
    bucket,
    since,
    waited: since && (bucket === 'waiting' || bucket === 'working') ? Math.max(0, workDays(since, today)) : null,
    line,
    urgent: bucket === 'waiting' && !r.delivered ? urgency(r.eventDate, today) : '',
    flags,
    crew: r.crew,
    history: r.history,
    formOnly: false,
    skipped,
  };
}

/** Naghihintay pa ng desisyon, pero malapit na ang event. */
function urgency(event: Date | null, today: Date): string {
  if (!event) return '';
  const n = daysUntil(event, today);
  if (n < 0) return 'The event date has passed';
  if (n === 0) return 'The event is today';
  if (n === 1) return 'The event is tomorrow';
  return n <= 5 ? `The event is in ${n} days` : '';
}

/** Ang sagot sa online form na wala pang record: nakikita na agad ng lahat na natanggap ito. */
export function trackForm(
  q: { ref: string; title: string; agency: string; venue: string; services: string[]; start: Date | null; end: Date | null; submitted: Date | null },
  today: Date,
  workDays: WorkDays,
  names: TrackNames
): TrackRow {
  return {
    id: q.ref,
    title: q.title,
    client: q.agency,
    venue: q.venue,
    services: q.services,
    eventDate: q.start,
    endDate: q.end,
    steps: ORDER.map(({ key, label }, i): TrackStep => ({
      key,
      label,
      state: i === 0 ? 'done' : i === 1 ? 'now' : 'next',
      on: i === 0 ? q.submitted : null,
      note: '',
    })),
    holder: 'team',
    bucket: 'waiting',
    since: q.submitted,
    waited: q.submitted ? Math.max(0, workDays(q.submitted, today)) : null,
    line: `Sent through the online form. ${names.team} has not logged it yet`,
    urgent: urgency(q.start, today),
    flags: [],
    crew: [],
    history: [],
    formOnly: true,
    skipped: false,
  };
}

/** Mga naghihintay muna (pinakamatagal sa itaas), saka ang ginagawa (pinakamalapit na petsa), saka ang tapos. */
export function sortTrack(rows: TrackRow[]): TrackRow[] {
  const rank: Record<Bucket, number> = { waiting: 0, working: 1, done: 2, stopped: 3 };
  const t = (d: Date | null, missing: number) => d?.getTime() ?? missing;
  return rows.slice().sort((a, b) => {
    if (rank[a.bucket] !== rank[b.bucket]) return rank[a.bucket] - rank[b.bucket];
    if (a.bucket === 'waiting') return (b.waited ?? -1) - (a.waited ?? -1) || t(a.eventDate, Infinity) - t(b.eventDate, Infinity);
    if (a.bucket === 'working') return t(a.eventDate, Infinity) - t(b.eventDate, Infinity);
    return t(b.eventDate, 0) - t(a.eventDate, 0);
  });
}

/** Ilan ang hawak ng bawat isa ngayon. Ang kabuuan ay laging kapareho ng bilang ng mga bukas na request. */
export function countHolders(rows: TrackRow[]): Record<Exclude<Holder, 'none'>, number> & { open: number } {
  const out = { team: 0, srs: 0, dc: 0, crew: 0, open: 0 };
  rows.forEach((r) => {
    if (r.holder === 'none') return;
    out[r.holder] += 1;
    out.open += 1;
  });
  return out;
}

/* ------------------------------------------------- ACTION LOG, PLAIN WORDS -- */

const FIELD_WORDS: Record<string, string> = {
  title: 'the title', client: 'the office', clientType: 'the client type', venue: 'the venue', dateRequested: 'the date received',
  eventDate: 'the event date', endDate: 'the end date', requestedServices: 'the services', agreedServices: 'the agreed services',
  deliveredServices: 'the delivered services', reason: 'the reason', approvalStatus: 'the status', approvalRemarks: 'the recommendation',
  priority: 'the priority', leadPersonnel: 'the lead', team: 'the team', clientTier: 'the client priority', urgentNote: 'the urgent note',
  targetDate: 'the target date', dateDelivered: 'the date served', csm: 'the CSM rating', csmStep: 'CSM form', link: 'the output link',
  remarks: 'the remarks', coordination: 'Coordination', documents: 'Office documents', script: 'Script approval',
  preInspection: 'Pre-inspection', execution: 'Shoot or coverage', postInspection: 'Post-inspection', editing: 'Editing',
  finalCut: 'Final cut approval', delivery: 'Client delivery', archiving: 'DMC transfer', 'request letter': 'the request letter',
};

/** Ang mga linyang naglilipat ng status, bilang pangungusap. */
const MOVE_WORDS: Record<string, string> = {
  'for evaluation': 'returned it to the AV team',
  'for endorsement': 'sent it for endorsement',
  'for approval': 'endorsed it to the Division Chief',
  approved: 'approved it',
  declined: 'declined it',
  cancelled: 'recorded that the client cancelled it',
  rescheduled: 'recorded that the client moved it',
  'recorded as a past event': 'recorded it as a past event',
};

/** Isang linya ng Action Log bilang pangungusap. `name` = ginagawang pangalan ang email. */
export function plainLog(line: string, name: (who: string) => string = (w) => w): { when: string; text: string } {
  const l = readLog(line);
  const d = logDate(l.day);
  const day = d ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : l.day;
  const when = `${day}${l.time ? `, ${l.time}` : ''}`;
  const who = name(l.who) || 'Someone';
  const did = MOVE_WORDS[l.action.toLowerCase()];
  if (did) {
    // "from the dashboard, was "For Approval" · dahilan" o "verified as email · dahilan"
    const back = /^for endorsement$/i.test(l.action) && /was "For Approval"/i.test(l.rest);
    const why = l.rest.split(' · ').slice(1).join(' · ').trim();
    return { when, text: `${who} ${back ? 'returned it for endorsement' : did}${why ? `: ${why}` : ''}` };
  }
  if (/^created$/i.test(l.action)) return { when, text: `${who} logged the request` };
  if (/^imported$/i.test(l.action)) return { when, text: `${who} added it as a past record` };
  if (/^crew updated$/i.test(l.action)) return { when, text: l.rest ? `${who} set the crew: ${l.rest}` : `${who} cleared the crew` };
  if (/^edited in the sheet$/i.test(l.action)) return { when, text: `${who} changed the sheet directly. ${l.rest}` };
  if (/^(edited|REOPENED)/i.test(l.action)) {
    const keys = l.rest
      .replace(/\([^)]*\)/g, '')
      .split(',')
      .map((x) => x.trim())
      .filter((k) => k && k !== 'reopen' && k !== 'actor' && k !== 'note');
    const verb = /^REOPENED/i.test(l.action) ? 'reopened the closed record and changed' : 'changed';
    if (keys.length >= 20) return { when, text: `${who} saved the whole form` };
    return { when, text: `${who} ${verb} ${keys.map((k) => FIELD_WORDS[k] || k).join(', ') || 'the record'}` };
  }
  return { when, text: [l.action, who, l.rest].filter(Boolean).join(' · ') };
}
