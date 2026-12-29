// @ts-check
/* split-scan-model.ts — Split a Scan on the phone: the parts with no DOM (B7).

   The phone's Split a Scan (teacher-mobile/split-scan.ts) does what the
   desktop's Split the Scan and Add Work for the Class do. Two of the
   desktop's own modules do it here too. They hold no data and ask for none:
   - AddWorkSplitModel (teacher/add-work-split-model.ts): the pages, the
     blank ones, the cuts, the names, matches() for the name box;
   - AddWorkStage (teacher/add-work-stage.ts): one student, one write.
   Who is listed and what each has in come from data-api/addWork.ts.
   This file holds only what the phone adds: which assessment comes first,
   what Return in a name box takes, the stage built from the named pieces,
   and the pieces taken off the scan once their students' work is added.

   MSplitScanModel.assessments(cid)          the pieces offered, most Not In first.
   MSplitScanModel.students(cid, aid)        who can be named on a piece.
   MSplitScanModel.typed(list, text)         what Return takes.
   MSplitScanModel.stageFor(cid, aid, m, list, choices)  the named pieces staged.
   MSplitScanModel.settle(m, sent)           the added students' pieces leave the scan. */
import { readReceivers, readWorkIn, type WorkIn } from '../data-api/addWork.ts';
import { type Assessment, readAssessments } from '../data-api/assessments.ts';
import { type AssessmentId, type ClassId, toAssessmentId, toClassId, toStudentId } from '../data-api/ids.ts';
import { readStudents } from '../data-api/students.ts';
import { AddWorkSplitModel } from '../teacher/add-work-split-model.ts';
import { AddWorkStage } from '../teacher/add-work-stage.ts';

/** A student as the name box finds them: by the name they go by, or the one they are registered under. */
export interface ScanStudent {
  id: string;
  firstName: string;
  lastName: string;
  preferred?: string;
}

/** An assessment a scan can be split into. */
export interface ScanOffered {
  a: Assessment;
  /** How many of its students have nothing in. */
  notIn: number;
  students: number;
}

export type ScanStage = ReturnType<typeof AddWorkStage.stage>;

/** The progress of Add Work: busy while writing, stopped when it could not go on. */
interface ScanRun {
  busy: boolean;
  line?: string;
  said: string;
  stopped: unknown;
}

/** The open screen's state. m, file and stage are null before the scan is read; the code asks for them only after. */
export interface ScanState {
  cid: ClassId;
  aid: AssessmentId | '';
  phase: 'pick' | 'reading' | 'split' | 'check' | 'done';
  file: File | null;
  said: string;
  read: number;
  total: number;
  step: 'read' | 'blank';
  m: AwsModel;
  list: ScanStudent[];
  byId: Record<string, ScanStudent>;
  thumbs: Record<string, AwsHeld>;
  /** failed names the page a crop could not be made from. */
  crops: Record<string, { page: AwsPage | null; url: string; failed?: AwsPage }>;
  turning: Record<string, boolean>;
  choices: Record<string, string>;
  stage: ScanStage | null;
  /** What each student had in when the check step showed it: Replace Them takes only that. */
  had: Record<string, WorkIn | null>;
  firsts: Record<string, number>;
  run: ScanRun | null;
  added: number;
  note: string;
  asking: boolean;
  root: HTMLElement;
  /** Aborted as the screen closes. */
  open: AbortController;
  switching?: boolean;
  cropping?: boolean;
  drawnPhase?: string;
}

/** "1 page", "3 pages". */
export const counted = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/* Everyone the class page lists for the piece: in last-name order, a pair or
   group still graded together left out. */
function students(cid: ClassId, aid: AssessmentId): ScanStudent[] {
  const byId = new Map(readStudents(cid, 'lastName').map(st => [st.id, st]));
  return (readReceivers(cid, aid) ?? []).flatMap(({ studentId }) => {
    const st = byId.get(studentId);
    if (!st) return [];
    const { id, firstName, lastName, name, shortName } = st;
    return { id, firstName, lastName, preferred: name === `${firstName} ${lastName}`.trim() ? '' : shortName };
  });
}

/* The assessments a scan can be split into, each with how many of its listed
   students have nothing in. Most Not In first; then the latest date; then
   the class's own order. A pair or group piece can leave nobody to list. */
function assessments(cid: string): ScanOffered[] {
  if (!cid) return [];
  const classId = toClassId(cid);
  const out = readAssessments(classId).flatMap(a => {
    const list = readReceivers(classId, a.id);
    if (!list || (!list.length && a.together)) return [];
    return { a, notIn: list.filter(({ work }) => !work).length, students: list.length };
  });
  return out.sort((x, y) => {
    if (y.notIn !== x.notIn) return y.notIn - x.notIn;
    return x.a.assigned === y.a.assigned ? 0 : x.a.assigned < y.a.assigned ? 1 : -1;
  });
}

/* Return in a name box: a student only when the letters fit exactly one
   listed student (a match is taken only when it is certain; anything
   else is offered as buttons to tap). Empty text takes no one. → the
   student's id, or ''. */
function typed(list: ScanStudent[] | undefined, text: string): string {
  const all = AddWorkSplitModel.matches(list || [], text, {});
  return all.length === 1 ? all[0].id : '';
}

/** As the stage has it. */
const hadOf = (work: WorkIn | null): 'none' | 'paper' | 'work' => (work ? (work.isOnPaper ? 'paper' : 'work') : 'none');

/* The named pieces of the scan, placed on their students in a new stage
   (AddWorkStage.stage), in the class list's order. choices: sid → the
   teacher's choice for a student who already has work ('add', 'replace',
   'skip'), kept while the screen is open. → { stage, had: { sid: what is in
   }, placed: [sid], refused: [sid], firsts: { staged piece id: its first
   page's number } }: refused when a student's pieces would pass 30 pages. */
function stageFor(
  cid: string,
  aid: string,
  m: AwsModel,
  list: ScanStudent[] | undefined,
  choices: Record<string, string> = {},
) {
  const had: Record<string, WorkIn | null> = {};
  for (const { id } of list || []) had[id] = readWorkIn(toClassId(cid), toStudentId(id), toAssessmentId(aid));
  const stage = AddWorkStage.stage((list || []).map(({ id }) => ({ id, had: hadOf(had[id]) })));
  const placed: string[] = [];
  const refused: string[] = [];
  const firsts: Record<string, number> = {};
  m.pieces().forEach(p => {
    if (!p.sid) return;
    const res = stage.place(p.sid, {
      from: 'Scan, ' + (p.first === p.last ? 'page ' + p.first : 'pages ' + p.first + '–' + p.last),
      pages: p.nos.map(no => (m.page(no) as AwsSlot).page),
    });
    if (res.ok) {
      firsts[res.piece.id] = p.first;
      if (!placed.includes(p.sid)) placed.push(p.sid);
    } else if (!refused.includes(p.sid)) refused.push(p.sid);
  });
  placed.forEach(sid => {
    const c = choices[sid];
    if (c && stage.choices(sid).includes(c)) stage.choose(sid, c);
  });
  return { stage, had, placed, refused, firsts };
}

const pieceAt = (m: AwsModel, first: number) => m.pieces().find(p => p.first === first) || null;

/* After Add Work: the pieces of the students whose work was added
   (sent: sid → true) leave the scan, with the blank pages between them;
   every other piece keeps its name. → the page numbers that left. */
function settle(m: AwsModel, sent: Record<string, boolean> = {}): number[] {
  const named = m.pieces().filter(p => p.sid);
  if (!named.some(p => sent[p.sid])) return [];
  const keep = named.filter(p => !sent[p.sid]).map(({ first, sid }) => ({ first, sid }));
  const before = m.pages().map(pg => pg.no);
  const nameKept = (nameOf: (sid: string) => string) =>
    keep.forEach(({ first, sid }) => {
      const p = pieceAt(m, first);
      if (p) m.name(p.at, nameOf(sid));
    });
  // Only the added students' pieces are named while they are taken.
  nameKept(() => '');
  m.take();
  nameKept(sid => sid);
  const now = new Set(m.pages().map(pg => pg.no));
  return before.filter(no => !now.has(no));
}

export const MSplitScanModel = { assessments, students, typed, stageFor, settle };

window.MSplitScanModel = MSplitScanModel; // bridge until the classic files that read it import it
