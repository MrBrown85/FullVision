import { Outlet, useLocation } from '@tanstack/react-router';
import { isLocked, openClassId } from '../data-api/open.ts';
import { useDoor } from '../data-api/useDoor.ts';
import css from './Frame.module.css';
import { NoClasses } from './NoClasses.tsx';
import { REPORTING_PAGE } from './pages.ts';
import { Shell } from './Shell.tsx';
import { Sidebar } from './Sidebar.tsx';
import { useRosterPanel } from './useRosterPanel.ts';

/** What is round every page: the top bar, the student list and Help. */
export function Frame() {
  const classId = useDoor(openClassId);
  const isWaiting = useDoor(isLocked);
  const list = useRosterPanel();
  // The Gradebook has every student's name in its own first column, and wants the room.
  const page = useLocation({ select: ({ pathname }) => pathname });
  const hasList = page !== '/gradebook';
  const beside = hasList && (
    <>
      {classId && (
        <div className={css['list']} data-open={list.isOpen} data-narrow={page === REPORTING_PAGE || undefined}>
          <Sidebar classId={classId} />
        </div>
      )}
      {list.isOver && <div className={css['behind']} onPointerDown={list.close} />}
    </>
  );
  return (
    <Shell isListOpen={hasList ? list.isOpen : null} onToggleList={list.toggle} beside={beside} isWaiting={isWaiting}>
      {classId ? <Outlet /> : <NoClasses />}
    </Shell>
  );
}
