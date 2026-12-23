import { readCategories } from '../../../data-api/assessments.ts';
import { readModules } from '../../../data-api/competencies.ts';
import type { CategoryId, ModuleId } from '../../../data-api/ids.ts';
import { readFormStart } from '../../../data-api/newAssessment.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Picker } from '../../../ui/Picker.tsx';
import { isDueEarly, seenFrom, withAssigned } from '../model/draft.ts';
import { LABELS } from '../model/labels.ts';
import css from './NewAssessment.module.css';
import { Part } from './Part.tsx';
import part from './Part.module.css';
import type { Form } from './useNewAssessment.tsx';

/** What it is, where it goes and when. */
export function Details({ form, categoriesPage }: { readonly form: Form; readonly categoriesPage: string }) {
  const { classId, draft, change } = form;
  const start = useDoor(() => readFormStart(classId));
  const modules = useDoor(() => readModules(classId));
  const noTitle = form.problemAt('title');
  return (
    <div className={css['card']}>
      <Part name={LABELS.title} at="title" problem={noTitle}>
        <input
          className={part['box']}
          type="text"
          placeholder={LABELS.titleExample}
          aria-invalid={!!noTitle}
          value={draft.title}
          onChange={event => change({ title: event.target.value })}
        />
      </Part>
      <Part name={LABELS.description} hint={start.studentsSee && LABELS.studentsRead}>
        <textarea
          className={part['box']}
          rows={2}
          value={draft.description}
          onChange={event => change({ description: event.target.value })}
        />
      </Part>
      <div className={css['row']}>
        <Category form={form} categoriesPage={categoriesPage} />
        <Part name={LABELS.module}>
          <Picker<ModuleId | ''>
            label={LABELS.module}
            choices={[{ id: '', name: LABELS.noModule }, ...modules]}
            chosen={draft.moduleId ?? ''}
            onChoose={id => change({ moduleId: id || null })}
          />
        </Part>
        <Part name={LABELS.assigned} hint={seenFrom(draft, start)}>
          <DayBox day={draft.assigned} onPick={day => change(withAssigned(draft, day))} />
        </Part>
        <Part name={LABELS.due} hint={isDueEarly(draft) && LABELS.dueEarly}>
          <DayBox day={draft.due} onPick={due => change({ due })} />
        </Part>
      </div>
    </div>
  );
}

function Category({ form, categoriesPage }: { readonly form: Form; readonly categoriesPage: string }) {
  const categories = useDoor(() => readCategories(form.classId));
  const none = { id: '', name: categories.length ? LABELS.chooseCategory : LABELS.noCategory } as const;
  const add = (
    <>
      {LABELS.noCategories}{' '}
      <a className={css['link']} href={categoriesPage} onClick={form.leaveBy}>
        {LABELS.addCategories}
      </a>
    </>
  );
  return (
    <Part name={LABELS.category} at="category" problem={form.problemAt('category')} hint={!categories.length && add}>
      <Picker<CategoryId | ''>
        label={LABELS.category}
        choices={[none, ...categories]}
        chosen={form.draft.categoryId ?? ''}
        onChoose={id => form.change({ categoryId: id || null })}
      />
    </Part>
  );
}

/** A day, picked or typed. */
const DayBox = ({ day, onPick }: { readonly day: string; readonly onPick: (day: string) => void }) => (
  <input
    className={part['box']}
    type="date"
    max="9999-12-31"
    value={day}
    onChange={event => onPick(event.target.value)}
  />
);
