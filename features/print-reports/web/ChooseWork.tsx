import { useState } from 'react';
import { Switch } from 'react-aria-components';
import type { ReportCard } from '../../../data-api/reportCard.ts';
import { readReportCard } from '../../../data-api/reportCard.ts';
import type { Student } from '../../../data-api/students.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Box, Foot } from '../../../ui/Box.tsx';
import { SearchBox } from '../../../ui/SearchBox.tsx';
import { LABELS, WORDS } from '../model/labels.ts';
import { count } from '../model/panel.ts';
import type { WorkToChoose } from '../model/rows.ts';
import { leaveOff, workToChoose } from '../model/rows.ts';
import { rowsOff, setRowsOff } from '../model/setup.ts';
import css from './ChooseWork.module.css';
import { Told } from './Told.tsx';
import type { PrintReportsPage } from './usePrintReports.ts';

/** Choose Assessments: which pieces the list and the feedback cards leave out. No grade changes with it. */
export function ChooseWork(props: {
  readonly page: PrintReportsPage;
  readonly student: Student;
  readonly onClose: () => void;
}) {
  const { page, student, onClose } = props;
  const { classId, report, setup, scope } = page;
  const [typed, setTyped] = useState('');
  const card = useDoor(() => readReportCard(classId, student.id, report).card);
  if (!card) return null;
  const work = workToChoose(card, setup, student.id, scope);
  const found = work.filter(({ name, about }) => `${name} ${about}`.toLowerCase().includes(typed.trim().toLowerCase()));
  const listed = work.filter(({ isListed }) => isListed).length;
  const { turn, turnAll } = turning(page, student, card, work);
  return (
    <Box title={LABELS.chooseAssessments} wide={520} onClose={onClose}>
      <p className={css['about']}>
        {listed} of {work.length} listed for {scope ? student.shortName : 'the class'}
      </p>
      <div className={css['tools']}>
        <SearchBox
          label={LABELS.searchAssessments}
          placeholder={LABELS.searchAssessments}
          clearLabel={LABELS.clearSearch}
          text={typed}
          onType={setTyped}
          isFirst
        />
        <span className={css['about']}>Turn On Only:</span>
        <button type="button" onClick={() => turnAll(true)}>
          {LABELS.everything}
        </button>
        <button type="button" onClick={() => turnAll(false)}>
          {LABELS.turnAllOff}
        </button>
      </div>
      <Pieces work={found} hasAny={work.length > 0} called={student.shortName} onTurn={turn} />
      <p className={css['about']}>{WORDS.missingAlways}</p>
      <Foot>
        <button type="button" className={css['done']} onClick={onClose}>
          {LABELS.done}
        </button>
      </Foot>
      {page.told && <Told page={page} told={page.told} />}
    </Box>
  );
}

/** Listing a piece, or leaving it off, for whoever changes apply to. */
function turning(page: PrintReportsPage, student: Student, card: ReportCard, work: readonly WorkToChoose[]) {
  const { setup, scope, change } = page;
  const known = card.work.map(({ id, title }) => ({ id, name: title }));
  const whose = scope ? `for ${student.shortName}` : 'for everyone';
  const turn = (row: WorkToChoose, isOn: boolean) =>
    change(
      leaveOff(setup, 'assessments', known, row, !isOn, { shown: student.id, scope }),
      `${isOn ? 'Listed' : 'Left off'} ${row.name} ${whose}`,
    );
  const turnAll = (isOn: boolean) => {
    const { byClass, byStudent } = rowsOff(setup, 'assessments', known, student.id);
    // One this student hasn't got stays as another student's list left it.
    const others = (scope ? byStudent : byClass).filter(({ id }) => !work.some(row => row.id === id));
    const free = work.filter(({ heldOff }) => !heldOff);
    const changed = free.filter(({ isListed }) => isListed !== isOn).length;
    const all = scope ? student.shortName : `all ${count(page.students.length, 'student', 'students')}`;
    if (!changed) return;
    const next = isOn ? [] : [...others, ...free];
    change(
      setRowsOff(setup, 'assessments', next, scope),
      `Changed ${count(changed, 'assessment', 'assessments')} for ${all}`,
    );
  };
  return { turn, turnAll };
}

function Pieces(props: {
  readonly work: readonly WorkToChoose[];
  readonly hasAny: boolean;
  readonly called: string;
  readonly onTurn: (row: WorkToChoose, isOn: boolean) => void;
}) {
  const { work, hasAny, called, onTurn } = props;
  if (!work.length) return <p className={css['nothing']}>{hasAny ? WORDS.noMatch : WORDS.noAssessments}</p>;
  return (
    <ul className={css['work']}>
      {work.map(row => (
        <li key={row.id} data-off={!row.isListed || undefined}>
          <div>
            <p className={css['name']}>{row.name}</p>
            <p className={css['about']}>
              {row.about}
              {row.heldOff && ` · Left off for ${row.heldOff === 'class' ? 'the class' : `${called} only`}`}
            </p>
          </div>
          <span className={css['result']} data-missing={row.isMissing || undefined}>
            {row.result}
          </span>
          <Switch
            className={css['onOff'] ?? ''}
            aria-label={row.name}
            isSelected={row.isListed}
            isDisabled={row.heldOff !== null}
            onChange={isOn => onTurn(row, isOn)}
          >
            <span className={css['switch']} />
          </Switch>
        </li>
      ))}
    </ul>
  );
}
