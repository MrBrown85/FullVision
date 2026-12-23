import { PointMenu } from '../../../ui/PointMenu.tsx';
import type { CellAction } from '../model/cellMenu.ts';
import type { useCellMenu } from './useCellMenu.ts';

const ICONS = {
  edit: 'edit',
  clear: 'clear',
  missing: 'missing',
  excused: 'excused',
  late: 'late',
  observe: 'observe',
  takeBack: 'undo',
} as const satisfies Record<CellAction, string>;

/** The menu open on a score. */
export function CellMenu({ menu }: { readonly menu: ReturnType<typeof useCellMenu> }) {
  const { opened } = menu;
  if (!opened) return null;
  return (
    <PointMenu
      label={`Score for ${opened.student.name}`}
      at={opened.at}
      groups={opened.lines.map(group =>
        group.map(line => ({ ...line, icon: ICONS[line.id], off: line.off || undefined })),
      )}
      onChoose={menu.choose}
      onClose={menu.close}
    />
  );
}
