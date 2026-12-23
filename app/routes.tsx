import { createRootRoute, createRoute, createRouter, Navigate, Outlet, redirect } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { ClassSettingsPage } from './ClassSettingsPage.tsx';
import { Failed } from './Failed.tsx';
import { Frame } from './Frame.tsx';
import { GradebookPage } from './GradebookPage.tsx';
import { NotBuilt } from './NotBuilt.tsx';
import { ObservationsPage } from './ObservationsPage.tsx';
import { CLASS_SETTINGS_PAGE, PAGES, SETTINGS_PAGE, SIGN_IN_PAGE, STARTERS_PAGE, todayAt } from './pages.ts';
import { SettingsPage } from './SettingsPage.tsx';
import { SignIn } from './sign-in/SignIn.tsx';
import { StartersPage } from './StartersPage.tsx';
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

const classSettings = createRoute({
  getParentRoute: () => root,
  path: CLASS_SETTINGS_PAGE,
  component: ClassSettingsPage,
});

// Outside the frame too: it has no student list.
const starters = createRoute({ getParentRoute: () => root, path: STARTERS_PAGE, component: StartersPage });

/** Today's links to Class Settings are the Dashboard's, with `manage`. Two of them go elsewhere: New Class isn't built
    here yet. */
function followManage({ search }: { readonly search: Readonly<Record<string, unknown>> }): void {
  const { manage, class: named, course } = search;
  if (!manage) return;
  const settingsPage = { to: CLASS_SETTINGS_PAGE, search: { manage, class: named ?? course } };
  const to = manage === 'starters' ? { to: STARTERS_PAGE } : settingsPage;
  // oxlint-disable-next-line typescript/only-throw-error -- the router's own way to send someone on
  throw redirect(manage === 'new' ? { href: todayAt('/dashboard', { manage }) } : to);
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

const BUILT: Readonly<Record<string, () => ReactNode>> = {
  '/gradebook': GradebookPage,
  '/observations': ObservationsPage,
};

const pages = PAGES.map(({ path, name }) =>
  createRoute({
    getParentRoute: () => frame,
    path,
    ...(path === '/dashboard' && { beforeLoad: followManage }),
    component: BUILT[path] ?? (() => <NotBuilt path={path} name={name} />),
  }),
);

export const router = createRouter({
  routeTree: root.addChildren([signIn, settings, classSettings, starters, home, frame.addChildren(pages)]),
  // A page that breaks leaves the top bar and the student list working. The router keeps the error to itself, so it is
  // passed on here to be reported (shared/sentry-init.js).
  defaultErrorComponent: () => (
    <Failed title="This Page Didn’t Open">Something went wrong. Nothing you saved is lost.</Failed>
  ),
  defaultOnCatch: error => reportError(error),
});
