import { RouterProvider } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './base.css';
import { openSignedIn } from '../data-api/account.ts';
import { startDemo } from '../data-api/signIn.ts';
import { Opening } from './Opening.tsx';
import { SIGN_IN_PAGE } from './pages.ts';
import { router } from './routes.tsx';

const root = createRoot(document.getElementById('root') ?? document.body);
const show = (screen: ReactNode) => root.render(<StrictMode>{screen}</StrictMode>);

/** Nothing is read before it is open, and the sign-in page opens nothing. */
async function start(): Promise<void> {
  if (location.pathname !== SIGN_IN_PAGE) {
    show(<Opening />);
    await openSignedIn();
  }
  show(<RouterProvider router={router} />);
}

if (new URLSearchParams(location.search).get('demo') === '1') {
  // A link straight into Demo Mode, as today's sign-in page has.
  startDemo(false);
  location.replace('/dashboard');
} else {
  start().catch((error: unknown) => {
    reportError(error);
    show(<Opening hasFailed />);
  });
}
