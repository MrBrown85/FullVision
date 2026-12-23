import { createRootRoute, createRoute, createRouter, Navigate, Outlet, redirect } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { Failed } from './Failed.tsx';
import { Frame } from './Frame.tsx';
import { GradebookPage } from './GradebookPage.tsx';
import { NewAssessmentPage } from './NewAssessmentPage.tsx';
import { NotBuilt } from './NotBuilt.tsx';
import { ObservationsPage } from './ObservationsPage.tsx';
import { NEW_ASSESSMENT_PAGE, PAGES, SETTINGS_PAGE, SIGN_IN_PAGE } from './pages.ts';
import { SettingsPage } from './SettingsPage.tsx';
import { SignIn } from './sign-in/SignIn.tsx';
import { HelpKeeper } from './useHelp.tsx';

const root = createRootRoute({
  component: () => (
    <HelpKeeper>
      <Outlet />
    </HelpKeeper>
  ),
  notFoundComponent: () => <Navigate to="/dashboard" replace />,
});

const signIn = createRoute({ getParentRoute: () => root, path: SIGN_IN_PAGE, component: SignIn });

// Outside the frame, which shows only No Classes Yet to a teacher with none.
const settings = createRoute({ getParentRoute: () => root, path: SETTINGS_PAGE, component: SettingsPage });

const home = createRoute({
  getParentRoute: () => root,
  path: '/',
  beforeLoad: () => {
    // oxlint-disable-next-line typescript/only-throw-error -- the router's own way to send someone on
    throw redirect({ to: '/dashboard' });
  },
});

const frame = createRoute({ getParentRoute: () => root, id: 'frame', component: Frame });

const BUILT: Readonly<Record<string, () => ReactNode>> = {
  '/gradebook': GradebookPage,
  '/observations': ObservationsPage,
};

const pages = PAGES.map(({ path, name }) =>
  createRoute({
    getParentRoute: () => frame,
    path,
    component: BUILT[path] ?? (() => <NotBuilt path={path} name={name} />),
  }),
);

const newAssessment = createRoute({
  getParentRoute: () => frame,
  path: NEW_ASSESSMENT_PAGE,
  component: NewAssessmentPage,
  /** The class it is for, and competencies to start with, by their ids with commas between. */
  validateSearch: (asks: { course?: unknown; competencies?: unknown }) => ({
    ...(typeof asks.course === 'string' && { course: asks.course }),
    ...(typeof asks.competencies === 'string' && { competencies: asks.competencies }),
  }),
});

export const router = createRouter({
  routeTree: root.addChildren([signIn, settings, home, frame.addChildren([...pages, newAssessment])]),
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
