import { Outlet, useLocation } from '@tanstack/react-router';
import { useState } from 'react';
import { isLocked, openClassId } from '../data-api/open.ts';
import { useDoor } from '../data-api/useDoor.ts';
import css from './Frame.module.css';
import { HelpBeside } from './HelpBeside.tsx';
import { NoClasses } from './NoClasses.tsx';
import { Sidebar } from './Sidebar.tsx';
import { TopBar } from './TopBar.tsx';
import { ListOpen, useRosterPanel } from './useRosterPanel.ts';

/** What is round every page: the top bar, the student list and Help. */
export function Frame() {
  const classId = useDoor(openClassId);
  const isWaiting = useDoor(isLocked);
  const [isLeaving, setIsLeaving] = useState(false);
  const list = useRosterPanel();
  const [helpButton, setHelpButton] = useState<HTMLElement | null>(null);
  // The Gradebook has every student's name in its own first column, and wants the room.
  const hasList = useLocation({ select: ({ pathname }) => pathname !== '/gradebook' });
  return (
    <>
      <TopBar
        onToggleList={list.toggle}
        isListOpen={hasList ? list.isOpen : null}
        helpButton={setHelpButton}
        onLeaving={setIsLeaving}
      />
      <div className={css['body']} inert={isLeaving}>
        {classId && hasList && (
          <div className={css['list']} data-open={list.isOpen}>
            <Sidebar classId={classId} />
          </div>
        )}
        {hasList && list.isOver && <div className={css['behind']} onPointerDown={list.close} />}
        <main className={css['page']} inert={isWaiting} aria-busy={isWaiting}>
          <ListOpen value={list.isOpen}>{classId ? <Outlet /> : <NoClasses />}</ListOpen>
        </main>
        <HelpBeside opener={helpButton} />
      </div>
    </>
  );
}
