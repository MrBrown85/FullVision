import type { ReactNode } from 'react';
import type { ClassId } from '../../../data-api/ids.ts';
import type { Starter } from '../../../data-api/observations.ts';
import { trySavingAgain } from '../../../data-api/saving.ts';
import type { MyStarter } from '../../../data-api/starters.ts';
import { Nothing } from '../../../ui/Nothing.tsx';
import { LABELS } from '../model/labels.ts';
import css from './MyStarters.module.css';
import { StarterForm } from './StarterForm.tsx';
import { StarterPills } from './StarterPills.tsx';
import { ADD, buttonId, NEW, useMyStarters } from './useMyStarters.tsx';

/** My Sentence Starters: to add, change, put in order and delete. */
export function MyStarters({ classId }: { readonly classId: ClassId }) {
  const mine = useMyStarters(classId);
  const { starters, suggested, open } = mine;
  const formFor = (starter: MyStarter | null) => (
    <StarterForm
      starter={starter}
      tagGroups={mine.tagGroups}
      onSave={words => mine.save(starter, words)}
      onCancel={() => mine.cancel(starter)}
    />
  );
  const rowOf = (starter: MyStarter, index: number) => (
    <Row
      starter={starter}
      isFirst={index === 0}
      isLast={index === starters.length - 1}
      onMove={by => mine.move(starter, by)}
      onEdit={() => mine.show(starter.key)}
      onDelete={() => void mine.remove(starter).catch(reportError)}
    />
  );
  return (
    <div className={css['page']}>
      <div className={css['column']}>
        <Head onAdd={open === NEW || !mine.canAdd ? null : () => mine.show(NEW)} />
        {open === NEW && formFor(null)}
        {mine.isLost && (
          <Nothing title={LABELS.startersNotLoaded} hint={LABELS.startersNotLoadedHint} onTryAgain={trySavingAgain} />
        )}
        {mine.isChecking && <Nothing title={LABELS.checking} hint="" onTryAgain={null} />}
        {suggested.length > 0 && <ToBeginWith starters={suggested} onAdd={mine.addSuggested} />}
        {starters.length > 0 && (
          <Table>
            {starters.map((starter, index) => (
              <li key={starter.key}>{open === starter.key ? formFor(starter) : rowOf(starter, index)}</li>
            ))}
          </Table>
        )}
        {mine.isFull && (
          <p className={css['full']} role="alert">
            {LABELS.deviceFull}
          </p>
        )}
      </div>
      {mine.box}
    </div>
  );
}

function Head({ onAdd }: { readonly onAdd: (() => void) | null }) {
  return (
    <>
      <header className={css['head']}>
        <div>
          <h1 className={css['title']}>{LABELS.myStarters}</h1>
          <p className={css['about']}>{LABELS.aboutStarters}</p>
        </div>
        {onAdd && (
          <button id={ADD} type="button" className={css['main']} onClick={onAdd}>
            {LABELS.addStarter}
          </button>
        )}
      </header>
      <p className={css['info']}>
        <span className={css['i']} aria-hidden="true">
          i
        </span>
        <span>
          {LABELS.starterMenus} <strong>{LABELS.saveAsStarter}</strong>.
        </span>
      </p>
    </>
  );
}

function Table({ children }: { readonly children: ReactNode }) {
  return (
    <>
      <section className={css['table']} aria-label="Sentence starters">
        <div className={css['heads']}>
          <span>{LABELS.starter}</span>
          <span className={css['uses']}>{LABELS.timesUsed}</span>
        </div>
        <ul className={css['rows']}>{children}</ul>
      </section>
      <p className={css['foot']}>{LABELS.starterOrder}</p>
    </>
  );
}

function Row(props: {
  readonly starter: MyStarter;
  readonly isFirst: boolean;
  readonly isLast: boolean;
  readonly onMove: (by: -1 | 1) => void;
  readonly onEdit: () => void;
  readonly onDelete: () => void;
}) {
  const { starter, onMove } = props;
  const act = (
    does: 'up' | 'down' | 'edit' | 'delete',
    name: string,
    look: string,
    onPress: () => void,
    isOff = false,
  ) => (
    <button
      id={buttonId(starter.key, does)}
      type="button"
      className={css['act']}
      data-does={does}
      aria-label={`${name}: ${starter.text}`}
      disabled={isOff}
      onClick={onPress}
    >
      {look}
    </button>
  );
  return (
    <div className={css['row']}>
      <Words starter={starter} />
      <span className={css['uses']}>{starter.uses}</span>
      <span className={css['acts']}>
        {act('up', 'Move up', '↑', () => onMove(-1), props.isFirst)}
        {act('down', 'Move down', '↓', () => onMove(1), props.isLast)}
        {act('edit', 'Edit', 'Edit', props.onEdit)}
        {act('delete', 'Delete', '✕', props.onDelete)}
      </span>
    </div>
  );
}

const Words = ({ starter }: { readonly starter: Starter }) => (
  <div>
    <p className={css['words']}>{starter.text}</p>
    <p className={css['pills']}>
      <StarterPills type={starter.type} context={starter.context} tags={starter.tags} />
    </p>
  </div>
);

/** The six a teacher with none can begin with. */
function ToBeginWith({ starters, onAdd }: { readonly starters: readonly Starter[]; readonly onAdd: () => void }) {
  return (
    <section className={css['none']} aria-label="Sentence starters">
      <p>{LABELS.noStarters}</p>
      <ul className={css['rows']}>
        {starters.map(starter => (
          <li key={starter.id}>
            <Words starter={starter} />
          </li>
        ))}
      </ul>
      <button type="button" className={css['main']} onClick={onAdd}>
        {LABELS.addTheseStarters}
      </button>
    </section>
  );
}
