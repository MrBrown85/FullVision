import { createRootRoute, createRoute, createRouter, redirect } from '@tanstack/react-router';
import { Frame } from './Frame.tsx';
import { NotBuilt } from './NotBuilt.tsx';
import { PAGES } from './pages.ts';

const root = createRootRoute({
  component: Frame,
  notFoundComponent: () => <NotBuilt path="/dashboard" name="This Page" />,
});

const home = createRoute({
  getParentRoute: () => root,
  path: '/',
  beforeLoad: () => {
    // oxlint-disable-next-line typescript/only-throw-error -- the router's own way to send someone on
    throw redirect({ to: '/dashboard' });
  },
});

const pages = PAGES.map(({ path, name }) =>
  createRoute({ getParentRoute: () => root, path, component: () => <NotBuilt path={path} name={name} /> }),
);

export const router = createRouter({ routeTree: root.addChildren([home, ...pages]) });
