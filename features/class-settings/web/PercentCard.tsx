import type { ClassId } from '../../../data-api/ids.ts';
import { stepPercents } from '../../../data-api/percentSetup.ts';
import { Card } from '../../../ui/Card.tsx';
import { Picker } from '../../../ui/Picker.tsx';
import type { Ask } from '../../../ui/useQuestion.tsx';
import { LABELS } from '../model/labels.ts';
import { addCategory, setWhole, splitWeights } from '../model/percentDraft.ts';
import { percentRules, ROUNDINGS, totalSaid } from '../model/percentWords.ts';
import { STEPS } from '../model/scale.ts';
import { CategoryLines, CategoryRows, Uncategorized } from './CategoryRows.tsx';
import { ChangedNotice } from './ChangedNotice.tsx';
import { EditButtons } from './EditButtons.tsx';
import css from './Grading.module.css';
import parts from './Parts.module.css';
import type { Percent } from './usePercent.ts';
import { WeightBar } from './WeightBar.tsx';

interface Props {
  readonly classId: ClassId;
  readonly percent: Percent;
  readonly isUsed: boolean;
  readonly canChange: boolean;
  readonly ask: Ask;
  readonly say: (words: string) => void;
  readonly onCopy: () => void;
}

const firstName = () => document.querySelector<HTMLElement>(`input[aria-label="${LABELS.categoryName}"]`);

/** How the letter grade and % come from points and proficiency. Locked until Edit. */
export function PercentCard(props: Props) {
  const { classId, percent } = props;
  const { draft, saved } = percent;
  const shown = draft ?? { ...saved, saved, moves: [] };
  const rules = percentRules(stepPercents(saved.scale)[STEPS.indexOf('3')] ?? 0);
  return (
    <Card
      title={LABELS.coursePercent}
      beside={<EditButtons percent={percent} canChange={props.canChange} first={firstName} />}
    >
      <p className={parts['hint']}>{LABELS.aboutCoursePercent}</p>
      {!props.isUsed && <p className={parts['notice']}>{LABELS.percentNotUsed}</p>}
      <ChangedNotice classId={classId} typed={percent.lost?.categories ?? []} onDismiss={percent.dismiss} />
      <WeightBar
        categories={shown.categories}
        onSplit={draft && ((at, weight) => percent.change(splitWeights(draft, at, weight)))}
      />
      <span className={parts['label']}>{LABELS.categories}</span>
      {!shown.categories.length && <p className={parts['hint']}>{LABELS.noCategories}</p>}
      {draft ? (
        <CategoryRows {...{ classId, draft }} onChange={percent.change} ask={props.ask} say={props.say} />
      ) : (
        <CategoryLines categories={saved.categories} />
      )}
      {shown.categories.length > 0 && <p className={parts['hint']}>{LABELS.aboutModes}</p>}
      <Uncategorized classId={classId} draft={shown} onChange={draft && percent.change} />
      {draft && (
        <div className={parts['between']}>
          <button type="button" className={parts['link']} onClick={() => percent.change(addCategory(draft))}>
            {LABELS.addCategory}
          </button>
          <button type="button" className={parts['link']} onClick={props.onCopy}>
            {LABELS.copyFrom}
          </button>
          <span role="status">{totalSaid(draft)}</span>
        </div>
      )}
      <ShownAs percent={percent} />
      <div className={css['rule']}>
        <strong>{LABELS.howPercentWorks}</strong>
        {rules.map(rule => (
          <p key={rule}>{rule}</p>
        ))}
      </div>
    </Card>
  );
}

function ShownAs({ percent: { draft, saved, change } }: Pick<Props, 'percent'>) {
  const chosen = (draft ?? saved).isWhole ? 'whole' : 'decimal';
  return (
    <div className={css['choice']}>
      <span>
        <span className={parts['label']}>{LABELS.showPercentAs}</span>
        <span className={parts['hint']}>{LABELS.aboutWhole}</span>
      </span>
      {draft ? (
        <Picker
          label={LABELS.showPercentAs}
          isSmall
          choices={ROUNDINGS}
          chosen={chosen}
          onChoose={id => change(setWhole(draft, id === 'whole'))}
        />
      ) : (
        <span>{ROUNDINGS.find(({ id }) => id === chosen)?.name}</span>
      )}
    </div>
  );
}
