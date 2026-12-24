import type { MouseEvent, ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { readClass } from '../../../data-api/classes.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import button from '../../../ui/Button.module.css';
import { LABELS } from '../model/labels.ts';
import type { SavedWork } from '../model/afterSave.ts';
import type { SaveAs } from '../model/saving.ts';
import { scoredNote } from '../model/questions.ts';
import { Competencies } from './Competencies.tsx';
import { Details } from './Details.tsx';
import { Foot } from './Foot.tsx';
import css from './NewAssessment.module.css';
import { Past } from './Past.tsx';
import { Scoring } from './Scoring.tsx';
import { StudentWork } from './StudentWork.tsx';
import type { Form } from './useNewAssessment.tsx';

/** What the page puts on the form for a quiz. */
export interface QuizOn {
  /** Null for an assessment with no quiz. */
  readonly card: ReactNode;
  /** It had one, which goes when it is saved: students can be asked for work again. */
  readonly isTakenOff: boolean;
  readonly mayBeSaved: () => boolean;
  /** '' while the teacher sets Max Points. */
  readonly pointsSetBy: string;
}

/** The form that makes an assessment, or changes one. */
export function NewAssessment(props: {
  readonly form: Form;
  /** Back to where the teacher came from. The page asks first when something would be lost. */
  readonly onLeave: () => void;
  /** `isMore`: the form stays, for another. */
  readonly onSaved: (work: SavedWork, isMore: boolean) => void;
  /** The quiz on it, in place of what students send. */
  readonly quiz: QuizOn;
  readonly categoriesPage: string;
  /** A press on the link there. The form is kept for the way back. */
  readonly onCategories: (event: MouseEvent<HTMLAnchorElement>) => void;
}) {
  const { form, onLeave, onSaved, quiz } = props;
  const page = useRef<HTMLElement>(null);
  const save = (as: SaveAs) => {
    if (!quiz.mayBeSaved()) return;
    form
      .save(as)
      .then(saved => saved && onSaved(saved, as === 'another'))
      .catch(reportError);
  };
  useFormKeys(page, isMore => save(form.editing ? 'save' : isMore ? 'another' : 'create'), onLeave);
  const addCategories = (
    <a className={css['link']} href={props.categoriesPage} onClick={props.onCategories}>
      {LABELS.addCategories}
    </a>
  );
  return (
    <section ref={page} className={css['page']} aria-labelledby="new-assessment">
      <div className={css['scroll']}>
        <div className={css['form']}>
          <Head form={form} />
          <Details form={form} addCategories={addCategories} />
          <Scoring form={form} pointsSetBy={quiz.pointsSetBy} />
          <Competencies form={form} />
          {quiz.card ?? <StudentWork form={form} isQuizOff={quiz.isTakenOff} />}
        </div>
      </div>
      <Foot form={form} onLeave={onLeave} onSave={save} />
      {form.box}
    </section>
  );
}

function Head({ form }: { readonly form: Form }) {
  const className = useDoor(() => readClass(form.classId))?.name;
  const note = scoredNote(form.form);
  const [isPicking, setIsPicking] = useState(false);
  return (
    <header className={css['head']}>
      <h1 id="new-assessment" className={css['title']}>
        {form.editing ? LABELS.editAssessment : LABELS.newAssessment}
      </h1>
      <p className={css['class']}>{className}</p>
      {note && <p className={css['class']}>{note}</p>}
      {!form.editing && (
        <button type="button" className={`${button['outline']} ${css['past']}`} onClick={() => setIsPicking(true)}>
          {LABELS.startPast}
        </button>
      )}
      {isPicking && (
        <Past
          classId={form.classId}
          onClose={() => setIsPicking(false)}
          onPick={(from, id) => {
            setIsPicking(false);
            form.startFrom(from, id);
          }}
        />
      )}
    </header>
  );
}

type Page = React.RefObject<HTMLElement | null>;

/** Control or Command and Enter saves it, with Shift it adds another, and Escape is Cancel. An open window or menu has
    Escape first. */
function useFormKeys(page: Page, save: (isMore: boolean) => void, leave: () => void): void {
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      // On the page itself, what had the keyboard has gone.
      const isOn = event.target === document.body;
      const isInside = isOn || (event.target instanceof Node && page.current?.contains(event.target));
      if (event.defaultPrevented || event.isComposing || event.repeat) return;
      if (event.key === 'Enter' && (event.metaKey || event.ctrlKey) && isInside) {
        event.preventDefault();
        save(event.shiftKey);
      }
      if (event.key === 'Escape' && isInside) leave();
    };
    document.addEventListener('keydown', press);
    return () => document.removeEventListener('keydown', press);
  });
}
