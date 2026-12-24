import type { ComponentProps } from 'react';
import { readCategories } from '../../../data-api/assessments.ts';
import { readModules } from '../../../data-api/competencies.ts';
import { readStudents } from '../../../data-api/students.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import type { WorkKind } from '../../../data-api/workAsked.ts';
import { Icon } from '../../../ui/Icon.tsx';
import { LABELS } from '../model/labels.ts';
import { dueWords, peekButtons } from '../model/studentWork.ts';
import { chosenOf, seenByWords } from '../model/together.ts';
import type { Form } from './useNewAssessment.tsx';
import css from './WorkPeek.module.css';

const BUTTONS: Readonly<Record<WorkKind, readonly [ComponentProps<typeof Icon>['name'], string]>> = {
  recording: ['microphone', LABELS.recordHere],
  photos: ['camera', LABELS.useCamera],
  files: ['file', LABELS.chooseFile],
  writing: ['edit', LABELS.writeHere],
  link: ['link', LABELS.addLink],
};

/** The student's own card for this work, as the first student it is for will see it. It follows the form. */
export function WorkPeek({ form, lit }: { readonly form: Form; readonly lit: WorkKind | null }) {
  const { classId, draft } = form;
  const { work } = draft;
  const students = useDoor(() => readStudents(classId, 'lastName'));
  const categories = useDoor(() => readCategories(classId));
  const modules = useDoor(() => readModules(classId));
  const nameOf = (list: readonly { readonly id: string; readonly name: string }[], id: string | null) =>
    list.find(one => one.id === id)?.name;
  const first = chosenOf(students, draft.together)[0] ?? students[0];
  const seenBy = seenByWords(students, draft.together);
  const category = nameOf(categories, draft.categoryId);
  const buttons = peekButtons(work);
  const title = draft.title.trim();
  return (
    <aside className={css['peek']}>
      <p className={css['who']}>{first ? first.name.split(' ')[0] : LABELS.yourStudent} Sees</p>
      <div className={css['card']}>
        <p className={css['top']}>
          <span>{nameOf(modules, draft.moduleId)}</span>
          {draft.due && <span className={css['due']}>{dueWords(draft.due)}</span>}
        </p>
        <p className={css['title']} data-empty={!title || undefined}>
          {title || LABELS.yourTitle}
        </p>
        {category && <span className={css['category']}>{category}</span>}
        {buttons.map(kind => (
          <Way key={kind} icon={BUTTONS[kind][0]} words={BUTTONS[kind][1]} isLit={kind === lit} />
        ))}
        {buttons.length === 1 && buttons[0] === 'photos' && <p className={css['hint']}>{LABELS.photoEach}</p>}
        {work.takes && work.ownGroups !== 'no' && (
          <>
            <p className={css['sub']}>{LABELS.workTogether}</p>
            <Way icon="people" words={LABELS.startGroup} isLine />
          </>
        )}
      </div>
      {seenBy && <p className={css['fact']}>{seenBy}</p>}
    </aside>
  );
}

/** A picture of a button on the student's page: it does nothing here. */
const Way = (props: {
  readonly icon: ComponentProps<typeof Icon>['name'];
  readonly words: string;
  readonly isLit?: boolean;
  readonly isLine?: boolean;
}) => (
  <span className={css['way']} data-lit={props.isLit || undefined} data-line={props.isLine || undefined}>
    <Icon name={props.icon} />
    {props.words}
  </span>
);
