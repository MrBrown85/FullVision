import type { ReactNode } from 'react';
import { readCategories } from '../../../data-api/assessments.ts';
import { readModules } from '../../../data-api/competencies.ts';
import type { CategoryId, ModuleId } from '../../../data-api/ids.ts';
import { readFormStart } from '../../../data-api/newAssessment.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Field } from '../../../ui/Field.tsx';
import { Labelled } from '../../../ui/Labelled.tsx';
import { Picker } from '../../../ui/Picker.tsx';
import { isDueEarly, seenFrom, withAssigned } from '../model/draft.ts';
import { LABELS } from '../model/labels.ts';
import css from './NewAssessment.module.css';
import type { Form } from './useNewAssessment.tsx';

/** What it is, where it goes and when. */
export function Details({ form, addCategories }: { readonly form: Form; readonly addCategories: ReactNode }) {
  const { classId, draft, change } = form;
  const { studentsSee } = useDoor(() => readFormStart(classId));
  const modules = useDoor(() => readModules(classId));
  return (
    <div className={css['card']}>
      <Field
        label={LABELS.title}
        placeholder={LABELS.titleExample}
        problem={form.problemAt('title')}
        text={draft.title}
        onType={title => change({ title })}
      />
      <Field
        label={LABELS.description}
        hint={studentsSee && LABELS.studentsRead}
        lines={2}
        isOptional
        text={draft.description}
        onType={description => change({ description })}
      />
      <div className={css['row']}>
        <Category form={form} addCategories={addCategories} />
        <Labelled label={LABELS.module}>
          {said => (
            <Picker<ModuleId | ''>
              {...said}
              label={LABELS.module}
              choices={[{ id: '', name: LABELS.noModule }, ...modules]}
              chosen={draft.moduleId ?? ''}
              onChoose={id => change({ moduleId: id || null })}
            />
          )}
        </Labelled>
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
      <Labelled label={LABELS.assigned} hint={seen}>
        {said => <DayBox {...said} day={draft.assigned} onPick={day => change(now => withAssigned(now, day))} />}
      </Labelled>
      <Labelled label={LABELS.due} hint={<span role="status">{isDueEarly(draft) && LABELS.dueEarly}</span>}>
        {said => <DayBox {...said} day={draft.due} onPick={due => change({ due })} />}
      </Labelled>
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
    <Labelled label={LABELS.category} problem={form.problemAt('category')} hint={!categories.length && add}>
      {said => (
        <Picker<CategoryId | ''>
          {...said}
          label={LABELS.category}
          choices={[none, ...categories]}
          chosen={form.draft.categoryId ?? ''}
          onChoose={id => form.change({ categoryId: id || null })}
        />
      )}
    </Labelled>
  );
}

/** A day, picked or typed. */
function DayBox(props: { readonly day: string; readonly onPick: (day: string) => void }) {
  const { day, onPick, ...said } = props;
  return (
    <input
      {...said}
      className={css['day']}
      type="date"
      max="9999-12-31"
      value={day}
      onChange={event => onPick(event.target.value)}
    />
  );
}
