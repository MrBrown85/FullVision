import { Card } from '../../../ui/Card.tsx';
import { LABELS } from '../model/labels.ts';
import type { NewClassDraft } from '../model/newClass.ts';
import { flipPairing, hasPairing, makeOwn, pairingsFor, pickGrade } from '../model/newClass.ts';
import { readCourse } from '../../../data-api/curriculum.ts';
import { CoursePicker } from './CoursePicker.tsx';
import courseCss from './CoursePicker.module.css';
import parts from './Parts.module.css';

/** Step one: every course this class teaches. */
export function ChooseCourses(props: {
  readonly draft: NewClassDraft;
  readonly onChange: (draft: NewClassDraft) => void;
}) {
  const { draft, onChange } = props;
  const pairings = pairingsFor(draft.grade).map(pairing => (
    <label key={pairing.name} className={courseCss['course']}>
      <input
        type="checkbox"
        checked={hasPairing(draft, pairing)}
        onChange={() => onChange(flipPairing(draft, pairing))}
        onKeyDown={event => event.key === 'Enter' && event.currentTarget.click()}
      />
      <strong>{pairing.name}</strong>
      <span>
        {pairing.courses.map(key => readCourse(key)?.name).join(' and ')}, {LABELS.taughtTogether}
      </span>
    </label>
  ));
  return (
    <Card title={LABELS.whatDoYouTeach}>
      <p className={parts['hint']}>{draft.grade ? LABELS.tickEvery : LABELS.pickGrade}</p>
      <CoursePicker
        grade={draft.grade}
        picked={draft.courses}
        onGrade={grade => onChange(pickGrade(draft, grade))}
        onPick={courses => onChange({ ...draft, courses })}
      >
        {pairings}
      </CoursePicker>
      <div>
        <button type="button" className={parts['link']} onClick={() => onChange(makeOwn(draft))}>
          {LABELS.makeYourOwn}
        </button>
      </div>
    </Card>
  );
}
