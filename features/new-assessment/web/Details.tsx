import type { ReactNode } from 'react';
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
export function Details({ form, addCategories }: { readonly form: Form; readonly addCategories: ReactNode }) {
  const { classId, draft, change } = form;
  const { studentsSee } = useDoor(() => readFormStart(classId));
  const modules = useDoor(() => readModules(classId));
  return (
    <div className={css['card']}>
      <Part name={LABELS.title} at="title" problem={form.problemAt('title')}>
        {said => (
          <input
            {...said}
            className={part['box']}
            type="text"
            placeholder={LABELS.titleExample}
            value={draft.title}
            onChange={event => change({ title: event.target.value })}
          />
        )}
      </Part>
      <Part name={LABELS.description} hint={studentsSee && LABELS.studentsRead}>
        {said => (
          <textarea
            {...said}
            className={part['box']}
            rows={2}
            value={draft.description}
            onChange={event => change({ description: event.target.value })}
          />
        )}
      </Part>
      <div className={css['row']}>
        <Category form={form} addCategories={addCategories} />
        <Part name={LABELS.module} at="module" problem={form.problemAt('module')}>
          {said => (
            <Picker<ModuleId | ''>
              {...said}
              label={LABELS.module}
              choices={[{ id: '', name: LABELS.noModule }, ...modules]}
              chosen={draft.moduleId ?? ''}
              onChoose={id => change({ moduleId: id || null })}
            />
          )}
        </Part>
        <Dates form={form} />
      </div>
    </div>
  );
}

function Dates({ form }: { readonly form: Form }) {
  const { classId, draft, change } = form;
  const seen = useDoor(() => seenFrom(classId, draft));
  return (
    <>
      <Part name={LABELS.assigned} hint={seen}>
        {said => <DayBox {...said} day={draft.assigned} onPick={day => change(withAssigned(draft, day))} />}
      </Part>
      <Part name={LABELS.due} hint={isDueEarly(draft) && LABELS.dueEarly}>
        {said => <DayBox {...said} day={draft.due} onPick={due => change({ due })} />}
      </Part>
    </>
  );
}

function Category({ form, addCategories }: { readonly form: Form; readonly addCategories: ReactNode }) {
  const categories = useDoor(() => readCategories(form.classId));
  const none = { id: '', name: categories.length ? LABELS.chooseCategory : LABELS.noCategory } as const;
  const add = (
    <>
      {LABELS.noCategories} {addCategories}
    </>
  );
  return (
    <Part name={LABELS.category} at="category" problem={form.problemAt('category')} hint={!categories.length && add}>
      {said => (
        <Picker<CategoryId | ''>
          {...said}
          label={LABELS.category}
          choices={[none, ...categories]}
          chosen={form.draft.categoryId ?? ''}
          onChoose={id => form.change({ categoryId: id || null })}
        />
      )}
    </Part>
  );
}

/** A day, picked or typed. */
function DayBox(props: { readonly day: string; readonly onPick: (day: string) => void }) {
  const { day, onPick, ...said } = props;
  return (
    <input
      {...said}
      className={part['box']}
      type="date"
      max="9999-12-31"
      value={day}
      onChange={event => onPick(event.target.value)}
    />
  );
}
