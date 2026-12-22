import { PointMenu } from '../../../ui/PointMenu.tsx';
import { UndoMessage } from '../../../ui/UndoMessage.tsx';
import { cellMenu } from '../model/cellMenu.ts';
import type { useCellMenu } from './useCellMenu.ts';

/** The menu open on a score, and "Score cleared for Mateo Cruz", with its Undo. */
export function CellMenu({ menu }: { readonly menu: ReturnType<typeof useCellMenu> }) {
  const { opened, cleared } = menu;
  return (
    <>
      {opened && (
        <PointMenu
          label={`Score for ${opened.student.name}`}
          at={opened.at}
          groups={cellMenu(opened.status, opened.hasScore).map(group =>
            group.map(line => ({ ...line, icon: line.id })),
          )}
          onChoose={menu.choose}
          onClose={menu.close}
        />
      )}
      {cleared && (
        <UndoMessage
          key={`${cleared.cell.studentId} ${cleared.cell.assessmentId}`}
          words={`Score cleared for ${cleared.student.name}`}
          onUndo={menu.undo}
          onGone={menu.forget}
        />
      )}
    </>
  );
}
