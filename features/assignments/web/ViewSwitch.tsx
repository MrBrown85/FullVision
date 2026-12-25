import type { KeyboardEvent } from 'react';
import type { AssignView } from '../../../data-api/assignView.ts';
import { ChoiceMenu } from '../../../ui/ChoiceMenu.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import { Segments } from '../../../ui/Segments.tsx';
import { LABELS } from '../model/labels.ts';
import { ICONS } from './icons.tsx';
import css from './Toolbar.module.css';

const VIEWS = [
  { id: 'assess', name: LABELS.assess, icon: ICONS.assess },
  { id: 'calendar', name: LABELS.calendar, icon: ICONS.calendar },
  { id: 'bulk', name: LABELS.bulkEdit, icon: ICONS.checklist },
] as const;

/** Assess, Calendar and Bulk Edit. With room it is a switch. With less it is one button that names the view shown, and
    with less again that view's icon. Which of them shows is the width's to say alone (Toolbar.module.css), so changing the view never swaps it. */
export function ViewSwitch(props: { readonly view: AssignView; readonly onView: (view: AssignView) => void }) {
  const { view, onView } = props;
  const choose = (next: AssignView) => next !== view && onView(next);
  /** Left and Right move along the switch, and Home and End go to its ends. Return or Space opens the one it is on. */
  const move = (event: KeyboardEvent<HTMLElement>) => {
    const tabs = [...event.currentTarget.querySelectorAll<HTMLElement>('[role=tab]')];
    const at = tabs.findIndex(tab => tab === event.target);
    const to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: tabs.length - 1 }[event.key];
    if (to === undefined || at < 0) return;
    event.preventDefault();
    tabs[(to + tabs.length) % tabs.length]?.focus();
  };
  const { name, icon } = VIEWS.find(({ id }) => id === view) ?? VIEWS[0];
  return (
    <>
      {/* oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- the arrows, from the tabs inside it */}
      <span className={css['switch']} onKeyDown={move}>
        <Segments label={LABELS.view} kind="tabs" segments={VIEWS} chosen={view} onChoose={choose} />
      </span>
      <span className={css['button']}>
        <ChoiceMenu
          label={`${LABELS.view}: ${name}`}
          choices={VIEWS}
          chosen={view}
          onChoose={choose}
          placement="bottom start"
        >
          <span className={css['viewIcon']}>{icon}</span>
          <span className={css['viewName']}>{name}</span>
          <Icon name="chevronSmall" />
        </ChoiceMenu>
      </span>
    </>
  );
}
