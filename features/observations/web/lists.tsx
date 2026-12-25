import { useState } from 'react';
import { readAssessments } from '../../../data-api/assessments.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { readMap } from '../../../data-api/observations.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Dot } from '../../../ui/Options.tsx';
import type { Spot } from '../../../ui/PickList.tsx';
import { PickList } from '../../../ui/PickList.tsx';
import { CONTEXTS } from '../model/kinds.ts';
import { LABELS } from '../model/labels.ts';
import { newestWork } from '../model/note.ts';
import { folded } from '../model/search.ts';
import css from './lists.module.css';
import { StarterLook } from './StarterLook.tsx';
import type { Writing } from './useNote.ts';

export type ListName = 'starters' | 'tags' | 'context' | 'link' | 'work' | 'map';

interface Place {
  readonly at: Spot;
  /** Where the keyboard goes: the note, the list's button, or where the teacher pressed. */
  readonly onClose: (to: 'note' | 'button' | null) => void;
}

interface Props extends Place {
  readonly writing: Writing;
}

/** A note whose tags or context a list changes: one being written, or one open to edit. */
export interface Noted {
  readonly groups: Writing['groups'];
  readonly note: Pick<Writing['note'], 'tagIds' | 'context'>;
  readonly toggleTag: Writing['toggleTag'];
  readonly makeTag: Writing['makeTag'];
  readonly set: (more: Pick<Writing['note'], 'context'>) => void;
}

const closing = (onClose: Props['onClose']) => (isByKey: boolean) => onClose(isByKey ? 'button' : null);
const EDIT = { id: 'edit', seek: LABELS.editStarters, look: LABELS.editStarters, isAside: true, starter: null };

export function StarterList(props: Props & { readonly onEditStarters: () => void }) {
  const { starters, putStarter } = props.writing;
  const lines = starters.map(starter => ({
    id: starter.id,
    seek: starter.text,
    look: <StarterLook starter={starter} />,
    starter,
  }));
  const has = lines.length > 0;
  return (
    <PickList
      label="Sentence starters"
      at={props.at}
      width={420}
      search={has ? 'Search starters…' : undefined}
      fold={folded}
      note={has ? undefined : 'You have no sentence starters yet.'}
      groups={[{ name: null, lines: [...lines, EDIT] }]}
      foot={has && <p className={css['foot']}>A starter fills the type, context and tags you haven’t set.</p>}
      onPick={({ starter }) => {
        props.onClose(starter ? 'note' : null);
        if (starter) putStarter(starter);
        else props.onEditStarters();
      }}
      onClose={closing(props.onClose)}
    />
  );
}

/** The class, with the ones it is about ticked. */
export function StudentList({ writing, at, onClose }: Props) {
  const { students, everyone, toggle } = writing.who;
  const lines = everyone.map(student => ({
    id: student.id,
    seek: student.name,
    isChosen: students.some(({ id }) => id === student.id),
    look: student.name,
    student,
  }));
  return (
    <PickList
      label="Students"
      at={at}
      width={280}
      search="Search students…"
      fold={folded}
      groups={[{ name: null, lines }]}
      hasTicks
      isMany
      foot={<p className={css['foot']}>Shift-click to pick more than one.</p>}
      onPick={({ student, isChosen }, keepsOpen) => {
        toggle(student);
        if (!isChosen && !keepsOpen) onClose('note');
      }}
      onClose={closing(onClose)}
    />
  );
}

const tagLines = (groups: Noted['groups'], chosen: Noted['note']['tagIds']) =>
  groups.map(({ name, tags }) => ({
    name,
    lines: tags.map(({ id, name: seek, colour }) => ({
      id,
      seek,
      isChosen: chosen.includes(id),
      look: (
        <>
          <Dot colour={colour} />
          {seek}
        </>
      ),
    })),
  }));

export function TagList({
  writing,
  at,
  onClose,
  staysOpen = false,
}: Place & {
  readonly writing: Omit<Noted, 'set'>;
  /** For several, one press each. Without it, only Shift or Space keeps the list open. */
  readonly staysOpen?: boolean;
}) {
  const { groups, note, toggleTag, makeTag } = writing;
  return (
    <PickList
      label={LABELS.tags}
      at={at}
      width={280}
      search="Search tags…"
      fold={folded}
      groups={tagLines(groups, note.tagIds)}
      hasTicks
      isMany
      foot={
        <NewTag
          onClose={() => onClose('button')}
          onMake={name => {
            onClose('note');
            makeTag(name);
          }}
        />
      }
      onPick={({ id, isChosen }, keepsOpen) => {
        toggleTag(id);
        if (!isChosen && !keepsOpen && !staysOpen) onClose('note');
      }}
      onClose={closing(onClose)}
    />
  );
}

function NewTag({ onMake, onClose }: { readonly onMake: (name: string) => void; readonly onClose: () => void }) {
  const [name, setName] = useState('');
  return (
    <form
      className={css['newTag']}
      onSubmit={event => {
        event.preventDefault();
        if (name.trim()) onMake(name);
      }}
    >
      <input
        type="text"
        className={css['newName']}
        placeholder={`${LABELS.newTag}…`}
        aria-label={LABELS.newTag}
        value={name}
        onChange={event => setName(event.target.value)}
        onKeyDown={event => {
          if (event.key !== 'Escape') return;
          event.stopPropagation();
          onClose();
        }}
      />
      <button type="submit" className={css['make']}>
        Add tag
      </button>
    </form>
  );
}

/** The class's work, to link the observation to one piece. */
export function WorkList({ classId, writing, at, onClose }: Props & { readonly classId: ClassId }) {
  const work = newestWork(useDoor(() => readAssessments(classId)));
  const lines = work.map(({ id, title }) => {
    const name = title || 'Untitled';
    return { id, seek: name, look: name, isChosen: id === writing.note.assessmentId };
  });
  return (
    <PickList
      label="Assessments"
      at={at}
      width={280}
      search="Search assessments…"
      fold={folded}
      note={lines.length ? undefined : 'This class has no assessments yet.'}
      groups={[{ name: null, lines }]}
      hasTicks
      onPick={({ id }) => {
        writing.set({ assessmentId: id });
        onClose('note');
      }}
      onClose={closing(onClose)}
    />
  );
}

/** The class's learning map, to link the observation to one competency. */
export function MapList({ classId, writing, at, onClose }: Props & { readonly classId: ClassId }) {
  const groups = useDoor(() => readMap(classId)).map(section => ({
    name: section.name,
    lines: section.lines.map(({ id, name }) => ({
      id,
      seek: `${name} ${section.name}`,
      look: name,
      isChosen: id === writing.note.mapLineId,
    })),
  }));
  return (
    <PickList
      label="Competencies"
      at={at}
      width={280}
      search="Search competencies…"
      fold={folded}
      note={groups.length ? undefined : 'This class has no learning map yet.'}
      groups={groups}
      hasTicks
      onPick={({ id }) => {
        writing.set({ mapLineId: id });
        onClose('note');
      }}
      onClose={closing(onClose)}
    />
  );
}

/** What the observation can still be linked to. */
export function LinkList(
  props: Place & {
    readonly names: readonly ('work' | 'map')[];
    readonly onOpen: (name: 'work' | 'map') => void;
  },
) {
  const lines = props.names.map(id => ({ id, seek: '', look: id === 'work' ? '+ Assessment' : '+ Competency' }));
  return (
    <PickList
      label="Link"
      at={props.at}
      width={280}
      groups={[{ name: null, lines }]}
      hasTicks
      onPick={({ id }) => props.onOpen(id)}
      onClose={closing(props.onClose)}
    />
  );
}

export function ContextList({ writing, at, onClose }: Place & { readonly writing: Pick<Noted, 'note' | 'set'> }) {
  const { note, set } = writing;
  const choices = CONTEXTS.map(({ id, name }) => ({
    id,
    seek: name,
    look: name,
    isChosen: id === note.context,
    isAside: false,
  }));
  const none = { id: null, seek: LABELS.none, look: LABELS.none, isChosen: note.context === null, isAside: true };
  return (
    <PickList
      label={LABELS.context}
      at={at}
      width={160}
      isMenu
      groups={[
        { name: null, lines: [...choices, none].map(line => ({ ...line, id: line.id ?? 'none', context: line.id })) },
      ]}
      onPick={({ context }) => {
        set({ context });
        onClose('button');
      }}
      onClose={closing(onClose)}
    />
  );
}
