import { useEffect, useState } from 'react';
import type { SetupPart } from '../../../data-api/copySetup.ts';
import { copySetup, readClassesToCopy, readForCopy } from '../../../data-api/copySetup.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { Box, Foot } from '../../../ui/Box.tsx';
import { Segments } from '../../../ui/Segments.tsx';
import type { CopyPlan } from '../model/copySetup.ts';
import { alreadySaid, copiedSaid, copyOf, PARTS_AT_FIRST, planCopy } from '../model/copySetup.ts';
import { LABELS } from '../model/labels.ts';
import { CopyChoices } from './CopyChoices.tsx';
import { CopyReview } from './CopyReview.tsx';
import parts from './Parts.module.css';

/** Where it opens. `only`: with one part switched on. */
export interface CopyStart {
  readonly way: 'to' | 'from';
  readonly only: SetupPart | null;
}

interface Props {
  readonly classId: ClassId;
  readonly start: CopyStart;
  readonly say: (words: string) => void;
  readonly onClose: () => void;
}

const WAYS = [
  { id: 'to', name: LABELS.copyToOthers },
  { id: 'from', name: LABELS.importFrom },
] as const;

/** Every class is read before its changes are worked out. */
function useCopy(
  { classId, say, onClose }: Props,
  from: ClassId,
  to: readonly ClassId[],
  chosen: readonly SetupPart[],
) {
  const [plans, setPlans] = useState<readonly CopyPlan[] | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const review = async () => {
    setIsBusy(true);
    const all = await Promise.all([from, ...to].filter(id => id !== classId).map(readForCopy));
    setIsBusy(false);
    if (all.includes(false)) return say(LABELS.notReadToCopy);
    const planned = to.map(id => planCopy(from, id, chosen));
    if (planned.some(({ changes }) => changes.length)) return setPlans(planned);
    onClose();
    return say(planned[0]?.note || alreadySaid(planned));
  };
  const copy = async (checked: readonly CopyPlan[]) => {
    const changing = checked.filter(({ changes }) => changes.length);
    onClose();
    await Promise.all(changing.map(plan => copySetup(copyOf(plan))));
    say(copiedSaid(changing));
  };
  return {
    plans,
    setPlans,
    isBusy,
    review: () => void review().catch(reportError),
    copy: (checked: readonly CopyPlan[]) => void copy(checked).catch(reportError),
  };
}

/** Copy Grading Setup: which classes and what, then every change it would make, before any is made. */
export function CopySetup(props: Props) {
  const { classId, start, onClose } = props;
  const [classes] = useState(() => readClassesToCopy(classId));
  const [way, setWay] = useState(start.way);
  const [into, setInto] = useState<readonly ClassId[]>([]);
  const [source, setSource] = useState(classes[0]?.id ?? classId);
  const [chosen, setChosen] = useState<readonly SetupPart[]>(start.only ? [start.only] : PARTS_AT_FIRST);
  const [from, to] = way === 'to' ? [classId, into] : [source, [classId]];
  const { plans, setPlans, isBusy, review, copy } = useCopy(props, from, to, chosen);
  useEffect(() => {
    Promise.all(classes.map(({ id }) => readForCopy(id))).catch(reportError);
  }, [classes]);
  if (plans) return <CopyReview plans={plans} onChange={setPlans} onCopy={() => copy(plans)} onClose={onClose} />;
  return (
    <Box
      title={start.only === 'categories' ? LABELS.copyCategoriesTitle : LABELS.copySetupTitle}
      wide={720}
      onClose={onClose}
    >
      <div className={parts['stack']}>
        <Segments label={LABELS.direction} kind="toggles" segments={WAYS} chosen={way} onChoose={setWay} />
        <CopyChoices
          {...{ classId, classes, way, into, source, from, chosen }}
          onInto={setInto}
          onSource={setSource}
          onParts={setChosen}
        />
      </div>
      <Foot>
        <button type="button" className={parts['outline']} onClick={onClose}>
          {LABELS.cancel}
        </button>
        <button
          type="button"
          className={parts['main']}
          disabled={isBusy || !to.length || !chosen.length}
          onClick={() => review()}
        >
          {LABELS.reviewChanges}
        </button>
      </Foot>
    </Box>
  );
}
