import type { KeyboardEvent } from 'react';
import { useEffect, useId, useRef, useState } from 'react';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import { readOtherClasses } from '../../../data-api/otherClasses.ts';
import { lookInClass } from '../../../data-api/rubricElsewhere.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { readPastWork } from '../../../data-api/pastWork.ts';
import { Box, Foot } from '../../../ui/Box.tsx';
import button from '../../../ui/Button.module.css';
import { LABELS as SHARED } from '../../../ui/labels.ts';
import { optionId, Options } from '../../../ui/Options.tsx';
import { LABELS } from '../model/labels.ts';
import { pastGroups } from '../model/past.ts';
import css from './Past.module.css';

/** Each class's work shows as it loads, one class after another. */
function useEveryClass(classId: ClassId): void {
  const others = useDoor(() => readOtherClasses(classId));
  const [, setTimesLoaded] = useState(0);
  useEffect(() => {
    let isGone = false;
    const load = async () => {
      for (const { id } of others) {
        if (isGone) return;
        await lookInClass(id);
        setTimesLoaded(times => times + 1);
      }
    };
    load().catch(reportError);
    return () => {
      isGone = true;
    };
  }, [others]);
}

function usePast(classId: ClassId, onPick: (from: ClassId, id: AssessmentId) => void) {
  const [search, setSearch] = useState('');
  const [lit, setLit] = useState<number | null>(null);
  useEveryClass(classId);
  const hasAny = useDoor(() => readPastWork(classId)).length > 0;
  const groups = pastGroups(classId, search).map(({ name, rows }) => ({
    name,
    lines: rows.map(({ classId: from, id, title, about }) => ({
      id: `${from}|${id}`,
      seek: title,
      look: (
        <span className={css['row']}>
          {title} <small>{about}</small>
        </span>
      ),
      pick: () => onPick(from, id),
    })),
  }));
  const find = (typed: string) => {
    setSearch(typed);
    setLit(null);
  };
  const none = search || hasAny ? LABELS.noPastMatch : LABELS.noPast;
  return { search, find, groups, lines: groups.flatMap(group => group.lines), lit, setLit, none };
}

/** Start From a Past Assessment: a search over the teacher's work in every class. */
export function Past(props: {
  readonly classId: ClassId;
  readonly onPick: (from: ClassId, id: AssessmentId) => void;
  readonly onClose: () => void;
}) {
  const { classId, onPick, onClose } = props;
  const list = useId();
  const box = useRef<HTMLInputElement>(null);
  const { search, find, groups, lines, lit, setLit, none } = usePast(classId, onPick);
  useEffect(() => box.current?.focus(), []);
  const press = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    const by = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (by) setLit(Math.max(0, Math.min(lines.length - 1, (lit ?? (by > 0 ? -1 : lines.length)) + by)));
    else if (event.key === 'Enter') lines[lit ?? 0]?.pick();
    else return;
    event.preventDefault();
  };
  return (
    <Box wide={520} title={LABELS.startPast} onClose={onClose}>
      <input
        ref={box}
        type="text"
        role="combobox"
        autoComplete="off"
        className={css['find']}
        aria-label={LABELS.findPast}
        aria-expanded="true"
        aria-controls={list}
        aria-activedescendant={optionId(list, lines.length ? lit : null)}
        placeholder={LABELS.findPast}
        value={search}
        onKeyDown={press}
        onChange={event => find(event.target.value)}
      />
      <div className={css['list']}>
        {lines.length ? (
          <Options id={list} label={LABELS.pastWork} groups={groups} lit={lit} onPick={line => line.pick()} />
        ) : (
          <p className={css['none']}>{none}</p>
        )}
      </div>
      <Foot>
        <button type="button" className={button['outline']} onClick={onClose}>
          {SHARED.cancel}
        </button>
      </Foot>
    </Box>
  );
}
