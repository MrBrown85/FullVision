import { useLocation } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { Report } from '../features/report/web/Report.tsx';
import { PAGES, tabOf } from './pages.ts';

/** Report a Problem, about the page the teacher is on. `box` is it, while it is open. */
export function useReport(): { readonly box: ReactNode; readonly open: () => void } {
  const [isOpen, setIsOpen] = useState(false);
  const path = useLocation({ select: ({ pathname }) => pathname });
  // Settings is the one page that isn't a tab.
  const page = PAGES.find(each => each.path === tabOf(path))?.name ?? 'Settings';
  return { box: isOpen && <Report page={page} onClose={() => setIsOpen(false)} />, open: () => setIsOpen(true) };
}
