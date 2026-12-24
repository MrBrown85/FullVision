import { useId, useState } from 'react';
import type { RubricId } from '../../../../data-api/ids.ts';
import { readFormStart, readRubrics } from '../../../../data-api/newAssessment.ts';
import { readOtherClasses } from '../../../../data-api/otherClasses.ts';
import { useDoor } from '../../../../data-api/useDoor.ts';
import type { WholeRubric } from '../../../../data-api/wholeRubric.ts';
import { countOf, LABELS } from '../../model/labels.ts';
import type { MadeRubric } from '../../model/rubricChosen.ts';
import { chosenRubric, isWritten, madeOf, newBlank } from '../../model/rubricChosen.ts';
import { discardRubric } from '../../model/rubricEdit.ts';
import text from '../NewAssessment.module.css';
import type { Form } from '../useNewAssessment.tsx';
import { ChooseRubric } from './ChooseRubric.tsx';
import { Chosen } from './Chosen.tsx';
import { CopyRubric } from './CopyRubric.tsx';
import { EachRow } from './EachRow.tsx';
import { Editor } from './Editor.tsx';
import css from './RubricPart.module.css';
import type { Start, StartId } from './Starts.tsx';
import { Starts } from './Starts.tsx';

/** The rubric it is scored on: the one chosen, or the ways to start one. */
export function RubricPart({ form }: { readonly form: Form }) {
  const { classId, draft } = form;
  // A new assessment opens with Blank Rubric open, and the keyboard still in the title.
  const [open, setOpen] = useState<StartId | null>(form.editing || draft.rubricId ? null : 'blank');
  const [isAsked, setIsAsked] = useState(false);
  const panel = useId();
  const chosen = useDoor(() => chosenRubric(classId, draft));
  const use = useRubricUse(form, () => setOpen(null));
  const press = (id: StartId | null) => {
    setIsAsked(true);
    setOpen(open === id ? null : id);
  };
  const problem = form.problemAt('rubric');
  const close = () => setOpen(null);
  const body = (id: StartId) => <OpenStart id={id} form={form} isAsked={isAsked} onClose={close} onUse={use} />;
  if (chosen)
    return open === 'blank' || open === 'choose' ? (
      body(open)
    ) : (
      <Chosen form={form} rubric={chosen} onOpen={press} onUse={use} />
    );
  return (
    <div className={css['part']} data-wrong={!!problem || undefined}>
      <StartsHere
        form={form}
        open={open}
        panel={panel}
        aria-describedby={problem && `${panel}-problem`}
        onPress={press}
      />
      {problem && (
        <p id={`${panel}-problem`} className={text['problem']}>
          {problem}
        </p>
      )}
      {open && (
        <div id={panel} role="tabpanel" aria-labelledby={`${panel}-${open}`}>
          {body(open)}
        </div>
      )}
      {(!open || open === 'blank') && <LastUsed form={form} onUse={id => use({ made: null, id })} />}
    </div>
  );
}

function OpenStart(props: {
  readonly id: StartId;
  readonly form: Form;
  readonly isAsked: boolean;
  readonly onClose: () => void;
  readonly onUse: (used: RubricUsed) => void;
}) {
  const { id, form, onClose, onUse } = props;
  const { made } = form.draft;
  if (id === 'blank') return <Blank form={form} isAsked={props.isAsked} onDone={onClose} onUse={onUse} />;
  if (id === 'choose')
    return (
      <ChooseRubric
        form={form}
        onClose={onClose}
        onUse={chosen => onUse({ made: made?.rubric.id === chosen ? made : null, id: chosen })}
      />
    );
  return (
    <CopyRubric
      form={form}
      onClose={onClose}
      onUse={rubric => onUse({ made: { rubric, from: null, keepsEach: true }, id: rubric.id })}
    />
  );
}

export interface RubricUsed {
  readonly made: MadeRubric | null;
  readonly id: RubricId | null;
}

/** Puts a rubric on the form. On scored work it asks first: another rubric starts unscored. */
function useRubricUse(form: Form, onUsed: () => void) {
  return ({ made, id }: RubricUsed) => {
    const put = (isSure: boolean) => {
      if (!isSure) return;
      form.change({ made, rubricId: id, blank: null });
      onUsed();
    };
    form.askRubric(id).then(put, reportError);
  };
}

/** Blank Rubric, or the one made here opened again. */
function Blank(props: {
  readonly form: Form;
  readonly isAsked: boolean;
  readonly onDone: () => void;
  readonly onUse: (used: RubricUsed) => void;
}) {
  const { form, onDone, onUse } = props;
  const [fresh] = useState(newBlank);
  const { made, rubricId } = form.draft;
  const again = made && made.rubric.id === rubricId ? { start: made.rubric, now: made.rubric } : fresh;
  const blank = form.draft.blank ?? again;
  const change = (now: WholeRubric) => form.change({ blank: { ...blank, now } });
  const cancel = async () => {
    if (isWritten(blank) && !(await form.ask(discardRubric(blank.now)))) return;
    form.change({ blank: null });
    onDone();
  };
  return (
    <Editor
      classId={form.classId}
      label={again === fresh ? LABELS.blankRubric : LABELS.editRubric}
      rubric={blank.now}
      onChange={change}
      isAsked={props.isAsked}
      each={row => <EachRow form={form} id={row.id} written={blank.now} />}
      onSave={rubric => onUse({ made: madeOf(rubric, made), id: rubric.id })}
      onCancel={() => void cancel().catch(reportError)}
    />
  );
}

function StartsHere(props: {
  readonly form: Form;
  readonly open: StartId | null;
  readonly panel: string;
  readonly 'aria-describedby': string | undefined;
  readonly onPress: (id: StartId) => void;
}) {
  const { classId } = props.form;
  const count = useDoor(() => readRubrics(classId)).length;
  const others = useDoor(() => readOtherClasses(classId)).length;
  const starts: readonly Start[] = [
    { id: 'blank', name: LABELS.blankRubric, shortName: LABELS.blank, about: LABELS.fromNothing, isOff: false },
    {
      id: 'choose',
      name: LABELS.chooseRubric,
      shortName: LABELS.choose,
      about: count ? `From this class’s ${countOf(count, 'rubric')}.` : LABELS.noRubrics,
      isOff: !count,
    },
    {
      id: 'copy',
      name: LABELS.copyFrom,
      shortName: LABELS.copy,
      about: others ? LABELS.anyClass : LABELS.noClasses,
      isOff: !others,
    },
  ];
  const { form: _form, ...rest } = props;
  return <Starts {...rest} starts={starts} />;
}

function LastUsed({ form, onUse }: { readonly form: Form; readonly onUse: (id: RubricId) => void }) {
  const { lastRubricId } = useDoor(() => readFormStart(form.classId));
  const rubrics = useDoor(() => readRubrics(form.classId));
  const last = rubrics.find(({ id }) => id === lastRubricId);
  if (!last) return null;
  return (
    <p className={text['hint']}>
      {LABELS.lastUsed} <b>{last.name}</b>{' '}
      <button type="button" className={text['link']} onClick={() => onUse(last.id)}>
        {LABELS.useAgain}
      </button>
    </p>
  );
}
