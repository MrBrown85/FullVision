// The page whole, from one moment: its state, who it shows and the tab that is open. The web page and the Mac's both ask
// this. It only reads: opening the class, asking for what was sent (`lookForSent`) and keeping the last tab are the
// screen's to do.
import { may } from '../../../data-api/access.ts';
import { kept } from '../../../data-api/changes.ts';
import type { ClassState } from '../../../data-api/classes.ts';
import { firstIdOf, readClass, readClassState } from '../../../data-api/classes.ts';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import { studentIdNow } from '../../../data-api/ids.ts';
import { openClassId } from '../../../data-api/open.ts';
import type { StudentFigures } from '../../../data-api/studentPage.ts';
import { readLastTab, readStudentFigures } from '../../../data-api/studentPage.ts';
import type { Student } from '../../../data-api/students.ts';
import { readStudents } from '../../../data-api/students.ts';
import type { StudentFact, StudentTag } from './header.ts';
import { commentsAddress, factsOf, pageAddress, tagsOf } from './header.ts';
import type { StudentPageLink, StudentTab, StudentTabId } from './tabs.ts';
import { openTab, tabsOf } from './tabs.ts';

/** notFound: no such class or student. archived: its class is. closed: another class is open, so open this one. coming:
 * on its way. failed: it didn't load. */
type StudentPageState = 'found' | 'notFound' | 'archived' | 'closed' | 'coming' | 'failed';

type StudentNotice = 'failed' | 'unchecked';

export interface StudentPageShown {
  readonly student: Student;
  /** Beside the name, in order. */
  readonly tags: readonly StudentTag[];
  /** Under it, in order. */
  readonly facts: readonly StudentFact[];
  readonly figures: StudentFigures;
  readonly tabs: readonly StudentTab[];
  readonly tab: StudentTabId;
  /** The students either side of them, by last name. Null at an end. */
  readonly before: Student | null;
  readonly after: Student | null;
  /** Write Comments, in today's FullVision. */
  readonly comments: string;
}

export interface StudentPageRead {
  /** The class by the id it has now. */
  readonly classId: ClassId;
  readonly state: StudentPageState;
  /** What to say above `shown`, which may then not be all there is, work owed included. failed: `classFailed` and its why,
   * with Try Again, which is `trySavingAgain`. unchecked: `checking`. */
  readonly notice: StudentNotice | null;
  /** The same page in today's FullVision, at the open tab, or the one the link names while none is: for View as Student and
   * Edit Student too. */
  readonly today: string;
  /** Null unless they are found. */
  readonly shown: StudentPageShown | null;
}

/** No evidence, and no letter, may be only that the marks haven't come. */
const knownGrade = ({ level, letter }: StudentFigures) => ({
  level: level?.level ? level : null,
  letter: letter?.percent === '—' ? null : letter,
});

function shownOf(classId: ClassId, studentId: StudentId, isWhole: boolean, link: readonly string[]) {
  const students = readStudents(classId, 'lastName');
  const at = students.findIndex(({ id }) => id === studentId);
  const student = students[at];
  if (!student) return null;
  const figures = readStudentFigures(classId, studentId);
  const [tab = '', observation = '', last = '', hadWork] = link;
  return {
    student,
    tags: tagsOf(student.designations),
    facts: factsOf(student, figures.birthday),
    figures: isWhole ? figures : { ...figures, ...knownGrade(figures) },
    tabs: tabsOf(figures, isWhole),
    tab: openTab({ tab, observation, last, hasWork: figures.work !== null, hadWork: hadWork === 'yes' }),
    before: students[at - 1] ?? null,
    after: students[at + 1] ?? null,
    comments: commentsAddress(classId, studentId),
  };
}

type NotOpen = 'notFound' | 'archived' | 'closed';

const pageOf = kept(
  (classId: ClassId, studentId: StudentId, now: ClassState | NotOpen, ...link: readonly string[]): StudentPageRead => {
    // As ClassState has it: only these two may say there is none, a student among them.
    const isWhole = now === 'here' || now === 'offline';
    const isOpen = now !== 'notFound' && now !== 'archived' && now !== 'closed';
    const shown = isOpen ? shownOf(classId, studentId, isWhole, link) : null;
    const absent = isWhole ? 'notFound' : now === 'unchecked' ? 'coming' : now;
    return {
      classId,
      state: shown ? 'found' : absent,
      notice: now === 'failed' || now === 'unchecked' ? now : null,
      today: pageAddress(classId, studentId, shown?.tab ?? link[0], link[1]),
      shown,
    };
  },
);

/** The page a link leads to. A class or a student made a moment ago is followed to the id the server gives them. */
export function readStudentPage(classNamed: ClassId, studentId: StudentId, link: StudentPageLink): StudentPageRead {
  const open = openClassId();
  const classId = open && firstIdOf(open) === classNamed ? open : classNamed;
  const now = (): ClassState | NotOpen => {
    if (!may(classId, 'view')) return 'notFound';
    // Never the open one (shared/data-course-list.ts, getActiveCourse), so it would never be done opening.
    if (readClass(classId)?.archived) return 'archived';
    return classId === open ? readClassState(classId) : 'closed';
  };
  // What follows can change with no change to the data, so it is asked each time and not kept.
  const [state, last, hadWork] = [now(), readLastTab(), link.hadWork ? 'yes' : ''];
  return pageOf(classId, studentIdNow(studentId), state, link.tab, link.observation, last, hadWork);
}
