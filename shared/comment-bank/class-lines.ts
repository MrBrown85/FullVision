/* The lines a teacher chose for a class and a student: support, Language Goals, closing and late work. */
import { commentSource } from '../comment-source.ts';
import { reportPath } from './report-path.ts';
import { SUPPORT_LINES } from './support-lines.ts';

/* Lines for a student assessed on language goals (reporting_basis
   'language_goals'): FullVision has no language-proficiency facts, so
   no rule selects one. The teacher ticks the lines used in a class and
   picks one per student from the Language Goals row; the comment leaves
   the sentence out until one is picked. Each says what the student can
   do in English and one next step, never the designation (the fixed
   Statement says that). Templates: {He} and both verb forms, filled by
   the realiser like a bank sentence. Adapted 2026-11-01 from the
   school's ELL comment sheet (`src` "GHS <code>";
   docs/comment-bank-school-codes.md). */
const LANGUAGE_GOAL_LINES: CbGoalDef[] = [
  {
    id: 'lg-discussions',
    text: '{He} can follow class discussions in English and join small-group talk; the next step is one idea in whole-class talk.',
    src: 'GHS 303, 304',
  },
  {
    id: 'lg-speaks',
    text: '{He} can say new words in English after hearing them; the next step is using them in a sentence.',
    src: 'GHS 302',
  },
  {
    id: 'lg-instructions',
    text: '{He} can follow spoken instructions in English; the next step is requesting a repeat when one step is unclear.',
    src: 'GHS 309',
  },
  {
    id: 'lg-one-step',
    text: '{He} can follow spoken instructions in English one step at a time; the next step is two steps given together.',
    src: 'GHS 308',
  },
  {
    id: 'lg-vocabulary',
    text: '{He} can use new words from class in {his} writing; the next step is reviewing the new words each week.',
    src: 'GHS 310',
  },
  {
    id: 'lg-reads-aloud',
    text: '{He} can read a text aloud in English; the next step is answering a question about what it says.',
    src: 'GHS 311',
  },
  {
    id: 'lg-in-time',
    text: '{He} can complete assignments in English in the time given; the next step is adding more detail to {his} answers.',
    src: 'GHS 313',
  },
  {
    id: 'lg-extra-time',
    text: '{He} can complete assignments in English; the next step is finishing one in the time given.',
    src: 'GHS 314',
  },
  {
    id: 'lg-with-support',
    text: '{He} can complete assignments in English after asking one question; the next step is completing one without asking.',
    src: 'GHS 312',
  },
  {
    id: 'lg-writing',
    text: '{His} writing in English has grown this term; the next step is a paragraph with one clear main idea.',
    src: 'GHS 315',
  },
  {
    id: 'lg-takes-part',
    text: '{He} [takes|take] part in class by speaking in English; the next step is taking part in writing as well.',
    src: 'GHS 307',
  },
  {
    id: 'lg-translation',
    text: '{He} can follow instructions in English when written as well as spoken; the next step is spoken instructions alone.',
    src: 'GHS 317',
  },
  {
    id: 'lg-reading',
    text: '{He} can read short texts in English; the next step is a longer text with a question about it.',
    src: 'GHS 319, 321',
  },
  {
    id: 'lg-listening',
    text: '{He} can follow English spoken slowly in class; the next step is following it at the usual pace.',
    src: 'GHS 320',
  },
  {
    id: 'lg-outside',
    text: '{He} can speak, read and write in English in class; the next step is using English with others between lessons.',
    src: 'GHS 306',
  },
];

/* The support lines on offer for a kind of class, in order. */
function supportLinesFor(family: string) {
  return SUPPORT_LINES.filter(function (l) {
    return !l.families || l.families.indexOf(family) >= 0;
  });
}

/* A class's comment settings, kept in its report settings (report_config,
   under blocks_config.commentSettings): the support lines it ticked and
   wrote, each student's own pick per report ({ termId: { sid: line id or
   'none' } }), and the closing sentence. The late-work line is the class's Late Work Policy. */
export function classSettings(cid: string) {
  type Own = { id: unknown; text: unknown }[];
  type Picks = Record<string, Record<string, unknown>>;
  const cs = commentSource().course(cid).settings as {
    supportChosen?: unknown[];
    supportOwn?: Own;
    supportFor?: Picks;
    languageGoalsChosen?: unknown[];
    languageGoalsOwn?: Own;
    languageGoalsFor?: Picks;
    closing?: unknown;
  };
  return {
    supportChosen: Array.isArray(cs.supportChosen) ? cs.supportChosen.map(String) : [],
    supportOwn: Array.isArray(cs.supportOwn)
      ? cs.supportOwn.filter(function (l: { id: unknown; text: unknown }) {
          return l && l.id && String(l.text || '').trim();
        })
      : [],
    supportFor: cs.supportFor && typeof cs.supportFor === 'object' ? cs.supportFor : {},
    // The Language Goals list (LANGUAGE_GOAL_LINES): the lines ticked for
    // the class, the teacher's own, and each student's pick per report.
    languageGoalsChosen: Array.isArray(cs.languageGoalsChosen) ? cs.languageGoalsChosen.map(String) : [],
    languageGoalsOwn: Array.isArray(cs.languageGoalsOwn)
      ? cs.languageGoalsOwn.filter(function (l: { id: unknown; text: unknown }) {
          return l && l.id && String(l.text || '').trim();
        })
      : [],
    languageGoalsFor: cs.languageGoalsFor && typeof cs.languageGoalsFor === 'object' ? cs.languageGoalsFor : {},
    closing: String(cs.closing || '').trim(),
  };
}

/* The class's checklist: the lines on offer for its kind of class, then
   the teacher's own, each { id, text, fits, own, on }. */
export function supportChecklist(cid: string, family: string) {
  const cs = classSettings(cid);
  const on = function (id: unknown) {
    return cs.supportChosen.indexOf(String(id)) >= 0;
  };
  return supportLinesFor(family)
    .map(function (l) {
      return { id: l.id, text: l.text, fits: l.fits.slice(), own: false, on: on(l.id) };
    })
    .concat(
      cs.supportOwn.map(function (l: { id: unknown; text: unknown }) {
        return { id: String(l.id), text: String(l.text).trim(), fits: [], own: true, on: on(l.id) };
      }),
    );
}

/* The class's Language Goals checklist: the built-in lines, then the
   teacher's own, each { id, text, own, on }. */
export function languageGoalsChecklist(cid: string) {
  const cs = classSettings(cid);
  const on = function (id: unknown) {
    return cs.languageGoalsChosen.indexOf(String(id)) >= 0;
  };
  return LANGUAGE_GOAL_LINES.map(function (l) {
    return { id: l.id, text: l.text, own: false, on: on(l.id) };
  }).concat(
    cs.languageGoalsOwn.map(function (l: { id: unknown; text: unknown }) {
      return { id: String(l.id), text: String(l.text).trim(), own: true, on: on(l.id) };
    }),
  );
}

export function _lateLine(cid: string) {
  return String(commentSource().course(cid).lateWorkPolicy || '').trim();
}

/* What the comment needs of the class's lines for one student this
   report: { support: the ticked lines, pick: this student's own pick
   (a line id, 'none' to leave the sentence out, or null), languageGoals:
   the ticked Language Goals lines, goalPick: this student's pick among
   them (a line id or null), closing, late }. Teacher text is
   used exactly as typed. */
/** @type {(cid: string, sid: string, termId: string, family: string) => CbClassLines} */
export function classLines(cid: string, sid: string, termId: string, family: string): CbClassLines {
  const cs = classSettings(cid);
  const picks = (termId && cs.supportFor[termId]) || {};
  const pick = picks[sid] != null ? String(picks[sid]) : null;
  const goalPicks = (termId && cs.languageGoalsFor[termId]) || {};
  const goalPick = goalPicks[sid] != null ? String(goalPicks[sid]) : null;
  return {
    support: supportChecklist(cid, family).filter(function (l) {
      return l.on;
    }),
    pick: pick,
    languageGoals: languageGoalsChecklist(cid).filter(function (l) {
      return l.on;
    }),
    goalPick: goalPick,
    closing: cs.closing,
    late: _lateLine(cid),
  };
}

/* The Language Goals line in this student's comment: their own pick for
   this report among the class's ticked lines, else null (no rule picks
   one; the row asks the teacher to). Only on the language-goals path.
   { line, mine: true }. */
export function languageGoalChoice(f: CbFacts) {
  const cl = (f && f.classLines) || {};
  if (reportPath(f) !== 'language_goals' || !cl.goalPick) return null;
  const line = (cl.languageGoals || []).find(function (l) {
    return l.id === cl.goalPick;
  });
  return line ? { line: line, mine: true } : null;
}
