import type { MouseEvent, ReactNode } from 'react';
import { useEffect, useRef } from 'react';
import { readClass } from '../../../data-api/classes.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { isLocked } from '../../../data-api/open.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import button from '../../../ui/Button.module.css';
import { LABELS as SHARED } from '../../../ui/labels.ts';
import { goneWords } from '../model/form.ts';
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
  readonly onLeave: (isCreated: boolean) => void;
  /** The same form in today's FullVision, which has the rest of its options. */
  readonly fullForm: string;
  readonly categoriesPage: string;
  /** A press on a link to today's FullVision. */
  readonly onOut: (event: MouseEvent<HTMLAnchorElement>) => void;
}) {
  const { form, onLeave } = props;
  const page = useRef<HTMLElement>(null);
  const isOpen = !form.shut;
  const create = () => {
    if (isOpen && form.create()) onLeave(true);
  };
  const leave = () => onLeave(false);
  useFirstField(page);
  useFormKeys(page, create, leave);
  const out = (href: string, words: string) => (
    <a className={css['link']} href={href} onClick={props.onOut}>
      {words}
    </a>
  );
  return (
    <section ref={page} className={css['page']} aria-labelledby="new-assessment">
      <div className={css['scroll']}>
        <div className={css['form']}>
          <Head classId={form.classId} />
          {isOpen ? (
            <>
              <Details form={form} addCategories={out(props.categoriesPage, LABELS.addCategories)} />
              <Competencies form={form} />
              <Scoring form={form} />
            </>
          ) : (
            <p>{form.shut}</p>
          )}
        </div>
      </div>
      <Foot
        form={form}
        fullForm={isOpen && out(props.fullForm, LABELS.moreOptions)}
        onLeave={leave}
        onCreate={isOpen && create}
      />
      {form.box}
    </section>
  );
}

function Head({ classId }: { readonly classId: ClassId }) {
  const className = useDoor(() => readClass(classId))?.name;
  return (
    <header className={css['head']}>
      <h1 id="new-assessment" className={css['title']}>
        {LABELS.newAssessment}
      </h1>
      <p className={css['class']}>{className}</p>
    </header>
  );
}

/** Always in view, whatever is scrolled. */
function Foot(props: {
  readonly form: Form;
  readonly fullForm: ReactNode;
  readonly onLeave: () => void;
  readonly onCreate: (() => void) | false;
}) {
  const { form, fullForm, onCreate } = props;
  const problem = form.problemAt('form');
  return (
    <footer className={css['foot']}>
      <div className={css['form']}>
        <p role="status" className={css['gone']}>
          {goneWords(form.gone)}
        </p>
        {problem && (
          <p role="alert" className={css['stop']}>
            {problem}
          </p>
        )}
        <p className={css['more']}>
          {fullForm}
          {fullForm && <span>{LABELS.startsAgain}</span>}
        </p>
        <button type="button" className={button['outline']} onClick={props.onLeave}>
          {onCreate ? SHARED.cancel : SHARED.back}
        </button>
        {onCreate && (
          <button type="button" className={button['main']} onClick={onCreate}>
            {LABELS.create}
          </button>
        )}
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
