import { PointMenu } from '../../../ui/PointMenu.tsx';
import type { TitleAction } from '../model/titleMenu.ts';
import type { ViewProps } from './ScoresGrid.tsx';
import type { useTitleMenu } from './useTitleMenu.ts';

const ICONS = {
  return: 'send',
  results: 'results',
  edit: 'edit',
  missing: 'missing',
  excused: 'excused',
  undoBlanks: 'undo',
  takeBack: 'undo',
} as const satisfies Record<TitleAction, string>;

/** The menu open on an assessment's title. */
export function TitleMenu(props: {
  readonly menu: ReturnType<typeof useTitleMenu>;
  readonly workPage: ViewProps['workPage'];
}) {
  const { opened, menu, choose, close } = props.menu;
  if (!opened || !menu) return null;
  const groups = menu.groups.map(group =>
    group.map(line => ({
      ...line,
      ...(line.id !== 'print' && { icon: ICONS[line.id] }),
      isStrong: line.id === 'return',
      hint: line.id === 'results' && menu.average ? `Avg ${menu.average}` : undefined,
      href: line.id === 'edit' || line.id === 'print' ? props.workPage(opened.assessment.id, line.id) : undefined,
    })),
  );
  return (
    <PointMenu
      label={opened.assessment.title}
      at={opened.at}
      note={menu.note}
      groups={groups}
      onChoose={choose}
      onClose={close}
    />
  );
}
