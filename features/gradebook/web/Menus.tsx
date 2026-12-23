import { CellMenu } from './CellMenu.tsx';
import type { ViewProps } from './ScoresGrid.tsx';
import { TitleMenu } from './TitleMenu.tsx';
import type { useMenus } from './useMenus.ts';

/** The menu open on a score or a title, and what a title's asks first. The sheet has the names' (NameMenu.tsx). */
export const Menus = (props: {
  readonly menus: ReturnType<typeof useMenus>;
  readonly editPage: ViewProps['editPage'];
}) => (
  <>
    <CellMenu menu={props.menus.cell} />
    <TitleMenu menu={props.menus.title} editPage={props.editPage} />
    {props.menus.question}
  </>
);
