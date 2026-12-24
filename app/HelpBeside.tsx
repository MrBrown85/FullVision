import { useLocation } from '@tanstack/react-router';
import { Help } from '../features/help/web/Help.tsx';
import { PAGES, tabOf, todayAt } from './pages.ts';
import { useHelp } from './useHelp.tsx';
import { useReport } from './useReport.tsx';

/** Help, for the page it stands beside. Settings has no articles of its own. */
export function HelpBeside({ opener }: { readonly opener: HTMLElement | null }) {
  const { at, show } = useHelp();
  const report = useReport();
  const path = useLocation({ select: ({ pathname }) => pathname });
  const name = PAGES.find(page => page.path === tabOf(path))?.name ?? '';
  return (
    <>
      <Help at={at} onShow={show} page={{ path, name }} opener={opener} todayAt={todayAt} onReport={report.open} />
      {report.box}
    </>
  );
}
