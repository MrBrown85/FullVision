// Preview as Student on the Mac (scripts/teacher-pack/preview-page.mjs). The app's engine has the class and no page to draw
// on; its web view has a page and nothing in it. So the web view runs the same data layer, given what the engine holds of
// the one class, and draws the student's page with the student's own code. It has no network and saves nothing: what it
// opens as it goes, a picture or a quiz, it asks the engine for.
import { fieldsOf, listOf, textOf } from './check.ts';
import { BEST, readClassState, tellClassState } from './classes.ts';
import type { ClassId, StudentId } from './ids.ts';
import { toClassId } from './ids.ts';
import './layer.ts';
import { loadLeftOut } from './leftOut.ts';
import { bumpGradeData } from '../shared/grade-version.ts';
import { getAssessments } from '../shared/data-assessments.ts';
import { _bltMem, bulletinsOffered, getBulletinPage, refreshBulletins } from '../shared/data-bulletins.ts';
import { _fbCourseHere, _fbCourseRow, _fbRead, _fbRows } from '../shared/data-feedback-live.ts';
import { openAssessmentHandoutFile, openAssessmentHandoutPage } from '../shared/data-handout-files.ts';
import { _qlPending } from '../shared/data-quiz-later.ts';
import { _qtHeld, loadQuizTries } from '../shared/data-quiz-tries.ts';
import { _quizHeld, _quizProbe, loadQuiz, probeQuizzes } from '../shared/data-quizzes.ts';
import { _spoHere, _spoRead, _spoServer } from '../shared/data-reflect.ts';
import {
  _gradeReturnsLoadedFor,
  _gradeReturnsReadThisSession,
  _serverStudentPage,
} from '../shared/data-returned-read.ts';
import {
  _workAssessHere,
  _workCourseHere,
  _workCourseRow,
  _workRead,
  _workServer,
} from '../shared/data-student-work.ts';
import { COURSES } from '../shared/data.ts';
import { openStudentWorkPage } from '../shared/data-student-work.ts';

/** What is read from the server and held only while the app is open, by class. */
const BY_CLASS = {
  _bltMem,
  _fbCourseHere,
  _fbCourseRow,
  _fbRead,
  _fbRows,
  _gradeReturnsLoadedFor,
  _gradeReturnsReadThisSession,
  _quizProbe,
  _serverStudentPage,
  _spoHere,
  _spoRead,
  _spoServer,
  _workCourseHere,
  _workCourseRow,
  _workRead,
  _workServer,
};
/** The same, by assessment. */
const BY_PIECE = { _qlPending, _quizHeld, _qtHeld, _workAssessHere };

const only = (held: unknown, classId: ClassId): Readonly<Record<string, unknown>> => {
  const all = fieldsOf(held);
  return classId in all ? { [classId]: all[classId] } : {};
};

const cache = () => fieldsOf(Reflect.get(window, '_cache'));

/** The class as the engine holds it, as text. What it keeps on the device the app copies itself. */
export function takePreview(classId: ClassId): string {
  const each = (all: object, of: (held: unknown) => unknown) =>
    Object.fromEntries(Object.entries(all).map(([name, held]) => [name, of(held)]));
  return JSON.stringify({
    isSignedIn: Reflect.get(window, '_useSupabase') === true,
    state: { [classId]: readClassState(classId) },
    courses: only(COURSES, classId),
    cache: each(cache(), held => only(held, classId)),
    byClass: each(BY_CLASS, held => only(held, classId)),
    byPiece: each(BY_PIECE, held => held),
  });
}

/** The same for one student's page, with what says who a piece is not for: quiz tries come only when they are asked for. */
export async function takePreviewOf(classId: ClassId, studentId: StudentId): Promise<string> {
  await loadLeftOut(classId, studentId, listOf(getAssessments(classId)));
  return takePreview(classId);
}

/** Puts it in the page's own data layer. */
export function givePreview(memory: unknown): void {
  const { isSignedIn, state, courses, cache: held, byClass, byPiece } = fieldsOf(memory);
  const put = (into: object, from: unknown) => {
    for (const [name, held] of Object.entries(fieldsOf(into)))
      if (held && typeof held === 'object') Object.assign(held, fieldsOf(from)[name]);
  };
  Reflect.set(window, '_useSupabase', isSignedIn === true);
  Object.assign(COURSES, courses);
  put(cache(), held);
  put(BY_CLASS, byClass);
  put(BY_PIECE, byPiece);
  // A copy that replaces another was not saved here, so nothing else says the grades worked out before are old.
  bumpGradeData();
  // Whether it loaded, was checked or failed, as the app last knew it: here nothing loads.
  for (const [id, now] of Object.entries(fieldsOf(state)))
    tellClassState(toClassId(id), BEST.find(each => each === now) ?? 'coming');
}

type Opened = { readonly url: string } | null;

async function openBulletinPage(classId: ClassId, file: unknown, at: unknown): Promise<unknown> {
  const opened: unknown = await Reflect.apply(getBulletinPage, undefined, [classId, file, at]);
  return opened;
}

/** What the preview may ask for as it goes. Each reads. */
const ANSWERS: Readonly<Record<string, (classId: ClassId, asked: readonly unknown[]) => Promise<unknown>>> = {
  openStudentWorkPage: (classId, [file, size]) => {
    const { path, thumb_path } = fieldsOf(file);
    return openStudentWorkPage(classId, { path: textOf(path), thumb_path: textOf(thumb_path) }, textOf(size));
  },
  openAssessmentHandoutPage: (classId, [id, at]) => openAssessmentHandoutPage(classId, textOf(id), Number(at)),
  openAssessmentHandoutFile: async (classId, [id]) => {
    const { kind, title, blob } = fieldsOf(await openAssessmentHandoutFile(classId, textOf(id)));
    return blob instanceof Blob ? { kind, title, url: URL.createObjectURL(blob) } : null;
  },
  getBulletinPage: (classId, [id, at]) => {
    const files = listOf(fieldsOf(_bltMem[classId])['list']).flatMap(one => listOf(fieldsOf(one)['files']));
    const file = files.find(each => fieldsOf(each)['id'] === id);
    const paths = listOf(fieldsOf(file)['paths']);
    return paths.length ? openBulletinPage(classId, file, at) : NOTHING;
  },
  refreshBulletins: async classId => {
    if (bulletinsOffered(classId)) await refreshBulletins(classId);
    return only(_bltMem, classId);
  },
  probeQuizzes: async classId => ((await probeQuizzes(classId)) ? only(_quizProbe, classId) : null),
  loadQuiz: (classId, [id]) => loadQuiz(classId, textOf(id)),
  loadQuizTries: (classId, [id]) => loadQuizTries(classId, textOf(id)),
};
const NOTHING: Promise<Opened> = Promise.resolve(null);

/** One answer, as text. `asked`: a list, as text. A picture's `url` is the app's to read (Engine+Files.swift). */
export async function answerPreview(classId: ClassId, name: string, asked: string): Promise<string> {
  const list: unknown = JSON.parse(asked);
  const answer = Object.hasOwn(ANSWERS, name) ? await ANSWERS[name]?.(classId, listOf(list)) : null;
  return JSON.stringify(answer ?? null);
}

const HOLDS: Readonly<Record<string, object>> = {
  loadQuiz: _quizHeld,
  loadQuizTries: _qtHeld,
  refreshBulletins: _bltMem,
  probeQuizzes: _quizProbe,
};

/** Puts what a question to the engine brought where the page's data layer looks for it. `id`: a quiz's, '' for a class's. */
export function holdPreview(name: string, id: string, answer: unknown): void {
  const into = HOLDS[name];
  if (into && answer) Object.assign(into, id ? { [id]: answer } : answer);
}
