import { hideModule } from '../../../../data-api/calendarKeep.ts';
import { ActionMenu } from '../../../../ui/ActionMenu.tsx';
import { noDueToggled, piecesShown } from '../../model/calendarAct.ts';
import { LABELS } from '../../model/labels.ts';
import { usePage } from '../pageContext.ts';
import css from './Calendar.module.css';
import type { CalendarPage } from './useCalendar.ts';

/** Under the month: a button for each module, No Due Date, what is hidden, and the key. */
export function Foot({ page }: { readonly page: CalendarPage }) {
  const { classId } = usePage();
  const { modules, noDue, hidden, hasLoose } = page.shown;
  const { push } = page.history;
  return (
    <div className={css['foot']}>
      <span className={css['modules']} role="group" aria-label={LABELS.modules}>
        {modules.map(({ id, name, colour, isHidden }) => (
          <button
            key={id}
            type="button"
            aria-pressed={!isHidden}
            title={`${isHidden ? 'Show' : 'Hide'} ${name}`}
            onClick={() => hideModule(classId, id, !isHidden)}
          >
            <span className={css['swatch']} style={{ '--bar': colour }} />
            {name}
          </button>
        ))}
        {noDue && (
          <button type="button" aria-pressed={!noDue.isHidden} onClick={() => push(noDueToggled(classId))}>
            <span className={css['swatch']} data-open />
            {LABELS.noDue}
          </button>
        )}
      </span>
      {hidden.length > 0 && (
        <ActionMenu
          label={LABELS.hiddenMenu}
          opensUp
          actions={[
            ...hidden.map(piece => ({
              name: piece.title,
              icon: 'observe' as const,
              onChoose: () => push(piecesShown(classId, piece)),
            })),
            { name: LABELS.showEvery, icon: 'observe', onChoose: () => push(piecesShown(classId, null)) },
          ]}
        >
          {hidden.length} Hidden
        </ActionMenu>
      )}
      <span className={css['key']} role="group" aria-label={LABELS.key}>
        {hasLoose && <Key look="none" name={LABELS.noModule} />}
        <Key look="due" name={LABELS.keyDue} />
        <Key look="late" name={LABELS.lateWork} />
      </span>
    </div>
  );
}

const Key = ({ look, name }: { readonly look: 'none' | 'due' | 'late'; readonly name: string }) => (
  <span>
    <span className={css['keySwatch']} data-look={look} />
    {name}
  </span>
);
