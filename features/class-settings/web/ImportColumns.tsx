import { columnsSaid, fieldChoices, needsSaid } from '../model/importColumns.ts';
import type { ColumnSaid } from '../model/importColumns.ts';
import { IMPORT_LABELS } from '../model/importLabels.ts';
import { counted } from '../model/importPlan.ts';
import { readColumnAs, setDateOrder } from '../model/listColumns.ts';
import type { Action } from '../../../ui/ActionMenu.tsx';
import { ActionMenu } from '../../../ui/ActionMenu.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import css from './Import.module.css';
import parts from './Parts.module.css';
import type { Importing } from './useImport.ts';

const ROWS = 4;

/** The file's columns, each with what FullVision takes it for over its first rows. */
export function ImportColumns({ importing }: { readonly importing: Importing }) {
  const { list, plan } = importing;
  return (
    <>
      <div className={parts['row']}>
        {needsSaid(list).map(({ isMet, name, says }) => (
          <span key={name} className={isMet ? undefined : parts['notice']}>
            <strong>
              {isMet && '✓ '}
              {name}
            </strong>{' '}
            {says}
          </span>
        ))}
      </div>
      <div className={css['columns']}>
        {columnsSaid(list, plan).map((said, at) => (
          <Column key={`${at}|${said.heading}`} said={said} at={at} importing={importing} />
        ))}
      </div>
      {list.rows.length > ROWS && (
        <p className={parts['hint']}>and {counted(list.rows.length - ROWS, 'more row', 'more rows')}</p>
      )}
    </>
  );
}

function actionsFor(at: number, { list, readAs }: Importing): readonly Action[] {
  const choices = fieldChoices(list, at).flatMap(group =>
    group.choices.map(({ id, name, note: about }, each) => ({
      name,
      note: about,
      startsGroup: each === 0,
      onChoose: () => readAs(readColumnAs(list, at, id)),
    })),
  );
  const leave = {
    name: IMPORT_LABELS.dontImport,
    note: IMPORT_LABELS.aboutLeaveOut,
    startsGroup: true,
    onChoose: () => readAs(readColumnAs(list, at, null)),
  };
  return [...choices, leave];
}

function Column(props: { readonly said: ColumnSaid; readonly at: number; readonly importing: Importing }) {
  const { said, at, importing } = props;
  const { list, readAs } = importing;
  const { heading, choice, tag, note, problem } = said;
  const column = list.columns[at];
  const isOut = choice === IMPORT_LABELS.dontImport;
  const order = (name: string, dates: 'month' | 'day') => (
    <button type="button" className={parts['outline']} onClick={() => readAs(setDateOrder(list, at, dates))}>
      {name}
    </button>
  );
  return (
    <div className={css['column']} data-out={isOut || undefined}>
      <strong>{heading}</strong>
      <ActionMenu label={`What ${heading} holds: ${choice}`} actions={actionsFor(at, importing)}>
        {choice} <Icon name="chevron" />
      </ActionMenu>
      {tag && (
        <span className={css['tag']} data-guess={tag === IMPORT_LABELS.bestGuess || undefined}>
          {tag}
        </span>
      )}
      {note && <span className={css['note']}>{note}</span>}
      {column?.dates === 'ask' && (
        <div role="group" aria-label={`Which comes first in ${heading}`}>
          {IMPORT_LABELS.whichFirst} {order(IMPORT_LABELS.month, 'month')} {order(IMPORT_LABELS.day, 'day')}
        </div>
      )}
      {problem && <span className={`${css['note']} ${parts['problem']}`}>{problem}</span>}
      {column?.mayBeDesignations && (
        <button type="button" className={parts['link']} onClick={() => readAs(readColumnAs(list, at, 'designations'))}>
          {IMPORT_LABELS.asDesignations}
        </button>
      )}
      {list.rows.slice(0, ROWS).map(({ line, cells }) => (
        <span key={line}>{cells[at] || ' '}</span>
      ))}
    </div>
  );
}
