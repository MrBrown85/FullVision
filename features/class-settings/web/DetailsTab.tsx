import { may } from '../../../data-api/access.ts';
import type { ClassDetails, DetailRefusal, TypedDetail } from '../../../data-api/classDetails.ts';
import { saveClassDetail } from '../../../data-api/classDetails.ts';
import { Card } from '../../../ui/Card.tsx';
import { Field } from '../../../ui/Field.tsx';
import { Segments } from '../../../ui/Segments.tsx';
import { blockChosen, BLOCKS, LONGEST_BLOCK, otherBlock } from '../model/blocks.ts';
import css from './DetailsTab.module.css';
import type { TabProps } from './TabProps.ts';
import { useSavedOnLeaving } from './useSavedOnLeaving.ts';

const REFUSED: Readonly<Record<DetailRefusal, string>> = {
  'blank name': 'A class needs a name.',
  'not allowed': 'This class can’t be changed.',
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
    <Card title="Class Details">
      <div className={css['pairs']}>
        <Field label="Class Name" {...name} />
        <Field
          label="Grade Level"
          placeholder="None"
          text={of.grade}
          isOptional
          hint={<a href={today}>Change in Today’s FullVision</a>}
        />
        {/* One press on a choice saves it. */}
        <div className={css['block']}>
          Block
          <Segments
            label="Block"
            kind="toggles"
            segments={BLOCKS}
            chosen={blockChosen(of.block, otherOne.text)}
            onChoose={block => saveClassDetail(of.id, 'block', block)}
            isOff={!may(of.id, 'manage')}
          />
        </div>
        <Field
          label="Other Block or Group"
          placeholder="Other, e.g. Lunch club"
          maxLength={LONGEST_BLOCK}
          isOptional
          {...otherOne}
        />
      </div>
      <Field label="Description" placeholder="Optional course description…" lines={2} isOptional {...description} />
      <Field
        label="Late Work Policy"
        placeholder="e.g. Late assignments lose 10% per day, up to 3 days."
        hint="Optional. Printed reports with a Score Distribution block show it."
        lines={2}
        isOptional
        {...lateWork}
      />
    </Card>
  );
}
