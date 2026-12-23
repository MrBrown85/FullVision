import type { ReactNode } from 'react';
import { may } from '../../../data-api/access.ts';
import type { ClassDetails } from '../../../data-api/classDetails.ts';
import { saveClassDetail } from '../../../data-api/classDetails.ts';
import { Segments } from '../../../ui/Segments.tsx';
import { blockChosen, BLOCKS, LONGEST_BLOCK, otherBlock } from '../model/blocks.ts';
import css from './ClassSettings.module.css';
import type { TabProps } from './ClassSettings.tsx';
import details from './DetailsTab.module.css';
import { useSavedOnLeaving } from './useSavedOnLeaving.ts';

/** Details. Each part saves as the teacher leaves it. */
export function DetailsTab({ of, today }: TabProps) {
  const name = useSavedOnLeaving(of.id, 'name', of.name);
  const readOnly = !may(of.id, 'manage');
  return (
    <section className={css['card']} aria-labelledby="class-settings-details">
      <h2 id="class-settings-details" className={details['title']}>
        Class Details
      </h2>
      <div className={details['pair']}>
        <div>
          <Named label="Class Name">
            <input
              className={details['box']}
              readOnly={readOnly}
              aria-describedby="class-settings-name-problem"
              {...name.box}
            />
          </Named>
          {name.refusal === 'blank name' && (
            <p id="class-settings-name-problem" role="alert" className={details['problem']}>
              Class name is required
            </p>
          )}
        </div>
        <div className={details['named']}>
          Grade Level
          <p className={details['grade']}>
            {of.grade || 'None'}
            <a className={css['link']} href={today}>
              Change in Today’s FullVision
            </a>
          </p>
        </div>
      </div>
      <Block of={of} readOnly={readOnly} />
      <Words of={of} detail="description" label="Description" example="Optional course description…" />
      <Words
        of={of}
        detail="lateWork"
        label="Late Work Policy"
        example="e.g. Late assignments lose 10% per day, up to 3 days."
        hint="class-settings-late"
      />
      <p id="class-settings-late" className={details['hint']}>
        Optional. Printed reports with a Score Distribution block show it.
      </p>
    </section>
  );
}

function Named({ label, children }: { readonly label: string; readonly children: ReactNode }) {
  return (
    <label className={details['named']}>
      {label}
      {children}
    </label>
  );
}

/** A box of a few lines. */
function Words(props: {
  readonly of: ClassDetails;
  readonly detail: 'description' | 'lateWork';
  readonly label: string;
  readonly example: string;
  /** The id of a line that says more. */
  readonly hint?: string;
}) {
  const { of, detail } = props;
  const { box } = useSavedOnLeaving(of.id, detail, of[detail]);
  return (
    <Named label={props.label}>
      <textarea
        className={details['box']}
        rows={2}
        placeholder={props.example}
        aria-describedby={props.hint}
        readOnly={!may(of.id, 'manage')}
        {...box}
      />
    </Named>
  );
}

/** One click on a choice saves it. Anything else is typed beside them. */
function Block({ of, readOnly }: { readonly of: ClassDetails; readonly readOnly: boolean }) {
  const { box } = useSavedOnLeaving(of.id, 'block', otherBlock(of.block));
  return (
    <div className={details['named']}>
      Block
      <div className={details['blocks']}>
        <Segments
          label="Block"
          kind="toggles"
          segments={BLOCKS}
          chosen={blockChosen(of.block, box.value)}
          onChoose={block => saveClassDetail(of.id, 'block', block)}
        />
        <input
          className={details['box']}
          maxLength={LONGEST_BLOCK}
          placeholder="Other, e.g. Lunch club"
          aria-label="Other block or group"
          readOnly={readOnly}
          {...box}
        />
      </div>
    </div>
  );
}
