import { may } from '../../../data-api/access.ts';
import type { ClassDetails, TypedDetail } from '../../../data-api/classDetails.ts';
import { saveClassDetail } from '../../../data-api/classDetails.ts';
import { Card } from '../../../ui/Card.tsx';
import { Field } from '../../../ui/Field.tsx';
import { Segments } from '../../../ui/Segments.tsx';
import type { Ask } from '../../../ui/useQuestion.tsx';
import { blockChoices, blockChosen, longestBlock, otherBlock } from '../model/blocks.ts';
import { askGradeLevel, detailRefusalSays } from '../model/details.ts';
import { LABELS } from '../model/labels.ts';
import css from './DetailsTab.module.css';
import type { TabProps } from './TabProps.ts';
import { useSavedOnLeaving } from './useSavedOnLeaving.ts';

function useDetail(of: ClassDetails, detail: TypedDetail, saved = of[detail]) {
  const save = (typed: string) => {
    const why = saveClassDetail(of.id, detail, typed);
    return why ? detailRefusalSays(why) : undefined;
  };
  return useSavedOnLeaving(`class-settings|${of.id}|${detail}`, saved, may(of.id, 'manage') ? save : null);
}

/** A new grade level can change how a course % rounds, and so a grade: it asks first when one would. */
function useGradeLevel(of: ClassDetails, ask: Ask) {
  const save = (typed: string) => {
    const question = askGradeLevel(of.id, typed);
    const keep = () => void saveClassDetail(of.id, 'grade', typed);
    if (question) ask({ ...question, message: question.words.join('\n') }).then(isYes => isYes && keep(), reportError);
    else keep();
    return undefined;
  };
  return useSavedOnLeaving(`class-settings|${of.id}|grade`, of.grade, may(of.id, 'manage') ? save : null);
}

/** Details. Each part saves as the teacher leaves it. */
export function DetailsTab({ of, ask }: TabProps) {
  const name = useDetail(of, 'name');
  const grade = useGradeLevel(of, ask);
  const otherOne = useDetail(of, 'block', otherBlock(of.block));
  const description = useDetail(of, 'description');
  const lateWork = useDetail(of, 'lateWork');
  return (
    <Card title={LABELS.classDetails}>
      <div className={css['pairs']}>
        <Field label={LABELS.className} {...name} />
        <Field label={LABELS.gradeLevel} placeholder={LABELS.gradeLevelExample} isOptional {...grade} />
        {/* One press on a choice saves it. */}
        <div className={css['block']}>
          {LABELS.block}
          <Segments
            label={LABELS.block}
            kind="toggles"
            segments={blockChoices()}
            chosen={blockChosen(of.block, otherOne.text)}
            onChoose={block => saveClassDetail(of.id, 'block', block)}
            isOff={!may(of.id, 'manage')}
          />
        </div>
        <Field
          label={LABELS.otherBlock}
          placeholder={LABELS.otherBlockExample}
          maxLength={longestBlock()}
          isOptional
          {...otherOne}
        />
      </div>
      <Field label={LABELS.description} placeholder={LABELS.descriptionExample} lines={2} isOptional {...description} />
      <Field
        label={LABELS.lateWork}
        placeholder={LABELS.lateWorkExample}
        hint={LABELS.lateWorkHint}
        lines={2}
        isOptional
        {...lateWork}
      />
    </Card>
  );
}
