import { Outlet, useLocation } from '@tanstack/react-router';
import { isLocked, openClassId } from '../data-api/open.ts';
import { useDoor } from '../data-api/useDoor.ts';
import css from './Frame.module.css';
import { NoClasses } from './NoClasses.tsx';
import { Shell } from './Shell.tsx';
import { Sidebar } from './Sidebar.tsx';
import { ListOpen, useRosterPanel } from './useRosterPanel.ts';
import { ShownClass, useShownClass } from './useShownClass.ts';

/** What is round every page: the top bar, the student list and Help. */
export function Frame() {
  const classId = useDoor(openClassId);
  const shownId = useShownClass();
  const isWaiting = useDoor(isLocked);
  const list = useRosterPanel();
  // The Gradebook has every student's name in its own first column, and wants the room.
  const page = useLocation({ select: ({ pathname }) => pathname });
  const hasList = page !== '/gradebook';
  // The Dashboard keeps the class that was open until the next has loaded, and so does the list beside it.
  const listed = page === '/dashboard' ? shownId : classId;
  const beside = hasList && (
    <>
      {listed && (
        <div className={css['list']} data-open={list.isOpen}>
          <Sidebar classId={listed} />
        </div>
      )}
      {list.isOver && <div className={css['behind']} onPointerDown={list.close} />}
    </>
  );
  return (
    <Shell isListOpen={hasList ? list.isOpen : null} onToggleList={list.toggle} beside={beside} isWaiting={isWaiting}>
      <ListOpen value={list.isOpen}>
        <ShownClass value={shownId}>{classId ? <Outlet /> : <NoClasses />}</ShownClass>
      </ListOpen>
    </Shell>
  );
}
