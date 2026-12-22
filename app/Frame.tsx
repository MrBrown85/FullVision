import { Outlet } from '@tanstack/react-router';
import { isLocked, openClassId } from '../data-api/open.ts';
import { useDoor } from '../data-api/useDoor.ts';
import css from './Frame.module.css';
import { NoClasses } from './NoClasses.tsx';
import { Sidebar } from './Sidebar.tsx';
import { TopBar } from './TopBar.tsx';
import { useRosterPanel } from './useRosterPanel.ts';

/** What is round every page: the top bar and the student list. */
export function Frame() {
  const classId = useDoor(openClassId);
  const isWaiting = useDoor(isLocked);
  const list = useRosterPanel();
  return (
    <>
      <TopBar onToggleList={list.toggle} isListOpen={list.isOpen} />
      <div className={css['body']}>
        {classId && (
          <div className={css['list']} data-open={list.isOpen}>
            <Sidebar classId={classId} />
          </div>
        )}
        {list.isOver && <div className={css['behind']} onPointerDown={list.close} />}
        <main className={css['page']} inert={isWaiting} aria-busy={isWaiting}>
          {classId ? <Outlet /> : <NoClasses />}
        </main>
      </div>
    </>
  );
}
