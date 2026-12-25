import { Outlet, useLocation } from '@tanstack/react-router';
import { readAssignView } from '../data-api/assignView.ts';
import { isLocked, openClassId } from '../data-api/open.ts';
import { useDoor } from '../data-api/useDoor.ts';
import css from './Frame.module.css';
import { NoClasses } from './NoClasses.tsx';
import { REPORTING_PAGE, WITHOUT_LIST } from './pages.ts';
import { usePrintList } from './printList.ts';
import { SavedMessage } from './SavedMessage.tsx';
import { Shell } from './Shell.tsx';
import { Sidebar } from './Sidebar.tsx';
import { LookFilter } from './useLookFilter.tsx';
import { LastStudent, useKeptStudent } from './useLastStudent.ts';
import { PickedKeeper } from './usePicked.tsx';
import { ListOpen, ListOver, useRosterPanel } from './useRosterPanel.ts';
import { ShownClass, useShownClass } from './useShownClass.ts';

/** What is round every page: the top bar, the student list and Help. */
export function Frame() {
  const classId = useDoor(openClassId);
  const isWaiting = useDoor(isLocked);
  const last = useKeptStudent();
  const list = useRosterPanel();
  const page = useLocation({ select: ({ pathname }) => pathname });
  // The calendar and Bulk Edit want the room, and show nothing about students. The list waits, closed, as it was.
  const isWide = useDoor(readAssignView) !== 'assess' && page === '/assignments';
  const hasList = !WITHOUT_LIST.includes(page);
  const printing = usePrintList(classId);
  const isHidden = printing?.isListHidden && list.isOpen && !list.isOver;
  // The Dashboard keeps the class that was open until the next has loaded, and so does the list beside it.
  const shownId = useShownClass(page === '/dashboard');
  const beside = hasList && (
    <>
      {shownId && classId && (
        <div
          className={css['list']}
          data-open={list.isOpen && !isHidden && !isWide}
          data-narrow={page === REPORTING_PAGE || undefined}
        >
          <Sidebar classId={shownId} picked={classId} />
        </div>
      )}
      {list.isOver && !isWide && <div className={css['behind']} onPointerDown={list.close} />}
    </>
  );
  return (
    <PickedKeeper>
      <LastStudent value={last}>
        <LookFilter>
          <Shell
            isListOpen={hasList ? list.isOpen && !isHidden && !isWide : null}
            isListOff={isWide}
            onToggleList={isHidden ? printing.showList : list.toggle}
            beside={beside}
            isWaiting={isWaiting}
          >
            <ListOpen value={list.isOpen}>
              <ListOver value={list.openOver}>
                <ShownClass value={shownId}>{classId ? <Outlet /> : <NoClasses />}</ShownClass>
                <SavedMessage />
              </ListOver>
            </ListOpen>
          </Shell>
        </LookFilter>
      </LastStudent>
    </PickedKeeper>
  );
}
