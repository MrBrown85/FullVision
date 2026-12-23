import { may } from '../../../data-api/access.ts';
import { saveDescription } from '../../../data-api/classDetails.ts';
import css from './ClassSettings.module.css';
import type { TabProps } from './ClassSettings.tsx';
import details from './DetailsTab.module.css';
import { useSavedOnLeaving } from './useSavedOnLeaving.ts';

/** Details. The class's name, block and late work policy reach students and families, and its grade level can change how
    a percent rounds, so those four are only shown here for now. */
export function DetailsTab({ of, today }: TabProps) {
  const { id, name, grade, blockLabel, lateWork } = of;
  const description = useSavedOnLeaving(`class-settings|${id}|description`, of.description, typed =>
    saveDescription(id, typed),
  );
  const shown = { 'Class Name': name, 'Grade Level': grade, Block: blockLabel, 'Late Work Policy': lateWork };
  return (
    <section className={css['card']} aria-labelledby="class-settings-details">
      <h2 id="class-settings-details" className={details['title']}>
        Class Details
      </h2>
      <dl className={details['shown']}>
        {Object.entries(shown).map(([label, words]) => (
          <div key={label} className={details['pair']}>
            <dt className={details['label']}>{label}</dt>
            <dd className={details['words']}>{words || 'None'}</dd>
          </div>
        ))}
      </dl>
      <a className={css['link']} href={today}>
        Change These in Today’s FullVision
      </a>
      <label className={details['label']}>
        Description
        <textarea
          className={details['box']}
          rows={3}
          placeholder="Optional course description…"
          readOnly={!may(id, 'manage')}
          {...description}
        />
      </label>
    </section>
  );
}
