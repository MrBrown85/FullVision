import { Outlet, useLocation } from '@tanstack/react-router';
import { isLocked, openClassId } from '../data-api/open.ts';
import { useDoor } from '../data-api/useDoor.ts';
import css from './Frame.module.css';
import { NoClasses } from './NoClasses.tsx';
import { REPORTING_PAGE, WITHOUT_LIST } from './pages.ts';
import { Shell } from './Shell.tsx';
import { Sidebar } from './Sidebar.tsx';
import { ListOver, useRosterPanel } from './useRosterPanel.ts';

/** What is round every page: the top bar, the student list and Help. */
export function Frame() {
  const classId = useDoor(openClassId);
  const isWaiting = useDoor(isLocked);
  const list = useRosterPanel();
  const page = useLocation({ select: ({ pathname }) => pathname });
  const hasList = !WITHOUT_LIST.includes(page);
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
      <ListOver value={list.openOver}>{classId ? <Outlet /> : <NoClasses />}</ListOver>
    </Shell>
  );
}
