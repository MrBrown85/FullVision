import { useEffect } from 'react';
import { LONGEST_DESCRIPTOR, loadLevelWording, readLevelWording } from '../../../../data-api/quizWording.ts';
import { useDoor } from '../../../../data-api/useDoor.ts';
import { SwitchRow } from '../../../../ui/SwitchRow.tsx';
import { LEVELS } from '../../model/answers.ts';
import { LABELS } from '../../model/labels.ts';
import links from '../Links.module.css';
import css from './parts.module.css';
import type { EditorOf } from './parts.tsx';
import { Named, Problem, problemAt } from './parts.tsx';

/** Text: how tall its box is, and by level what each level means. */
export function TextEdit(props: EditorOf) {
  const { question, onChange } = props;
  const { text } = question;
  return (
    <>
      <SwitchRow
        label={LABELS.longAnswer}
        isOn={text.isLong}
        onChange={isLong => onChange({ ...question, text: { ...text, isLong } })}
      />
      {text.isByLevel && <Descriptors {...props} />}
    </>
  );
}

/** The competency's own wording, until the teacher types in one. */
function Descriptors({ question, on, problems, onChange }: EditorOf) {
  const { text, competencyId } = question;
  const wording = useDoor(() => readLevelWording(on.classId, competencyId));
  const descriptors = text.descriptors ?? wording.descriptors;
  const isWanted = !text.descriptors && !wording.isReady;
  useEffect(() => {
    if (isWanted) loadLevelWording().catch(reportError);
  }, [isWanted]);
  const problem = problemAt(problems, 'levels');
  return (
    <Named name={LABELS.descriptors}>
      <ul className={css['list']}>
        {LEVELS.map(({ level, name }, at) => (
          <li key={level} className={css['item']}>
            <span className={links['tag']} data-level={level}>
              {name}
            </span>
            <textarea
              rows={2}
              className={css['input']}
              aria-label={`${name} descriptor`}
              aria-invalid={Boolean(problem && !descriptors[at]?.trim())}
              maxLength={LONGEST_DESCRIPTOR}
              value={descriptors[at] ?? ''}
              onChange={({ target }) =>
                onChange({
                  ...question,
                  text: {
                    ...text,
                    descriptors: descriptors.map((each, place) => (place === at ? target.value : each)),
                  },
                })
              }
            />
          </li>
        ))}
      </ul>
      <Problem>{problem}</Problem>
      <Problem>{problemAt(problems, 'assessedBy')}</Problem>
    </Named>
  );
}
