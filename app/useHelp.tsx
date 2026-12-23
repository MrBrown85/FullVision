import { useLocation, useNavigate } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { createContext, use, useEffect, useState } from 'react';

/** What Help is open on: an article by its name in the address, '' for its list, null for nothing. */
type HelpAt = string | null;

declare module '@tanstack/react-router' {
  interface HistoryState {
    helpAt?: HelpAt;
  }
}

interface HelpPlace {
  readonly at: HelpAt;
  readonly show: (at: HelpAt) => void;
}

const HelpContext = createContext<HelpPlace>({ at: null, show: () => {} });

/** Help has the side of the page while `at` is not null. A page with a panel of its own there gives way to it. */
export const useHelp = (): HelpPlace => use(HelpContext);

/** Round every page, so Help stays open from one to the next. The browser keeps it with the page's own place in this tab,
    so it is still open after a reload. */
export function HelpKeeper({ children }: { readonly children: ReactNode }) {
  const kept = useLocation({ select: ({ state }) => state.helpAt ?? null });
  const navigate = useNavigate();
  const [at, show] = useState(kept);
  useEffect(() => {
    if (kept === at) return;
    // By the router: the browser's own replaceState would call back a page still on its way.
    navigate({
      to: '.',
      search: true,
      hash: true,
      state: old => ({ ...old, helpAt: at }),
      replace: true,
      resetScroll: false,
    }).catch(reportError);
  }, [kept, at, navigate]);
  return <HelpContext value={{ at, show }}>{children}</HelpContext>;
}
