import type { Layout } from '../../../data-api/addWorkKept.ts';
import { Icon } from '../../../ui/Icon.tsx';
import { Segments } from '../../../ui/Segments.tsx';
import type { Done, GradeInOrder } from '../model/done.ts';
import { LABELS } from '../model/labels.ts';
import type { AddWorkPage } from '../model/page.ts';
import css from './Header.module.css';

/** The top: the way back, what this is for, and the one button that adds it all. */
export function Header(props: {
  readonly page: AddWorkPage;
  readonly isRunning: boolean;
  readonly layout: Layout;
  readonly onLayout: (layout: Layout) => void;
  readonly onLeave: () => void;
  readonly onAdd: () => void;
  readonly onGrade: (asked: GradeInOrder, opener: HTMLElement) => void;
}) {
  const { page, isRunning, onLeave } = props;
  return (
    <header className={css['bar']}>
      <button
        type="button"
        className={css['back']}
        aria-label={LABELS.back}
        title={LABELS.back}
        disabled={isRunning}
        onClick={onLeave}
      >
        <Icon name="opensList" />
      </button>
      <div className={css['titles']}>
        <h1 className={css['title']}>{LABELS.addWork}</h1>
        <p className={css['about']}>{page.about}</p>
      </div>
      {page.done ? (
        <Finished done={page.done} onLeave={onLeave} onGrade={props.onGrade} />
      ) : (
        <>
          <Segments
            label={LABELS.layout}
            kind="toggles"
            segments={LAYOUTS}
            chosen={props.layout}
            onChoose={props.onLayout}
          />
          <button type="button" className={css['button']} disabled={isRunning} onClick={onLeave}>
            {LABELS.cancel}
          </button>
          {!page.nobody && (
            <button type="button" className={css['main']} disabled={page.button.isOff} onClick={props.onAdd}>
              {page.button.words}
            </button>
          )}
        </>
      )}
    </header>
  );
}

const LAYOUTS = [
  { id: 'column', name: LABELS.column },
  { id: 'grid', name: LABELS.grid },
] as const;

const Finished = (props: {
  readonly done: Done;
  readonly onLeave: () => void;
  readonly onGrade: (asked: GradeInOrder, opener: HTMLElement) => void;
}) => (
  <>
    {props.done.grade.map(each => (
      <button
        key={each.classId}
        type="button"
        className={css['button']}
        onClick={event => props.onGrade(each, event.currentTarget)}
      >
        {each.words}
      </button>
    ))}
    {/* oxlint-disable-next-line jsx-a11y/no-autofocus -- the button that was pressed has gone */}
    <button type="button" className={css['main']} autoFocus onClick={props.onLeave}>
      {LABELS.done}
    </button>
  </>
);
