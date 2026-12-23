import { Outlet, useLocation } from '@tanstack/react-router';
import { isLocked, openClassId } from '../data-api/open.ts';
import { useDoor } from '../data-api/useDoor.ts';
import css from './Frame.module.css';
import { NoClasses } from './NoClasses.tsx';
import { NEW_ASSESSMENT_PAGE } from './pages.ts';
import { Shell } from './Shell.tsx';
import { Sidebar } from './Sidebar.tsx';
import { useRosterPanel } from './useRosterPanel.ts';

/** What is round every page: the top bar, the student list and Help. */
export function Frame() {
  const classId = useDoor(openClassId);
  const isWaiting = useDoor(isLocked);
  const list = useRosterPanel();
  // The Gradebook has every student's name in its own first column, and wants the room. A new assessment is for one class,
  // and the list's picker would change it.
  const hasList = useLocation({ select: ({ pathname }) => !['/gradebook', NEW_ASSESSMENT_PAGE].includes(pathname) });
  const beside = hasList && (
    <>
      {classId && (
        <div className={css['list']} data-open={list.isOpen}>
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
