import { Outlet } from '@tanstack/react-router';
import type { ClassId } from '../data-api/ids.ts';
import { openClassId } from '../data-api/open.ts';
import { useDoor } from '../data-api/useDoor.ts';
import css from './Frame.module.css';
import { Sidebar } from './Sidebar.tsx';
import { Start } from './Start.tsx';
import { TopBar } from './TopBar.tsx';
import { useRosterPanel } from './useRosterPanel.ts';

/** What is round every page: the top bar and the student list. */
export function Frame() {
  const classId = useDoor(openClassId);
  return classId ? <OpenFrame classId={classId} /> : <Start />;
}

function OpenFrame({ classId }: { readonly classId: ClassId }) {
  const list = useRosterPanel();
  return (
    <>
      <TopBar onToggleList={list.toggle} isListOpen={list.isOpen} />
      <div className={css['body']}>
        <div className={css['list']} data-open={list.isOpen}>
          <Sidebar classId={classId} />
        </div>
        {list.isOver && <div className={css['behind']} onPointerDown={list.close} />}
        <main className={css['page']}>
          <Outlet />
        </main>
      </div>
    </>
  );
}
