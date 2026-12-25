import { useState } from 'react';
import type { TeamWork } from '../../../data-api/changeGroups.ts';
import { readTeamWork, saveTeams } from '../../../data-api/changeGroups.ts';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import type { Student } from '../../../data-api/students.ts';
import { readStudents } from '../../../data-api/students.ts';
import { Box, Foot } from '../../../ui/Box.tsx';
import button from '../../../ui/Button.module.css';
import { Icon } from '../../../ui/Icon.tsx';
import { Segments } from '../../../ui/Segments.tsx';
import type { Draft, TeamNote } from '../model/change.ts';
import { columnsOf, draftOf, inWay, movedTo, notesOf, WAYS, withNewGroup } from '../model/change.ts';
import { LABELS } from '../model/labels.ts';
import css from './ChangeGroups.module.css';
import { Columns } from './Columns.tsx';
import { WorkLine } from './WorkLine.tsx';

interface ChangeProps {
  readonly classId: ClassId;
  readonly assessmentId: AssessmentId;
  /** The group students made that the teacher came to change. */
  readonly asked: string | null;
  readonly onClose: () => void;
}

/** The pairs or groups on a piece of work, any time after it is made. Read as it opens. */
export function ChangeGroups(props: ChangeProps) {
  const { classId, assessmentId } = props;
  const [work] = useState(() => readTeamWork(classId, assessmentId));
  const [students] = useState(() => readStudents(classId, 'lastName'));
  return work && <Changing {...props} work={work} students={students} />;
}

/** Closes once it is saved. One that couldn't be stays open, as it was. */
function useSave({ classId, assessmentId, onClose }: ChangeProps, { teams }: Draft) {
  const [isSaving, setIsSaving] = useState(false);
  return async () => {
    if (isSaving) return;
    setIsSaving(true);
    if (await saveTeams(classId, assessmentId, teams)) onClose();
    else setIsSaving(false);
  };
}

function Changing(props: ChangeProps & { readonly work: TeamWork; readonly students: readonly Student[] }) {
  const { classId, assessmentId, work, students, onClose } = props;
  const [draft, setDraft] = useState(() => draftOf(work));
  const save = useSave(props, draft);
  return (
    <Box
      title={LABELS.changeGroups}
      wide={1160}
      keepsClicks
      head={
        <Segments
          label={LABELS.way}
          kind="toggles"
          segments={WAYS}
          chosen={draft.way}
          onChoose={way => setDraft(inWay(work, draft, way))}
        />
      }
      onClose={onClose}
    >
      <WorkLine classId={classId} assessmentId={assessmentId} />
      <div className={css['body']}>
        <Notes notes={notesOf(work, draft, students)} />
        <Columns
          columns={columnsOf(work, draft, students, props.asked)}
          onMove={(id, to) => setDraft(movedTo(draft, id, to))}
        />
      </div>
      <Foot>
        <button
          type="button"
          className={`${button['outline']} ${css['new']}`}
          onClick={() => setDraft(withNewGroup(draft))}
        >
          <Icon name="plus" />
          {LABELS.newGroup}
        </button>
        <button type="button" className={button['outline']} onClick={onClose}>
          {LABELS.cancel}
        </button>
        <button type="button" className={css['save']} onClick={() => void save().catch(reportError)}>
          <Icon name="check" />
          {LABELS.saveGroups}
        </button>
      </Foot>
    </Box>
  );
}

const Notes = ({ notes }: { readonly notes: readonly TeamNote[] }) =>
  notes.length > 0 && (
    <div className={css['notes']} role="status">
      {notes.map(({ who, words }) => (
        <p key={who + words}>
          {who && <b>{who}</b>} {words}
        </p>
      ))}
    </div>
  );
