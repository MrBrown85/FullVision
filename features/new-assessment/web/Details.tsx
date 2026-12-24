import type { ReactNode } from 'react';
import { readCategories } from '../../../data-api/assessments.ts';
import { readModules } from '../../../data-api/competencies.ts';
import type { CategoryId, ModuleId } from '../../../data-api/ids.ts';
import { readFormStart } from '../../../data-api/newAssessment.ts';
import { isLocked } from '../../../data-api/open.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Card } from '../../../ui/Card.tsx';
import { Field } from '../../../ui/Field.tsx';
import { Labelled } from '../../../ui/Labelled.tsx';
import { Picker } from '../../../ui/Picker.tsx';
import { isDueEarly, seenFrom, withAssigned } from '../model/draft.ts';
import { LABELS } from '../model/labels.ts';
import { Classes } from './Classes.tsx';
import css from './NewAssessment.module.css';
import { Handouts } from './Handouts.tsx';
import { Kind } from './Kind.tsx';
import { Students } from './Students.tsx';
import type { Form } from './useNewAssessment.tsx';

/** What it is, where it goes and when. */
export function Details({ form, addCategories }: { readonly form: Form; readonly addCategories: ReactNode }) {
  const { classId, draft, change } = form;
  const { studentsSee } = useDoor(() => readFormStart(classId));
  const isWaiting = useDoor(isLocked);
  const modules = useDoor(() => readModules(classId));
  return (
    <Card>
      <div data-title>
        <Field
          label={LABELS.title}
          placeholder={LABELS.titleExample}
          isFirst={!isWaiting && !form.editing && !draft.title} // the page takes no typing while it waits
          problem={form.problemAt('title')}
          text={draft.title}
          onType={title => change({ title })}
        />
      </div>
      <Field
        label={LABELS.description}
        hint={studentsSee && LABELS.studentsRead}
        placeholder={LABELS.descriptionExample}
        lines={2}
        isOptional
        text={draft.description}
        onType={description => change({ description })}
      />
      <Handouts form={form} />
      <div className={css['row']}>
        <Category form={form} addCategories={addCategories} />
        <Kind form={form} />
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
      <Classes form={form} />
      <Students form={form} />
    </Card>
  );
}

function Dates({ form }: { readonly form: Form }) {
  const { classId, draft, change, editing } = form;
  const seen = useDoor(() => (editing ? '' : seenFrom(classId, draft)));
  return (
    <>
      <Field
        label={LABELS.assigned}
        hint={seen}
        type="date"
        isOptional
        text={draft.assigned}
        onType={day => change(now => withAssigned(now, day, !editing))}
      />
      <Field
        label={LABELS.due}
        hint={<span role="status">{isDueEarly(draft) && LABELS.dueEarly}</span>}
        type="date"
        isOptional
        text={draft.due}
        onType={due => change({ due })}
      />
    </>
  );
}

function Category({ form, addCategories }: { readonly form: Form; readonly addCategories: ReactNode }) {
  const categories = useDoor(() => readCategories(form.classId));
  const isNone = !categories.length || form.draft.scoring === 'dibels';
  const none = { id: '', name: isNone ? LABELS.noCategory : LABELS.chooseCategory } as const;
  const add = (
    <>
      {LABELS.noCategories} {addCategories}
    </>
  );
  return (
    <Labelled
      label={LABELS.category}
      problem={form.problemAt('category')}
      hint={form.isWhole && !categories.length && add}
    >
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
