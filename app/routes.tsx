import { createRootRoute, createRoute, createRouter, Navigate, redirect } from '@tanstack/react-router';
import { Frame } from './Frame.tsx';
import { GradebookPage } from './GradebookPage.tsx';
import { NotBuilt } from './NotBuilt.tsx';
import { PAGES, SIGN_IN_PAGE } from './pages.ts';
import { SignIn } from './sign-in/SignIn.tsx';

const root = createRootRoute({ notFoundComponent: () => <Navigate to="/dashboard" replace /> });

const signIn = createRoute({ getParentRoute: () => root, path: SIGN_IN_PAGE, component: SignIn });

const home = createRoute({
  getParentRoute: () => root,
  path: '/',
  beforeLoad: () => {
    // oxlint-disable-next-line typescript/only-throw-error -- the router's own way to send someone on
    throw redirect({ to: '/dashboard' });
  },
});

const frame = createRoute({ getParentRoute: () => root, id: 'frame', component: Frame });

const pages = PAGES.map(({ path, name }) =>
  createRoute({
    getParentRoute: () => frame,
    path,
    component: path === '/gradebook' ? GradebookPage : () => <NotBuilt path={path} name={name} />,
  }),
);

export const router = createRouter({ routeTree: root.addChildren([signIn, home, frame.addChildren(pages)]) });
