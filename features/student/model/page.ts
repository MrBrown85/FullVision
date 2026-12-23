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
import { neighbours } from './header.ts';
import type { StudentTab, StudentTabId } from './tabs.ts';
import { openTab, tabsOf } from './tabs.ts';

/** notFound: no such class or student. archived: its class is. closed: another class is open, so open this one. coming:
 * on its way. failed: it didn't load. */
type StudentPageState = 'found' | 'notFound' | 'archived' | 'closed' | 'coming' | 'failed';

export interface StudentPageShown {
  readonly student: Student;
  readonly figures: StudentFigures;
  readonly tabs: readonly StudentTab[];
  readonly tab: StudentTabId;
  /** The students either side of them, by last name. Null at an end. */
  readonly before: Student | null;
  readonly after: Student | null;
}

interface StudentPageRead {
  /** The class by the id it has now. */
  readonly classId: ClassId;
  readonly state: StudentPageState;
  /** Null unless they are found. */
  readonly shown: StudentPageShown | null;
}

interface StudentPageLink {
  /** The tab and the observation the link names, '' for none. */
  readonly tab: string;
  readonly observation: string;
  /** Whether the Work tab has shown since the page opened, which the screen remembers. */
  readonly hadWork: boolean;
}

/** With no such student in what this device has. Only a class known to be whole can say they aren't in it. */
const ABSENT: Readonly<Record<ClassState, StudentPageState>> = {
  here: 'notFound',
  offline: 'notFound',
  failed: 'failed',
  coming: 'coming',
  unchecked: 'coming',
};

const shownOf = kept((classId: ClassId, studentId: StudentId, ...link: readonly string[]): StudentPageShown | null => {
  const students = readStudents(classId, 'lastName');
  const student = students.find(({ id }) => id === studentId);
  if (!student) return null;
  const figures = readStudentFigures(classId, studentId);
  const [tab = '', observation = '', last = '', hadWork] = link;
  return {
    student,
    figures,
    tabs: tabsOf(figures),
    tab: openTab({ tab, observation, last, hasWork: figures.work !== null, hadWork: hadWork === 'yes' }),
    ...neighbours(students, studentId),
  };
});

const pageOf = kept(
  (classId: ClassId, studentId: StudentId, state: ClassState, ...link: readonly string[]): StudentPageRead => {
    const shown = shownOf(classId, studentId, ...link);
    return { classId, state: shown ? 'found' : ABSENT[state], shown };
  },
);

const closedPage = kept((classId: ClassId, state: StudentPageState): StudentPageRead => ({
  classId,
  state,
  shown: null,
}));

/** The page a link leads to. A class or a student made a moment ago is followed to the id the server gives them. */
export function readStudentPage(classNamed: ClassId, studentId: StudentId, link: StudentPageLink): StudentPageRead {
  const open = openClassId();
  const classId = open && firstIdOf(open) === classNamed ? open : classNamed;
  if (!may(classId, 'view')) return closedPage(classId, 'notFound');
  // Never the open one (shared/data-course-list.ts, getActiveCourse), so it would never be done opening.
  if (readClass(classId)?.archived) return closedPage(classId, 'archived');
  if (classId !== open) return closedPage(classId, 'closed');
  // What follows can change with no change to the data, so it is asked each time and not kept.
  const [state, last, hadWork] = [readClassState(classId), readLastTab(), link.hadWork ? 'yes' : ''];
  return pageOf(classId, studentIdNow(studentId), state, link.tab, link.observation, last, hadWork);
}
