import {
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
  Navigate,
  Outlet,
  redirect,
} from '@tanstack/react-router';
import { DeletedNote } from './DeletedNote.tsx';
import { Failed } from './Failed.tsx';
import { Frame } from './Frame.tsx';
import {
  addWorkLink,
  assignmentsLink,
  bulletinsLink,
  classSettingsLink,
  dashboardLink,
  gradebookLink,
  newAssessmentLink,
  noLink,
  observationsLink,
  parseAsks,
  quizzesLink,
  reportsLink,
  signInLink,
  studentLink,
  writeAsks,
} from './links.ts';
import {
  ADD_WORK_PAGE,
  CLASS_SETTINGS_PAGE,
  NEW_ASSESSMENT_PAGE,
  QUIZZES_PAGE,
  SETTINGS_PAGE,
  SIGN_IN_PAGE,
  STARTERS_PAGE,
  STUDENT_PAGE,
} from './pages.ts';
import { SignIn } from './sign-in/SignIn.tsx';
import { HelpKeeper } from './useHelp.tsx';

// A page's code comes the first time the page is opened. The kept copy has all of it (app/worker.ts), so with no internet too.

const root = createRootRoute({
  component: () => (
    <HelpKeeper>
      <Outlet />
      <DeletedNote />
    </HelpKeeper>
  ),
  notFoundComponent: () => <Navigate to="/dashboard" replace />,
});

const signIn = createRoute({
  getParentRoute: () => root,
  path: SIGN_IN_PAGE,
  validateSearch: signInLink,
  component: SignIn,
});

// Outside the frame, which shows only No Classes Yet to a teacher with none.
const settings = createRoute({
  getParentRoute: () => root,
  path: SETTINGS_PAGE,
  validateSearch: noLink,
  component: lazyRouteComponent(() => import('./SettingsPage.tsx'), 'SettingsPage'),
});
const classSettings = createRoute({
  getParentRoute: () => root,
  path: CLASS_SETTINGS_PAGE,
  validateSearch: classSettingsLink,
  component: lazyRouteComponent(() => import('./ClassSettingsPage.tsx'), 'ClassSettingsPage'),
});
const quizzes = createRoute({
  getParentRoute: () => root,
  path: QUIZZES_PAGE,
  validateSearch: quizzesLink,
  component: lazyRouteComponent(() => import('./QuizzesPage.tsx'), 'QuizzesPage'),
});
// Outside the frame too: it has no student list.
const starters = createRoute({
  getParentRoute: () => root,
  path: STARTERS_PAGE,
  validateSearch: noLink,
  component: lazyRouteComponent(() => import('./StartersPage.tsx'), 'StartersPage'),
});
const addWork = createRoute({
  getParentRoute: () => root,
  path: ADD_WORK_PAGE,
  validateSearch: addWorkLink,
  component: lazyRouteComponent(() => import('./AddWorkPage.tsx'), 'AddWorkPage'),
});

/** Today's links to Class Settings are the Dashboard's, with `manage`. One goes elsewhere. */
function followManage({ search }: { readonly search: ReturnType<typeof dashboardLink> }): void {
  const { manage, course } = search;
  if (!manage) return;
  // oxlint-disable-next-line typescript/only-throw-error -- the router's own way to send someone on
  throw manage === 'starters'
    ? redirect({ to: STARTERS_PAGE })
    : redirect({ to: CLASS_SETTINGS_PAGE, search: { manage, ...(manage !== 'new' && { course }) } });
}

const home = createRoute({
  getParentRoute: () => root,
  path: '/',
  validateSearch: noLink,
  beforeLoad: () => {
    // oxlint-disable-next-line typescript/only-throw-error -- the router's own way to send someone on
    throw redirect({ to: '/dashboard' });
  },
});

const frame = createRoute({ getParentRoute: () => root, id: 'frame', component: Frame });

const dashboard = createRoute({
  getParentRoute: () => frame,
  path: '/dashboard',
  validateSearch: dashboardLink,
  beforeLoad: followManage,
  component: lazyRouteComponent(() => import('./DashboardPage.tsx'), 'DashboardPage'),
});
const assignments = createRoute({
  getParentRoute: () => frame,
  path: '/assignments',
  validateSearch: assignmentsLink,
  component: lazyRouteComponent(() => import('./AssignmentsPage.tsx'), 'AssignmentsPage'),
});
const bulletins = createRoute({
  getParentRoute: () => frame,
  path: '/bulletins',
  validateSearch: bulletinsLink,
  component: lazyRouteComponent(() => import('./BulletinsPage.tsx'), 'BulletinsPage'),
});
const observations = createRoute({
  getParentRoute: () => frame,
  path: '/observations',
  validateSearch: observationsLink,
  component: lazyRouteComponent(() => import('./ObservationsPage.tsx'), 'ObservationsPage'),
});
const gradebook = createRoute({
  getParentRoute: () => frame,
  path: '/gradebook',
  validateSearch: gradebookLink,
  component: lazyRouteComponent(() => import('./GradebookPage.tsx'), 'GradebookPage'),
});
const student = createRoute({
  getParentRoute: () => frame,
  path: STUDENT_PAGE,
  validateSearch: studentLink,
  component: lazyRouteComponent(() => import('./StudentPage.tsx'), 'StudentPage'),
});
const reports = createRoute({
  getParentRoute: () => frame,
  path: '/reports',
  validateSearch: reportsLink,
  component: lazyRouteComponent(() => import('./ReportingPage.tsx'), 'ReportingPage'),
});
const newAssessment = createRoute({
  getParentRoute: () => frame,
  path: NEW_ASSESSMENT_PAGE,
  component: lazyRouteComponent(() => import('./NewAssessmentPage.tsx'), 'NewAssessmentPage'),
  validateSearch: newAssessmentLink,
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
  // Text, as links written by hand are (pages.ts). The router's own way reads and writes them as JSON.
  parseSearch: parseAsks,
  stringifySearch: writeAsks,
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
