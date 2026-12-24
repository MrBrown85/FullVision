// A student with marks, made for a test, and a comment to work on.
import type { Competency, Facts, Piece } from '../../../data-api/commentEngine.ts';
import { engine } from '../../../data-api/commentEngine.ts';
import type { CommentRecord } from '../../../data-api/commentSaved.ts';
import { toClassId, toStudentId } from '../../../data-api/ids.ts';
import type { Desk } from '../model/desk.ts';
import type { Row } from '../model/rows.ts';

export const PLACE = { classId: toClassId('made'), studentId: toStudentId('noor'), report: 2 };

export function madeSkill(id: string, name: string, level: number, pieces = 4): Competency {
  const scores = Array.from({ length: pieces }, (_, i) => ({
    id: `w${i}`,
    v: level,
    d: `2026-10-0${i + 1}`,
    title: `Work ${i}`,
  }));
  return { id, name, bankId: null, level, scores, termScores: scores, start: level, now: level, since: '', iCans: [] };
}
export const madePiece = (id: string, title: string, v: number): Piece => ({
  id,
  title,
  v,
  d: '2026-10-01',
  pct: v * 25,
  note: '',
});

const PRONOUNS = { subj: 'she', obj: 'her', poss: 'her', refl: 'herself', verb: 's', capSubj: 'She', onFile: true };

/** Noor, she/her, with a B in a History class. */
export const madeFacts = (more: Partial<Facts> = {}): Facts => ({
  cid: 'made',
  sid: 'noor',
  name: 'Noor',
  first: 'Noor',
  course: 'History 12',
  family: 'socials',
  pronouns: PRONOUNS,
  pronounsOnFile: true,
  comps: [madeSkill('sig', 'Significance', 3.5), madeSkill('evi', 'Evidence', 2)],
  work: [madePiece('w0', 'Research Poster', 4), madePiece('w1', 'Map Quiz', 3)],
  record: { total: 10, handed: 10, late: 0, missing: 0 },
  notHandedIn: { count: 0, titles: [], groups: [] },
  missingOutsideTerm: 0,
  lastReport: null,
  voice: { entries: [], profile: null, good: '', hard: '', goal: '', goalStatus: '', plan: '', private: '' },
  confidence: [],
  overall: 3,
  standing: 'Proficient',
  letter: 'B',
  grade: {
    mode: 'letter',
    letter: 'B',
    pct: 75,
    next: { min: 86, letter: 'A' },
    pieces: [],
    termPieces: [],
    basis: 'grade',
    ieDeadline: '',
    ieDeadlineOk: false,
    ieAllowed: true,
    marked: { mine: 10, all: 10 },
    ell: false,
    iep: false,
  },
  levelText: level => `level ${level}`,
  defaultFocusId: null,
  focusId: null,
  bestPickId: null,
  strengthPickId: null,
  absent: null,
  late: null,
  habits: {},
  enrolled: '',
  classStart: '',
  termStart: '',
  classLines: { support: [], pick: null, languageGoals: [], goalPick: null, closing: '', late: '' },
  ...more,
});

interface Asks {
  readonly facts?: Partial<Facts>;
  readonly rows?: readonly Row[];
  readonly habits?: Readonly<Record<string, number>>;
  readonly record?: CommentRecord;
  readonly isApproved?: boolean;
}

/** Once the engine is in (`loadCommentEngine`). */
export function madeDesk({ facts: more = {}, rows = [], habits = {}, record, isApproved = false }: Asks = {}): Desk {
  const facts = madeFacts(more);
  const words = rows.map(({ text }) => text).join(' ');
  return {
    place: PLACE,
    facts,
    saved: {
      words,
      approvedAt: isApproved ? '2026-12-01T19:00:00Z' : '',
      basis: 'grade',
      deadline: '',
      habits,
      piece: null,
      focus: '',
      record: record ?? null,
    },
    context: engine().contextOf(facts, { habits: { ...habits } }),
    words,
    isApproved,
    path: engine().CommentBank.reportPath(facts),
    answers: [],
    oldPronouns: null,
    readAt: 0,
    rows,
    seed: null,
    isOrdered: false,
    pronouns: facts.pronouns,
  };
}
