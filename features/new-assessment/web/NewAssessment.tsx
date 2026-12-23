import { useEffect, useRef } from 'react';
import { readClass } from '../../../data-api/classes.ts';
import { isLocked } from '../../../data-api/open.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { LABELS } from '../model/labels.ts';
import { Competencies } from './Competencies.tsx';
import { Details } from './Details.tsx';
import css from './NewAssessment.module.css';
import { Scoring } from './Scoring.tsx';
import type { Form } from './useNewAssessment.tsx';

/** The form that makes an assessment. */
export function NewAssessment(props: {
  readonly form: Form;
  /** Back to where the teacher came from. The page asks first when something would be lost. */
  readonly onLeave: () => void;
  /** The same form in today's FullVision, which has the rest of its options. */
  readonly fullForm: string;
  readonly categoriesPage: string;
}) {
  const { form, onLeave } = props;
  const page = useRef<HTMLElement>(null);
  const className = useDoor(() => readClass(form.classId))?.name;
  const create = () => {
    if (form.create()) onLeave();
  };
  useFirstField(page);
  useFormKeys(page, create, onLeave);
  return (
    <section ref={page} className={css['page']} aria-labelledby="new-assessment">
      <div className={css['scroll']}>
        <div className={css['form']}>
          <header className={css['head']}>
            <h1 id="new-assessment" className={css['title']}>
              {LABELS.newAssessment}
            </h1>
            <p className={css['class']}>{className}</p>
          </header>
          <Details form={form} categoriesPage={props.categoriesPage} />
          <Competencies form={form} />
          <Scoring form={form} />
        </div>
      </div>
      <Foot form={form} fullForm={props.fullForm} onLeave={onLeave} onCreate={create} />
      {form.box}
    </section>
  );
}

/** Always in view, whatever is scrolled. */
function Foot(props: {
  readonly form: Form;
  readonly fullForm: string;
  readonly onLeave: () => void;
  readonly onCreate: () => void;
}) {
  const { form } = props;
  const problem = form.problemAt('form');
  return (
    <footer className={css['foot']}>
      <div className={css['form']}>
        <p className={css['more']}>
          <a className={css['link']} href={props.fullForm} onClick={form.leaveBy}>
            {LABELS.moreOptions}
          </a>
          <span>{LABELS.startsAgain}</span>
        </p>
        {problem && (
          <p role="alert" className={css['problem']}>
            {problem}
          </p>
        )}
        <button type="button" className={css['cancel']} onClick={props.onLeave}>
          Cancel
        </button>
        <button type="button" className={css['create']} onClick={props.onCreate}>
          {LABELS.create}
        </button>
      </div>
    </footer>
  );
}

type Page = React.RefObject<HTMLElement | null>;

/** The keyboard starts in the title, once the page takes typing. */
function useFirstField(page: Page): void {
  const isWaiting = useDoor(isLocked);
  useEffect(() => {
    if (!isWaiting && document.activeElement === document.body) page.current?.querySelector('input')?.focus();
  }, [isWaiting, page]);
}

/** Control or Command and Enter creates it, and Escape is Cancel. An open window or menu has Escape first. */
function useFormKeys(page: Page, create: () => void, leave: () => void): void {
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      const isInside = event.target instanceof Node && page.current?.contains(event.target);
      if (event.defaultPrevented || event.isComposing || event.repeat) return;
      if (event.key === 'Enter' && (event.metaKey || event.ctrlKey) && isInside) {
        event.preventDefault();
        create();
      }
      if (event.key === 'Escape' && (isInside || event.target === document.body)) leave();
    };
    document.addEventListener('keydown', press);
    return () => document.removeEventListener('keydown', press);
  });
}
