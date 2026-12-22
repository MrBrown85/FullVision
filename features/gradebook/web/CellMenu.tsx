import { PointMenu } from '../../../ui/PointMenu.tsx';
import { cellMenu } from '../model/cellMenu.ts';
import type { useCellMenu } from './useCellMenu.ts';

/** The menu open on a score. */
export function CellMenu({ menu }: { readonly menu: ReturnType<typeof useCellMenu> }) {
  const { opened } = menu;
  if (!opened) return null;
  return (
    <PointMenu
      label={`Score for ${opened.student.name}`}
      at={opened.at}
      groups={cellMenu(opened.status, opened.hasScore).map(group => group.map(line => ({ ...line, icon: line.id })))}
      onChoose={menu.choose}
      onClose={menu.close}
    />
  );
}
