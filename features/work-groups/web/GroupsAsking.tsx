import { useEffect, useEffectEvent, useState } from 'react';
import type { GroupAnswered, GroupAsking } from '../../../data-api/groupsAsking.ts';
import { answerGroup, findGroupsAsking, okEveryGroup } from '../../../data-api/groupsAsking.ts';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import { readStudents } from '../../../data-api/students.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Box, Foot } from '../../../ui/Box.tsx';
import button from '../../../ui/Button.module.css';
import { CloseButton } from '../../../ui/CloseButton.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import { StudentPicture } from '../../../ui/StudentPicture.tsx';
import { askingTitle, membersOf, noteOf, okAllName } from '../model/asking.ts';
import { LABELS } from '../model/labels.ts';
import css from './GroupsAsking.module.css';
import { WorkLine } from './WorkLine.tsx';

interface AskingProps {
  readonly classId: ClassId;
  readonly assessmentId: AssessmentId;
  /** Opens Change Groups on one of them. */
  readonly onChange: (team: string) => void;
  readonly onClose: () => void;
}

/** Those still asking, and the one that changed as it was answered. It closes with the last. */
function useAsking({ classId, assessmentId, onClose }: AskingProps) {
  const [asking, setAsking] = useState<readonly GroupAsking[] | null>(null);
  const [changed, setChanged] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const show = (found: readonly GroupAsking[], mark: string | null) => {
    setAsking(found);
    setChanged(mark);
    if (!found.length) onClose();
  };
  const first = useEffectEvent((found: readonly GroupAsking[]) => show(found, null));
  useEffect(() => {
    let isLeft = false;
    findGroupsAsking(classId, assessmentId).then(found => !isLeft && first(found), reportError);
    return () => {
      isLeft = true;
    };
  }, [classId, assessmentId]);
  const send = (answer: () => Promise<GroupAnswered>, team: string | null) => {
    if (isBusy) return;
    setIsBusy(true);
    answer()
      .then(async said => show(await findGroupsAsking(classId, assessmentId), said === 'changed' ? team : null))
      .catch(reportError)
      .finally(() => setIsBusy(false));
  };
  return { asking, changed, send };
}

/** The groups students made on a piece of work, to answer one by one or all at once. */
export function GroupsAsking(props: AskingProps) {
  const { classId, assessmentId, onClose } = props;
  const { asking, changed, send } = useAsking(props);
  if (!asking?.length) return null;
  return (
    <Box
      title={askingTitle(asking.length)}
      wide={860}
      head={<CloseButton label={LABELS.close} onClose={onClose} />}
      onClose={onClose}
    >
      <WorkLine classId={classId} assessmentId={assessmentId} />
      <ul className={css['groups']}>
        {asking.map(group => (
          <Asking
            key={group.team}
            classId={classId}
            group={group}
            isChanged={group.team === changed}
            onAnswer={answer => send(() => answerGroup(classId, assessmentId, group, answer), group.team)}
            onChange={() => props.onChange(group.team)}
          />
        ))}
      </ul>
      <Foot>
        <button type="button" className={button['outline']} onClick={onClose}>
          {LABELS.later}
        </button>
        <button
          type="button"
          className={css['all']}
          onClick={() => send(() => okEveryGroup(classId, assessmentId), null)}
        >
          <Icon name="check" />
          {okAllName(asking.length)}
        </button>
      </Foot>
    </Box>
  );
}

function Asking(props: {
  readonly classId: ClassId;
  readonly group: GroupAsking;
  readonly isChanged: boolean;
  readonly onAnswer: (answer: 'ok' | 'no') => void;
  readonly onChange: () => void;
}) {
  const { classId, group, onAnswer } = props;
  const members = membersOf(
    group,
    useDoor(() => readStudents(classId, 'lastName')),
  );
  return (
    <li className={css['group']} aria-label={members.map(({ name }) => name).join(', ')}>
      <div className={css['who']}>
        <div className={css['members']}>
          {members.map(({ id, name, initials, colour }) => (
            <span key={id} className={css['member']}>
              <StudentPicture initials={initials} colour={colour} isSmall />
              {name}
            </span>
          ))}
        </div>
        <span className={css['note']}>{noteOf(group)}</span>
        {props.isChanged && (
          <span className={css['changed']} role="status">
            {LABELS.changed}
          </span>
        )}
      </div>
      <button type="button" className={css['no']} onClick={() => onAnswer('no')}>
        <Icon name="close" />
        {LABELS.sayNo}
      </button>
      <button type="button" className={css['change']} onClick={props.onChange}>
        <Icon name="edit" />
        {LABELS.change}
      </button>
      <button type="button" className={css['ok']} onClick={() => onAnswer('ok')}>
        <Icon name="check" />
        {LABELS.ok}
      </button>
    </li>
  );
}
