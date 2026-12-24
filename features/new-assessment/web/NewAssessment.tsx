import type { MouseEvent, ReactNode } from 'react';
import { useEffect, useRef } from 'react';
import { readClass } from '../../../data-api/classes.ts';
import type { AssessmentId } from '../../../data-api/ids.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { LABELS } from '../model/labels.ts';
import type { SaveAs, Saved } from '../model/saving.ts';
import { scoredNote } from '../model/questions.ts';
import { Competencies } from './Competencies.tsx';
import { Details } from './Details.tsx';
import { Foot } from './Foot.tsx';
import css from './NewAssessment.module.css';
import { Scoring } from './Scoring.tsx';
import { StudentWork } from './StudentWork.tsx';
import type { Form } from './useNewAssessment.tsx';

/** What the page puts on the form for a quiz. */
export interface QuizOn {
  /** Null for an assessment with no quiz. */
  readonly card: ReactNode;
  readonly mayBeSaved: () => boolean;
  /** '' while the teacher sets Max Points. */
  readonly pointsSetBy: string;
}

/** The form that makes an assessment, or changes one. */
export function NewAssessment(props: {
  readonly form: Form;
  /** Back to where the teacher came from. The page asks first when something would be lost. */
  readonly onLeave: () => void;
  /** Saved, with the id it has. The page stays for Create and Add Another. */
  readonly onSaved: (saved: Saved, id: AssessmentId, as: SaveAs) => void;
  /** The quiz on it, in place of what students send. */
  readonly quiz: QuizOn;
  readonly categoriesPage: string;
  /** A press on a link to today's FullVision. */
  readonly onOut: (event: MouseEvent<HTMLAnchorElement>) => void;
}) {
  const { form, onLeave, onSaved, quiz } = props;
  const page = useRef<HTMLElement>(null);
  const save = (as: SaveAs) => {
    if (!quiz.mayBeSaved()) return;
    const { id } = form.editing ?? form.draft;
    form
      .save(as)
      .then(saved => saved && onSaved(saved, id, as))
      .catch(reportError);
  };
  useFormKeys(page, isMore => save(form.editing ? 'save' : isMore ? 'another' : 'create'), onLeave);
  const out = (href: string, words: string) => (
    <a className={css['link']} href={href} onClick={props.onOut}>
      {words}
    </a>
  );
  return (
    <section ref={page} className={css['page']} aria-labelledby="new-assessment">
      <div className={css['scroll']}>
        <div className={css['form']}>
          <Head form={form} />
          <Details form={form} addCategories={out(props.categoriesPage, LABELS.addCategories)} />
          <Scoring form={form} pointsSetBy={quiz.pointsSetBy} />
          <Competencies form={form} />
          {quiz.card ?? <StudentWork form={form} />}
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
  return (
    <header className={css['head']}>
      <h1 id="new-assessment" className={css['title']}>
        {form.editing ? LABELS.editAssessment : LABELS.newAssessment}
      </h1>
      <p className={css['class']}>{className}</p>
      {note && <p className={css['class']}>{note}</p>}
    </header>
  );
}

type Page = React.RefObject<HTMLElement | null>;

/** Control or Command and Enter saves it, with Shift it adds another, and Escape is Cancel. An open window or menu has
    Escape first. */
function useFormKeys(page: Page, save: (isMore: boolean) => void, leave: () => void): void {
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      const isInside = event.target instanceof Node && page.current?.contains(event.target);
      if (event.defaultPrevented || event.isComposing || event.repeat) return;
      if (event.key === 'Enter' && (event.metaKey || event.ctrlKey) && isInside) {
        event.preventDefault();
        save(event.shiftKey);
      }
      if (event.key === 'Escape' && (isInside || event.target === document.body)) leave();
    };
    document.addEventListener('keydown', press);
    return () => document.removeEventListener('keydown', press);
  });
}
