import { may } from '../../../data-api/access.ts';
import type { ClassDetails, DetailRefusal, TypedDetail } from '../../../data-api/classDetails.ts';
import { saveClassDetail } from '../../../data-api/classDetails.ts';
import { Card } from '../../../ui/Card.tsx';
import { Field } from '../../../ui/Field.tsx';
import { Segments } from '../../../ui/Segments.tsx';
import { blockChoices, blockChosen, longestBlock, otherBlock } from '../model/blocks.ts';
import { LABELS } from '../model/labels.ts';
import css from './DetailsTab.module.css';
import type { TabProps } from './TabProps.ts';
import { useSavedOnLeaving } from './useSavedOnLeaving.ts';

const REFUSED: Readonly<Record<DetailRefusal, string>> = {
  'blank name': LABELS.needsName,
  'not allowed': LABELS.cantChange,
};

function useDetail(of: ClassDetails, detail: TypedDetail, saved = of[detail]) {
  const save = (typed: string) => {
    const why = saveClassDetail(of.id, detail, typed);
    return why ? REFUSED[why] : undefined;
  };
  return useSavedOnLeaving(`class-settings|${of.id}|${detail}`, saved, may(of.id, 'manage') ? save : null);
}

/** Details. Each part saves as the teacher leaves it. */
export function DetailsTab({ of, today }: TabProps) {
  const name = useDetail(of, 'name');
  const otherOne = useDetail(of, 'block', otherBlock(of.block));
  const description = useDetail(of, 'description');
  const lateWork = useDetail(of, 'lateWork');
  return (
    <Card title={LABELS.classDetails}>
      <div className={css['pairs']}>
        <Field label={LABELS.className} {...name} />
        <Field
          label={LABELS.gradeLevel}
          placeholder={LABELS.none}
          text={of.grade}
          isOptional
          hint={<a href={today}>{LABELS.changeInToday}</a>}
        />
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
