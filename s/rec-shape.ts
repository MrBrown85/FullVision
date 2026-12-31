// @ts-check
/* rec-shape.js — the one shape and the one set of refusal codes the student page's recording screens read
   (docs/plans/audio-submissions-plan.md, "The seam"). s/rec-data.js passes every answer from the live half
   (window.RecDataLive) through here, so a field the live half leaves out reads as its empty value and a server's
   refusal reaches the screens under the seam's name. Demo Mode's answers are already in this shape
   (tests/rec-contract.test.js pins both).

   A Recording, as RecData.load answers it:
     assessmentId, title, window ('open' | 'late' | 'closed'), closesOn ('YYYY-MM-DD' | null),
     parts: [{ id, name, by, speakers, ms, keep, peaks, mime, at, state ('ready' | 'uploading'), isNew }],
     members: [{ id, name, initials }], me, status ('none' | 'draft' | 'sent' | 'returned' | 'revise'),
     sentAt, sentBy, link ({ url, at } | null), transcript, targetMs, targetPer ('all' | 'each'), canUnsend,
     lastDevice ('phone' | 'computer' | null),
     revise ({ sendBy: 'YYYY-MM-DD' | '', fix: string, returnedAt: ISO | null } | null: returned for revision
     and not sent again).
   A list row: { assessmentId, title, window, settings, summary: { status, parts, ms, lastAt, newFromPartner } }.

   Refusals reject with an Error whose message is one of REFUSALS; s/rec-words.js has a sentence for each. */
/** A refusal on its way: an Error that may carry the server's code and when to try again. */
type RecRefusal = Error & { code?: string; retryAfter?: number };

/** The answer of a split: the two halves, and whether it was already done. */
type RecSplit = { first: RecPart; second: RecPart; replayed?: boolean };

export const RecShape = (function () {
  const REFUSALS = [
    'locked', // sent already: Withdraw to change it
    'grading_started', // the teacher has started grading: it cannot be unsent or changed
    'closed', // the piece (or the class) takes no more work
    'uploading', // a part is still going up
    'nothing_to_send',
    'bad_link',
    'https_only',
    'not_yours',
    'not_in_group',
    'too_many_parts',
    'bad_split', // a split less than a second from either end of what the part keeps
    'not_audio',
    'class_full',
    'too_many',
    'revision_open',
    'not_found',
    'signed_out',
    'network',
    'not_ready',
    'kind_off', // the teacher turned off the kind being sent (a recording, a link) while the page was open
  ];
  /** A live half's code → the seam's.*/
  const FROM: Record<string, string> = {
    already_sent: 'locked',
    cannot_change: 'locked',
    work_closed: 'closed',
    send_off: 'closed',
    not_taking_work: 'closed',
    too_many_uploading: 'uploading',
    no_parts: 'nothing_to_send',
    bad_file: 'not_audio',
    gone: 'not_found',
    missing: 'network',
    card_stopped: 'signed_out',
    card_expired: 'signed_out',
    card_locked: 'signed_out',
    other_student: 'signed_out',
  };

  /** The seam's name for a refusal.*/
  function code(err: RecRefusal | string | null | undefined) {
    let c = typeof err === 'string' ? err : String((err && (err.code || err.message)) || '');
    c = FROM[c] || c;
    return REFUSALS.indexOf(c) >= 0 ? c : 'network';
  }

  /** The refusal as the screens get it: an Error named by the seam's code.*/
  function refusal(err: RecRefusal | string | null | undefined) {
    const e: RecRefusal = new Error(code(err));
    // The ticks changed: Send Your Work and the recording list are read again (s/send-ways.js).
    const W = window.SendWaysHeld;
    if (e.message === 'kind_off' && W) W.reread();
    e.code = e.message;
    if (err && (err as RecRefusal).retryAfter) e.retryAfter = (err as RecRefusal).retryAfter;
    return e;
  }

  function str(v: unknown, d: string) {
    return typeof v === 'string' ? v : d;
  }

  function part(p: RecPart) {
    const ms = Number(p && p.ms) || 0;
    return {
      id: String(p.id),
      name: str(p.name, ''),
      by: str(p.by, ''),
      speakers: Array.isArray(p.speakers) ? p.speakers.slice() : [],
      ms: ms,
      keep: Array.isArray(p.keep) && p.keep.length ? p.keep : [[0, ms]],
      peaks: Array.isArray(p.peaks) ? p.peaks : [],
      mime: str(p.mime, ''),
      at: str(p.at, ''),
      state: p.state === 'uploading' ? 'uploading' : 'ready',
      isNew: p.isNew === true,
    };
  }

  function revise(r: Partial<Recording> | null | undefined) {
    if (!r || r.status !== 'revise' || !r.revise) return null;
    return {
      sendBy: str(r.revise.sendBy, ''),
      fix: str(r.revise.fix, ''),
      returnedAt: r.revise.returnedAt || null,
    };
  }

  /** A Recording with every field the screens read.*/
  function recording(r: Partial<Recording> | null | undefined) {
    r = r || {};
    const status = ['draft', 'sent', 'returned', 'revise'].indexOf(r.status as string) >= 0 ? r.status : 'none';
    return Object.assign({}, r, {
      assessmentId: String(r.assessmentId || ''),
      title: str(r.title, ''),
      window: r.window === 'late' || r.window === 'closed' ? r.window : 'open',
      closesOn: r.window === 'closed' && /^\d{4}-\d{2}-\d{2}$/.test(r.closesOn || '') ? r.closesOn : null,
      parts: (Array.isArray(r.parts) ? r.parts : []).map(part),
      members: (Array.isArray(r.members) ? r.members : []).map((m: RecMember) => ({
        id: String(m.id),
        name: str(m.name, ''),
        initials: str(m.initials, ''),
      })),
      me: str(r.me, ''),
      status: status,
      sentAt: r.sentAt || null,
      sentBy: r.sentBy || null,
      link: r.link && r.link.url ? { url: String(r.link.url), at: r.link.at || null } : null,
      transcript: r.transcript || null,
      targetMs: r.targetMs == null ? null : Number(r.targetMs),
      targetPer: r.targetPer === 'each' ? 'each' : 'all',
      canUnsend: r.canUnsend === true,
      lastDevice: r.lastDevice === 'phone' || r.lastDevice === 'computer' ? r.lastDevice : null,
      revise: revise(Object.assign({}, r, { status: status })),
    });
  }

  /** A list row with every field the screens read.*/
  function listRow(x: Partial<RecListRow> | null | undefined) {
    x = x || {};
    const s: Partial<RecListRow['summary']> = x.summary || {};
    return Object.assign({}, x, {
      assessmentId: String(x.assessmentId || ''),
      title: str(x.title, ''),
      window: x.window === 'late' || x.window === 'closed' ? x.window : 'open',
      settings: x.settings || {},
      summary: {
        status: ['draft', 'sent', 'returned', 'revise'].indexOf(s.status as string) >= 0 ? s.status : 'none',
        parts: Number(s.parts) || 0,
        ms: Number(s.ms) || 0,
        lastAt: s.lastAt || null,
        newFromPartner: Number(s.newFromPartner) || 0,
      },
    });
  }

  /**
   * A live answer, by call, in the seam's shape.
   **/
  function answer(name: string, v: unknown) {
    if (name === 'list') return (Array.isArray(v) ? v : []).map(listRow);
    if (name === 'load' || name === 'send' || name === 'unsend' || name === 'sendLink')
      return recording(v as Partial<Recording>);
    if (name === 'addPart' || name === 'updatePart') return v ? part(v as RecPart) : v;
    if (name === 'splitPart')
      return v
        ? {
            first: part((v as RecSplit).first),
            second: part((v as RecSplit).second),
            replayed: !!(v as RecSplit).replayed,
          }
        : v;
    return v;
  }

  return {
    REFUSALS: REFUSALS,
    code: code,
    refusal: refusal,
    recording: recording,
    row: listRow,
    part: part,
    answer: answer,
  };
})();

window.RecShape = RecShape; // bridge until the classic files that read it import it
