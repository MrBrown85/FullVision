import { useDeferredValue, useState } from 'react';
import { checkStudent, lettersThatChange, readOverallNow } from '../../../data-api/checkStudent.ts';
import { readClassesToCopy } from '../../../data-api/copySetup.ts';
import { saveGradingStyle, saveLevelOrder, saveSetup } from '../../../data-api/gradingSetup.ts';
import type { SetupChange } from '../../../data-api/gradingSetup.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import type { Scale } from '../../../data-api/percentSetup.ts';
import { readStudents } from '../../../data-api/students.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Card } from '../../../ui/Card.tsx';
import { Segments } from '../../../ui/Segments.tsx';
import { effectSaid } from '../model/checkWords.ts';
import type { GradingTab as Shown } from '../model/grading.ts';
import { askSetup, LEVEL_ORDERS, readGradingTab, STYLES } from '../model/grading.ts';
import { LABELS } from '../model/labels.ts';
import type { Preset } from '../model/scale.ts';
import { presetScale } from '../model/scale.ts';
import type { CopyStart } from './CopySetup.tsx';
import { CopySetup } from './CopySetup.tsx';
import buttons from './EditButtons.module.css';
import { CheckCard } from './CheckCard.tsx';
import css from './Grading.module.css';
import { MethodCard } from './MethodCard.tsx';
import parts from './Parts.module.css';
import { PercentCard } from './PercentCard.tsx';
import { ScaleCard } from './ScaleCard.tsx';
import type { TabProps } from './TabProps.ts';
import { hasTypedTerms } from './useTerms.ts';
import type { Percent } from './usePercent.ts';
import { usePercent } from './usePercent.ts';
import { useRead } from './useRead.ts';

/** The student Check With a Student shows, by class, until the page is reloaded. */
const checking = new Map<string, StudentId>();

/** Grading: how a grade is shown and worked out, beside one student's grade with the settings as they stand. */
export function GradingTab(props: TabProps) {
  const { of, ask, say } = props;
  const tab = useDoor(() => readGradingTab(of.id));
  const percent = usePercent(props);
  const [preset, setPreset] = useState<Preset | null>(null);
  const { draft, saved } = percent;
  const shown = draft ? (preset ? presetScale(preset, draft.scale) : draft.scale) : saved.scale;
  const check = useCheck(props, draft ? shown : null);
  const { canChange } = tab;
  const { box: copyBox, copy } = useCopyBox(props, percent);
  const change = async (to: SetupChange) => {
    const question = askSetup(of.id, to);
    if (!question || (await ask({ ...question, message: question.words.join(' ') }))) saveSetup(of.id, to);
  };
  return (
    <div className={parts['stack']}>
      <StyleCard {...props} tab={tab} onCopy={() => copy({ way: 'to', only: null })} />
      {copyBox}
      <div className={css['body']}>
        <div className={css['lanes']}>
          <MethodCard tab={tab} onChange={to => void change(to).catch(reportError)} />
          <ScaleCard
            {...{ percent, canChange, shown }}
            onCopy={() => copy({ way: 'to', only: 'gradingScale' })}
            isPreview={preset !== null}
            onPreview={setPreset}
            effect={check ? effectSaid(check) : ''}
          />
          <PercentCard
            {...{ percent, canChange, ask, say }}
            classId={of.id}
            isUsed={tab.style !== 'proficiency'}
            onCopy={() => copy({ way: 'from', only: 'categories' })}
          />
        </div>
        {check ? (
          <CheckCard tab={tab} {...check} />
        ) : (
          <Card title={LABELS.checkStudent}>
            <p className={parts['hint']}>{LABELS.addStudentsToCheck}</p>
          </Card>
        )}
      </div>
    </div>
  );
}

/** Copy Grading Setup. It waits for what is being changed here: a copy would write over it. */
function useCopyBox({ of, say }: TabProps, percent: Percent) {
  const [copying, setCopying] = useState<CopyStart | null>(null);
  const copy = (start: CopyStart) => {
    if (percent.isChanged || hasTypedTerms(of.firstId)) return say(LABELS.saveEditsFirst);
    if (!readClassesToCopy(of.id).length) return say(LABELS.noOtherClasses);
    percent.cancel();
    return setCopying(start);
  };
  const box = copying && <CopySetup classId={of.id} start={copying} say={say} onClose={() => setCopying(null)} />;
  return { box, copy };
}

/** One student under the scale on the ruler. Null for a class with none. A drag doesn't wait for it. */
function useCheck({ of }: TabProps, scale: Scale | null) {
  const students = useDoor(() => readStudents(of.id, 'lastName'));
  const [picked, setPicked] = useState(checking.get(of.firstId));
  const settled = useDeferredValue(scale);
  const student = students.find(({ id }) => id === picked) ?? students[0];
  const read = useRead(() => {
    if (!student) return null;
    const checked = checkStudent(of.id, student.id, settled);
    const before = settled ? readOverallNow(of.id, student.id) : checked.overall;
    const was = before === checked.overall ? '' : `Was ${before || 'No scores yet'}`;
    return { checked, was, changes: settled ? lettersThatChange(of.id, settled) : [] };
  });
  if (!student || !read) return null;
  const onChoose = (id: StudentId) => {
    checking.set(of.firstId, id);
    setPicked(id);
  };
  return { ...read, students, chosen: student.id, name: `${student.firstName} ${student.lastName}`.trim(), onChoose };
}

function StyleCard({ of, tab, onCopy }: TabProps & { readonly tab: Shown; readonly onCopy: () => void }) {
  return (
    <Card
      title={LABELS.gradingSystem}
      beside={
        <div className={buttons['buttons']}>
          <button type="button" className={parts['outline']} onClick={onCopy}>
            {LABELS.copySetup}
          </button>
        </div>
      }
    >
      <p className={parts['hint']}>{LABELS.aboutGradingSystem}</p>
      <fieldset className={css['styles']} disabled={!tab.canChange} aria-label={LABELS.gradingSystem}>
        {STYLES.map(({ id, name, about, sample }) => (
          <label key={id} className={css['style']}>
            <input
              type="radio"
              name="class-settings-style"
              checked={tab.style === id}
              onChange={() => saveGradingStyle(of.id, id)}
            />
            <span className={css['name']}>{name}</span>
            <span>{about}</span>
            <span>
              {LABELS.studentsSee} <strong>{sample}</strong>
            </span>
          </label>
        ))}
      </fieldset>
      <div className={parts['row']}>
        <span className={parts['label']}>{LABELS.rubricLevels}</span>
        <Segments
          label={LABELS.rubricLevels}
          kind="toggles"
          segments={LEVEL_ORDERS}
          chosen={tab.levels}
          onChoose={levels => saveLevelOrder(of.id, levels)}
          isOff={!tab.canChange}
        />
        <span className={parts['hint']}>{LABELS.aboutRubricLevels}</span>
      </div>
    </Card>
  );
}
