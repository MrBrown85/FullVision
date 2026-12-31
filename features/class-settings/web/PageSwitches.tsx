import type { ReactNode } from 'react';
import { useEffect, useId, useRef, useState } from 'react';
import type { GradingStyle } from '../../../data-api/classes.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { previewLearning } from '../../../data-api/preview.ts';
import type { PageStudent } from '../../../data-api/pageStudents.ts';
import type { PageChange } from '../../../data-api/pageSwitches.ts';
import { changePage, countDrafts, readPageSwitches, releasesDrafts, setExtra } from '../../../data-api/pageSwitches.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Card } from '../../../ui/Card.tsx';
import { Segments } from '../../../ui/Segments.tsx';
import { Switch } from '../../../ui/Switch.tsx';
import type { Ask } from '../../../ui/useQuestion.tsx';
import { PAGE_LABELS } from '../model/pageLabels.ts';
import { askReturn, exceptionsSaid, RETURN_WAYS, wouldSee } from '../model/studentPage.ts';
import parts from './Parts.module.css';
import css from './StudentPageTab.module.css';
import type { TabProps } from './TabProps.ts';

/** Changing the page or Return Grades. What returns drafts counts them first, and asks. */
function useChange(classId: ClassId, ask: Ask) {
  const [said, setSaid] = useState('');
  const isHere = useRef(true);
  useEffect(() => {
    isHere.current = true;
    return () => {
      isHere.current = false;
    };
  }, []);
  const make = async (change: PageChange) => {
    setSaid(PAGE_LABELS.changing);
    if (releasesDrafts(change)) {
      const drafts = await countDrafts(classId);
      // The teacher has gone: nothing is asked over another page, and nothing changes.
      if (!isHere.current) return;
      setSaid(drafts === null ? PAGE_LABELS.couldNotCount : '');
      if (drafts === null) return;
      const question = askReturn(drafts);
      if (question && !(await ask(question))) return;
      setSaid(PAGE_LABELS.changing);
    }
    const isMade = await changePage(classId, change);
    setSaid(isMade ? '' : PAGE_LABELS.couldNotChange);
  };
  return {
    said,
    isBusy: said === PAGE_LABELS.changing,
    change: (change: PageChange) => void make(change).catch(reportError),
  };
}

/** The switch for the whole page. */
export function PageSwitch({ classId, ask }: { readonly classId: ClassId; readonly ask: Ask }) {
  const { isOn } = useDoor(() => readPageSwitches(classId));
  const { said, isBusy, change } = useChange(classId, ask);
  return (
    <Card>
      <div className={parts['between']}>
        <div>
          <strong>Student Page</strong>
          <p className={parts['hint']}>{isOn ? PAGE_LABELS.isOnSays : PAGE_LABELS.isOffSays}</p>
        </div>
        <Switch label="Student Page" isOn={isOn} isOff={isBusy} onChange={to => change({ isOn: to })} />
      </div>
      <Said words={said} />
    </Card>
  );
}

const Said = ({ words }: { readonly words: string }) => (
  <p role="status" className={parts['hint']} hidden={!words}>
    {words}
  </p>
);

function Row(props: {
  readonly name: string;
  readonly about: string;
  readonly isOn: boolean;
  readonly onChange: (isOn: boolean) => void;
  readonly children?: ReactNode;
}) {
  const id = useId();
  return (
    <div className={css['row']}>
      <div>
        <strong>{props.name}</strong>
        <p id={id} className={parts['hint']}>
          {props.about}
        </p>
      </div>
      <Switch label={props.name} describedBy={id} isOn={props.isOn} onChange={props.onChange} />
      {props.children}
    </div>
  );
}

interface SwitchesProps extends Pick<TabProps, 'of' | 'ask'> {
  readonly students: readonly PageStudent[];
  readonly previewed: PageStudent | null;
  readonly onExceptions: () => void;
}

/** What students can do on their page. */
export function Switches(props: SwitchesProps) {
  const { of, ask } = props;
  const { extras, hasPhotos, style } = useDoor(() => readPageSwitches(of.id));
  return (
    <Card title="Student Page">
      <p className={parts['hint']}>{PAGE_LABELS.aboutSwitches}</p>
      <ReturnGrades classId={of.id} ask={ask} />
      {extras && (
        <>
          <Row
            name={PAGE_LABELS.sendWork}
            about={PAGE_LABELS.aboutSendWork}
            isOn={extras.sendWork}
            onChange={isOn => setExtra(of.id, 'sendWork', isOn)}
          >
            {(extras.sendWork || hasPhotos) && <p className={parts['hint']}>{PAGE_LABELS.photosStay}</p>}
          </Row>
          <Row
            name={PAGE_LABELS.reflectOnFeedback}
            about={PAGE_LABELS.aboutReflect}
            isOn={extras.reflect}
            onChange={isOn => setExtra(of.id, 'reflect', isOn)}
          />
          <OverallRow {...props} isOn={extras.overall} style={style} />
        </>
      )}
      <div className={css['row']}>
        <div>
          <strong>{PAGE_LABELS.reflections}</strong>
          <p className={parts['hint']}>{PAGE_LABELS.aboutReflections}</p>
        </div>
      </div>
    </Card>
  );
}

function OverallRow(props: SwitchesProps & { readonly isOn: boolean; readonly style: GradingStyle }) {
  const { of, students, previewed, onExceptions, isOn, style } = props;
  const others = exceptionsSaid(students, isOn);
  return (
    <Row
      name={PAGE_LABELS.showOverall}
      about={PAGE_LABELS.aboutOverall}
      isOn={isOn}
      onChange={to => setExtra(of.id, 'overall', to)}
    >
      {others && (
        <button type="button" className={parts['link']} onClick={onExceptions}>
          {others}
        </button>
      )}
      <p className={parts['hint']}>
        {wouldSee(style)}{' '}
        {previewed && (
          <button
            type="button"
            className={parts['link']}
            onClick={event => void previewLearning(of.id, previewed.id, event.currentTarget).catch(reportError)}
          >
            {PAGE_LABELS.seeWhat}
          </button>
        )}
      </p>
    </Row>
  );
}

function ReturnGrades({ classId, ask }: { readonly classId: ClassId; readonly ask: Ask }) {
  const { returns } = useDoor(() => readPageSwitches(classId));
  const { said, isBusy, change } = useChange(classId, ask);
  return (
    <div className={css['row']}>
      <div>
        <strong>{PAGE_LABELS.returnGrades}</strong>
        <p className={parts['hint']}>{PAGE_LABELS.aboutReturns}</p>
      </div>
      <Segments
        label={PAGE_LABELS.returnGrades}
        kind="toggles"
        segments={RETURN_WAYS}
        chosen={returns ?? ''}
        isOff={isBusy}
        onChoose={way => way && way !== returns && change({ returns: way })}
      />
      <Said words={said} />
      {!returns && <p className={parts['hint']}>{PAGE_LABELS.notChosen}</p>}
      <p className={parts['hint']}>{PAGE_LABELS.aboutUpdated}</p>
    </div>
  );
}
