import type { ReactNode } from 'react';
import { useState } from 'react';
import type { AssessmentId, ClassId, RubricId } from '../../../data-api/ids.ts';
import { copyRubricTo, duplicateRubric } from '../../../data-api/linkedRubrics.ts';
import { setShowsStats } from '../../../data-api/rubricStats.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { readClass } from '../../../data-api/classes.ts';
import { ActionMenu } from '../../../ui/ActionMenu.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import { Picker } from '../../../ui/Picker.tsx';
import { SwitchRow } from '../../../ui/SwitchRow.tsx';
import { LABELS } from '../model/labels.ts';
import type { ShownRubric } from '../model/shown.ts';
import { readShown } from '../model/shown.ts';
import type { BankPage } from './Bank.tsx';
import { CopyBox } from './CopyBox.tsx';
import { DeleteBox } from './DeleteBox.tsx';
import { OverallBar, ShownGrid } from './ShownGrid.tsx';
import css from './RubricBank.module.css';
import { Title } from './Title.tsx';

interface Props extends BankPage {
  readonly chosen: { readonly from: ClassId; readonly id: RubricId } | null;
  readonly hasOthers: boolean;
  readonly onAll: () => void;
  /** Back to This Class, on this rubric. */
  readonly onHere: (id: RubricId) => void;
}

/** The rubric chosen, to read but not to type in. */
export function Pane(props: Props) {
  const { classId, chosen } = props;
  const [only, setOnly] = useState<{ readonly rubricId: RubricId; readonly id: AssessmentId } | null>(null);
  const one = only && only.rubricId === chosen?.id ? only.id : '';
  const shown = useDoor(() => chosen && readShown(classId, { from: chosen.from, rubricId: chosen.id, only: one }));
  if (!shown) return <Nothing {...props} />;
  const { soFar, elsewhere } = shown;
  return (
    <div className={css['pane']}>
      <Heading {...props} shown={shown} />
      {elsewhere?.note && <p className={css['note']}>{elsewhere.note}</p>}
      {shown.isAdvanced && <p className={css['about']}>{LABELS.boxesRule}</p>}
      {soFar && <SoFarLine soFar={soFar} only={one} onOnly={id => setOnly(id ? { rubricId: shown.id, id } : null)} />}
      <div className={css['scroll']}>
        <ShownGrid shown={shown} />
      </div>
      {soFar?.overall && <OverallBar spread={soFar.overall} isSeveral={soFar.isSeveral} />}
      {elsewhere ? (
        elsewhere.hasMissing && (
          <p className={css['about']}>
            <span className={css['chip']}>{LABELS.matches}</span> <Here classId={classId} words="Found in" />{' '}
            <span className={css['chip']} data-missing>
              {LABELS.noMatchChip}
            </span>{' '}
            <Here classId={classId} words="Not in" />
          </p>
        )
      ) : (
        <UsedIn {...props} key={shown.id} shown={shown} />
      )}
    </div>
  );
}

const Here = ({ classId, words }: { readonly classId: ClassId; readonly words: string }) =>
  `${words} ${readClass(classId)?.name ?? ''}`;

function Nothing({ leads, onNew, hasOthers, onAll }: Props) {
  return (
    <div className={css['nothing']}>
      <h3>{LABELS.noneHere}</h3>
      <button type="button" className={css['main']} onClick={() => onNew(leads.blank('standard'))}>
        {LABELS.newRubric}
      </button>
      {hasOthers && (
        <button type="button" className={css['outline']} onClick={onAll}>
          {LABELS.copyFromOther}
        </button>
      )}
    </div>
  );
}

function Heading(props: Props & { readonly shown: ShownRubric }) {
  const { classId, shown } = props;
  const [isNaming, setNaming] = useState(false);
  return (
    <header className={css['head']}>
      <Title
        key={shown.id}
        classId={classId}
        shown={shown}
        isNaming={isNaming}
        saving={props.saving}
        onDone={() => setNaming(false)}
      />
      <span className={css['actions']}>
        {shown.elsewhere ? <CopyHere {...props} /> : <Main {...props} />}
        <button type="button" className={css['outline']} onClick={() => props.leads.print(shown.classId, shown.id)}>
          {LABELS.print}
        </button>
        {!shown.elsewhere && <More {...props} onRename={() => setNaming(true)} />}
      </span>
    </header>
  );
}

const Main = ({ shown, onEdit }: Props & { readonly shown: ShownRubric }) => (
  <button type="button" className={css['main']} onClick={() => onEdit(shown.id)}>
    {LABELS.edit}
  </button>
);

function CopyHere({ classId, shown, onHere }: Props & { readonly shown: ShownRubric }) {
  const here = useDoor(() => readClass(classId)?.name ?? '');
  const copy = async () => {
    const made = await copyRubricTo(shown.classId, shown.id, [classId]);
    if (made[classId]) onHere(made[classId]);
  };
  return (
    <button type="button" className={css['main']} onClick={() => void copy().catch(reportError)}>
      Copy to {here}
    </button>
  );
}

/** Copy to Class, and ⋯. */
function More(props: Props & { readonly shown: ShownRubric; readonly onRename: () => void }) {
  const { classId, shown, onHere } = props;
  const [isCopying, setCopying] = useState(false);
  const [isDeleting, setDeleting] = useState(false);
  const duplicate = () => {
    const copy = duplicateRubric(classId, shown.id);
    if (copy) onHere(copy);
  };
  return (
    <>
      {props.hasOthers && (
        <button type="button" className={css['outline']} onClick={() => setCopying(true)}>
          {LABELS.copyToClass}
        </button>
      )}
      <ActionMenu
        label={LABELS.moreActions}
        actions={[
          { name: LABELS.duplicate, onChoose: duplicate },
          { name: LABELS.rename, onChoose: props.onRename },
          { name: LABELS.deleteRubric, isDanger: true, onChoose: () => setDeleting(true) },
        ]}
      >
        <Icon name="more" />
      </ActionMenu>
      {isDeleting && <DeleteBox classId={classId} rubricId={shown.id} onClose={() => setDeleting(false)} />}
      {isCopying && (
        <CopyBox classId={classId} rubricId={shown.id} tell={props.tell} onClose={() => setCopying(false)} />
      )}
    </>
  );
}

function SoFarLine(props: {
  readonly soFar: NonNullable<ShownRubric['soFar']>;
  readonly only: AssessmentId | '';
  readonly onOnly: (id: AssessmentId | '') => void;
}) {
  const { soFar } = props;
  return (
    <div className={css['soFar']}>
      <b>{LABELS.classSoFar}</b>
      {soFar.isOn && <span>{soFar.words}</span>}
      {soFar.isOn && soFar.works.length > 0 && (
        <Picker<AssessmentId | ''>
          isSmall
          label={LABELS.counted}
          choices={[
            { id: '', name: LABELS.allAssessments },
            ...soFar.works.map(({ id, title }) => ({ id, name: title })),
          ]}
          chosen={props.only}
          onChoose={props.onOnly}
        />
      )}
      {soFar.isOn && <span>{LABELS.onlyYou}</span>}
      <span className={css['ends']}>
        <SwitchRow label={LABELS.showStats} isOn={soFar.isOn} onChange={setShowsStats} />
      </span>
    </div>
  );
}

const FEW = 4;

/** Each assessment on it, newest first, four at most until the rest are asked for. */
function UsedIn({ shown, leads, onClose }: Props & { readonly shown: ShownRubric }) {
  const [isAll, setAll] = useState(false);
  const uses = isAll ? shown.uses : shown.uses.slice(0, FEW);
  const rest = shown.uses.length - uses.length;
  const go = (lead: () => void) => () => {
    onClose();
    lead();
  };
  const more: ReactNode = rest > 0 && (
    <button type="button" className={css['link']} onClick={() => setAll(true)}>
      + {rest} More
    </button>
  );
  return (
    <footer className={css['uses']}>
      {uses.length > 0 && <b>{LABELS.usedIn}</b>}
      {uses.map(({ id, title }) => (
        <button key={id} type="button" className={css['use']} onClick={go(() => leads.openWork(id))}>
          {title || 'Untitled'}
        </button>
      ))}
      {more}
      <button type="button" className={`${css['link']} ${css['ends']}`} onClick={go(() => leads.useInNew(shown.id))}>
        {LABELS.useInNew}
      </button>
    </footer>
  );
}
