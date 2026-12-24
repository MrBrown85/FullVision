import {
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
  Navigate,
  Outlet,
  redirect,
} from '@tanstack/react-router';
import { AssignmentsPage } from './AssignmentsPage.tsx';
import { BulletinsPage } from './BulletinsPage.tsx';
import { ClassSettingsPage } from './ClassSettingsPage.tsx';
import { DashboardPage } from './DashboardPage.tsx';
import { DeletedNote } from './DeletedNote.tsx';
import { Failed } from './Failed.tsx';
import { Frame } from './Frame.tsx';
import { GradebookPage } from './GradebookPage.tsx';
import { NewAssessmentPage } from './NewAssessmentPage.tsx';
import { ObservationsPage } from './ObservationsPage.tsx';
import {
  ADD_WORK_PAGE,
  CLASS_SETTINGS_PAGE,
  NEW_ASSESSMENT_PAGE,
  QUIZZES_PAGE,
  SETTINGS_PAGE,
  SIGN_IN_PAGE,
  STARTERS_PAGE,
  STUDENT_PAGE,
  todayAt,
} from './pages.ts';
import { QuizzesPage } from './QuizzesPage.tsx';
import { SettingsPage } from './SettingsPage.tsx';
import { SignIn } from './sign-in/SignIn.tsx';
import { StartersPage } from './StartersPage.tsx';
import { StudentPage } from './StudentPage.tsx';
import { HelpKeeper } from './useHelp.tsx';

const root = createRootRoute({
  component: () => (
    <HelpKeeper>
      <Outlet />
      <DeletedNote />
    </HelpKeeper>
  ),
  notFoundComponent: () => <Navigate to="/dashboard" replace />,
});

const signIn = createRoute({ getParentRoute: () => root, path: SIGN_IN_PAGE, component: SignIn });

// Outside the frame, which shows only No Classes Yet to a teacher with none.
const settings = createRoute({ getParentRoute: () => root, path: SETTINGS_PAGE, component: SettingsPage });
const classSettings = createRoute({
  getParentRoute: () => root,
  path: CLASS_SETTINGS_PAGE,
  component: ClassSettingsPage,
});
const quizzes = createRoute({ getParentRoute: () => root, path: QUIZZES_PAGE, component: QuizzesPage });
// Outside the frame too: it has no student list.
const starters = createRoute({ getParentRoute: () => root, path: STARTERS_PAGE, component: StartersPage });
const addWork = createRoute({
  getParentRoute: () => root,
  path: ADD_WORK_PAGE,
  // Few visits need its scan and photo code.
  component: lazyRouteComponent(() => import('./AddWorkPage.tsx'), 'AddWorkPage'),
});

/** Today's links to Class Settings are the Dashboard's, with `manage`. Two of them go elsewhere: New Class isn't built
    here yet. */
function followManage({ search }: { readonly search: Readonly<Record<string, unknown>> }): void {
  const { manage, class: named, course } = search;
  if (!manage) return;
  if (manage === 'new') {
    // oxlint-disable-next-line typescript/only-throw-error -- the router's own way to send someone on
    throw redirect({ href: todayAt('/dashboard', { manage }) });
  }
  // oxlint-disable-next-line typescript/only-throw-error -- the router's own way to send someone on
  throw manage === 'starters'
    ? redirect({ to: STARTERS_PAGE })
    : redirect({ to: CLASS_SETTINGS_PAGE, search: { manage, class: named ?? course } });
}

const home = createRoute({
  getParentRoute: () => root,
  path: '/',
  beforeLoad: () => {
    // oxlint-disable-next-line typescript/only-throw-error -- the router's own way to send someone on
    throw redirect({ to: '/dashboard' });
  },
});

const frame = createRoute({ getParentRoute: () => root, id: 'frame', component: Frame });

const dashboard = createRoute({
  getParentRoute: () => frame,
  path: '/dashboard',
  beforeLoad: followManage,
  component: DashboardPage,
});
const assignments = createRoute({ getParentRoute: () => frame, path: '/assignments', component: AssignmentsPage });
const bulletins = createRoute({ getParentRoute: () => frame, path: '/bulletins', component: BulletinsPage });
const observations = createRoute({ getParentRoute: () => frame, path: '/observations', component: ObservationsPage });
const gradebook = createRoute({ getParentRoute: () => frame, path: '/gradebook', component: GradebookPage });
const student = createRoute({ getParentRoute: () => frame, path: STUDENT_PAGE, component: StudentPage });
const reports = createRoute({
  getParentRoute: () => frame,
  path: '/reports',
  // The largest page: its files wait until it is first opened.
  component: lazyRouteComponent(() => import('./ReportingPage.tsx'), 'ReportingPage'),
});
const newAssessment = createRoute({
  getParentRoute: () => frame,
  path: NEW_ASSESSMENT_PAGE,
  component: NewAssessmentPage,
  /** The class it is for, `edit` to change one of its own, and for a new one what it starts with: competencies by their
      ids with commas between, days as YYYY-MM-DD, and a rubric of
      the class's by its id. */
  validateSearch: (
    asks: Readonly<Record<string, unknown>>,
  ): {
    course?: string;
    edit?: string;
    competencies?: string;
    assigned?: string;
    due?: string;
    rubric?: string;
    quiz?: string;
  } =>
    Object.fromEntries(
      ['course', 'edit', 'competencies', 'assigned', 'due', 'rubric', 'quiz'].flatMap(name =>
        // `quiz=1`, for New Quiz, comes as a number.
        typeof asks[name] === 'string' || typeof asks[name] === 'number' ? [[name, String(asks[name])]] : [],
      ),
    ),
});
const framed = [dashboard, assignments, bulletins, observations, gradebook, student, reports, newAssessment];

export const router = createRouter({
  routeTree: root.addChildren([
    signIn,
    settings,
    classSettings,
    quizzes,
    addWork,
    starters,
    home,
    frame.addChildren(framed),
  ]),
  // A page that breaks leaves the top bar and the student list working. The router keeps the error to itself, so it is
  // passed on here to be reported (shared/sentry-init.js).
  defaultErrorComponent: () => (
    <Failed title="This Page Didn’t Open">Something went wrong. Nothing you saved is lost.</Failed>
  ),
  defaultOnCatch: error => reportError(error),
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
