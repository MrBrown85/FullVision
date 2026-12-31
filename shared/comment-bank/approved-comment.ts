/* The record kept with an approved comment. */
import { commentSource } from '../comment-source.ts';
import { seedFor } from './steps.ts';
import { _retiredClaiming } from './verify.ts';

/* With each approval the screen keeps what the comment was built from
   (term_rating.draft_meta): each sentence's id, part, step, text and
   whether the teacher edited it, the slot values it was filled with, the
   class sentences it used (closing, support, late work) as they were,
   and a hash of the gradebook facts. On a later visit staleness()
   compares that record with today's facts and class settings. Approved
   text is never rewritten here: it only says what changed and what is
   true now, and the teacher decides. */
export const CLASS_SENTENCE_STEPS: Record<string, string> = {
  closing: 'closer',
  support: 'support',
  late_work: 'lateWork',
};

const STEP_CLASS_SENTENCE: Record<string, string> = {
  closer: 'closing',
  support: 'support',
  lateWork: 'late_work',
};

/* JSON with every object's keys in order, so the same facts always give
   the same text. */
function _stable(v: unknown): string {
  if (Array.isArray(v)) return '[' + v.map(_stable).join(',') + ']';
  if (v && typeof v === 'object') {
    return (
      '{' +
      Object.keys(v)
        .sort()
        .filter(function (k) {
          return (
            (v as Record<string, unknown>)[k] !== undefined && typeof (v as Record<string, unknown>)[k] !== 'function'
          );
        })
        .map(function (k) {
          return JSON.stringify(k) + ':' + _stable((v as Record<string, unknown>)[k]);
        })
        .join(',') +
      '}'
    );
  }
  return JSON.stringify(v === undefined ? null : v);
}

/* Every piece given out in the class. */
export function _pieces(cid: string) {
  return commentSource().pieces(cid);
}

/* Each piece's mark in the report, by piece: 'work:<id>' { t: title, m: its
   level and % }, and 'missing:<title>' for work labelled Missing. What
   names the pieces that changed ("“Lab 3” was marked …"). */
export function marksOf(f: CbFacts) {
  const out: CbMarks = {};
  const titles: Record<string, string> = {};
  (f ? _pieces(f.cid) : []).forEach(function (a) {
    titles[a.id] = a.title;
  });
  ((f && f.work) || []).forEach(function (w) {
    out['work:' + w.id] = { t: w.title || '', m: [w.v, w.pct == null ? '' : w.pct].join('|') };
  });
  ((f && f.grade && f.grade.pieces) || []).forEach(function (p) {
    const k = 'work:' + p.id;
    if (out[k]) out[k].m += '|' + p.pct;
    else out[k] = { t: titles[p.id] || '', m: '|' + p.pct };
  });
  ((f && f.notHandedIn && f.notHandedIn.titles) || []).forEach(function (t) {
    out['missing:' + t] = { t: t, m: 'NS' };
  });
  return out;
}

/* A hash of the gradebook facts a comment is built from: every piece's
   mark, the Notes for the Report, the levels per competency, the record
   of work handed in, the course grade and the attendance. The student's
   answers, the habit ratings and the class settings are not in it. */
export function factsHash(f: CbFacts) {
  if (!f) return '';
  const g = f.grade || {};
  const text = _stable({
    marks: marksOf(f),
    notes: (f.work || []).map(function (w) {
      return [w.id, w.note || ''];
    }),
    comps: (f.comps || []).map(function (c) {
      return [c.id, c.start, c.now, c.level];
    }),
    record: f.record || null,
    overall: f.overall || 0,
    letter: f.letter || '',
    grade: [g.mode, g.letter, g.pct, g.basis, g.ieDeadline || '', g.marked || null],
    attendance: _attendanceFacts(f),
  });
  return 'h' + seedFor(text).toString(16) + '.' + seedFor(text.split('').reverse().join('')).toString(16);
}

/* The attendance in the facts' hash: this term's share (as before the year's
   totals), and the year's totals too when they differ. */
function _attendanceFacts(f: CbFacts) {
  const nn = function (v: unknown) {
    return v == null ? null : v;
  };
  const term = f.absentTerm === undefined ? [f.absent, f.late] : [f.absentTerm, f.lateTerm];
  const out = [nn(term[0]), nn(term[1])];
  if (f.absentTerm !== undefined && (nn(f.absent) !== out[0] || nn(f.late) !== out[1]))
    out.push(nn(f.absent), nn(f.late));
  return out;
}

function _clone<T>(v: T): T {
  return v == null ? v : JSON.parse(JSON.stringify(v));
}

/* The record kept with an approval, from the rows on screen (the
   Sentences card's: { id, step, text, edited, classLine, raw, prov,
   kept }). A row the teacher chose Keep as Approved on stays kept, and a
   class sentence they kept after an edit stays seen while the comment
   still uses it (opts.prev, the record before). opts: { approvedAt, prev,
   bank }. */
export function draftMeta(rows: CbRow[] | undefined, f: CbFacts, opts: CbOpts) {
  opts = opts || {};
  const bank = opts.bank || (globalThis.COMMENT_BANK as CbBank);
  const inBank: Record<string, boolean> = {};
  bank.sentences.concat(_retiredClaiming(bank)).forEach(function (s) {
    inBank[s.id] = true;
  });
  const sentences: CbMetaSentence[] = [];
  const slots: CbValues = {};
  const used: Record<string, string> = {};
  const keptBefore: Record<string, boolean> = {};
  ((opts.prev && opts.prev.sentences) || []).forEach(function (x) {
    if (x && x.kept) keptBefore[x.id + '\u0000' + x.text] = true;
  });
  (rows || []).forEach(function (r) {
    if (!r || !String(r.text || '').trim()) return;
    const x: CbMetaSentence = {
      id: String(r.id),
      part: (r.raw && r.raw.part) || (r.prov && r.prov.part) || null,
      step: r.step || null,
      text: String(r.text),
      edited: !!r.edited,
    };
    if (!r.edited && (r.kept || keptBefore[x.id + '\u0000' + x.text])) x.kept = true;
    // A sentence of the Earlier Comment stays one (not the teacher's).
    if (r.earlier) x.earlier = true;
    if (r.classLine) {
      x.class_line = true;
      const k = STEP_CLASS_SENTENCE[r.step as string];
      if (k && !r.edited) used[k] = String(r.text);
    } else if (!r.edited && r.prov && inBank[r.id as string]) {
      x.values = _clone(r.prov.values || {});
      x.sources = _clone(r.prov.sources || {});
      Object.keys(x.values as CbValues).forEach(function (k) {
        if (!/^when\./.test(k)) slots[k] = (x.values as CbValues)[k];
      });
    }
    sentences.push(x);
  });
  const out: CbMeta = {
    v: 1,
    sentences: sentences,
    slots: slots,
    class_sentences: used,
    facts_hash: factsHash(f),
    marks: marksOf(f),
    approved_at: opts.approvedAt || null,
  };
  // The pronouns the comment was written with, so a later change to the
  // student's pronouns is found when the comment is next opened.
  const p = f && f.pronouns;
  if (p && p.subj) {
    out.pronouns = {} as CbPronouns; // filled below from the facts' own pronouns
    ['subj', 'obj', 'poss', 'refl', 'verb', 'capSubj'].forEach(function (k) {
      if ((p as CbValues)[k] != null) (out.pronouns as CbValues)[k] = (p as CbValues)[k];
    });
  }
  // The name it calls the student by, so a later change (a preferred
  // name set in Edit Student) is found the same way.
  if (f && f.name) out.name = String(f.name);
  const prev = opts.prev || {};
  const seen: Record<string, string> = {};
  Object.keys(prev.class_seen || {}).forEach(function (k) {
    if (used[k] != null && (prev.class_sentences || {})[k] === used[k])
      seen[k] = (prev.class_seen as Record<string, string>)[k];
  });
  if (Object.keys(seen).length) out.class_seen = seen;
  return out;
}

/* The approved sentence ids a draft for the next report leaves out
   (draft()'s exclude): the bank sentences in the record, as approved,
   not the teacher's own. */
export function approvedIds(meta: Partial<CbMeta> | null | undefined) {
  return ((meta && meta.sentences) || [])
    .filter(function (x) {
      return x && x.id && !x.edited && !x.class_line && !/^(text|class):/.test(String(x.id));
    })
    .map(function (x) {
      return String(x.id);
    });
}
