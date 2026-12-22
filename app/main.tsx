import { RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './base.css';
import { isDemo, openDemo, openFullVision } from '../data-api/open.ts';
import { router } from './routes.tsx';

/** `?demo=1` opens Demo Mode, as it does on today's sign-in page. TEMPORARY until 2027-03-31: signing in is not built, so
    Demo Mode is all there is. */
const wantsDemo = new URLSearchParams(location.search).get('demo') === '1';
const isOpen = isDemo() ? openFullVision() : wantsDemo ? openDemo() : Promise.resolve(null);
await isOpen;

const root = document.getElementById('root');
if (root)
  createRoot(root).render(
    <StrictMode>
      <RouterProvider router={router} />
    </StrictMode>,
  );
