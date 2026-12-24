import type { KeyboardEvent } from 'react';
import { useEffect, useRef, useState } from 'react';
import type { ClassId, RubricId } from '../../../data-api/ids.ts';
import { readOtherClasses } from '../../../data-api/otherClasses.ts';
import { lookInClass } from '../../../data-api/rubricElsewhere.ts';
import { readGuides, sixPointRubric } from '../../../data-api/rubricStarts.ts';
import { keepLastRubric, readLastRubric } from '../../../data-api/rubricStats.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import type { WholeRubric } from '../../../data-api/wholeRubric.ts';
import { ActionMenu } from '../../../ui/ActionMenu.tsx';
import { Box } from '../../../ui/Box.tsx';
import { CloseButton } from '../../../ui/CloseButton.tsx';
import { SearchBox } from '../../../ui/SearchBox.tsx';
import { Segments } from '../../../ui/Segments.tsx';
import type { BankAsked, BankRow } from '../model/bank.ts';
import { readBank } from '../model/bank.ts';
import { LABELS } from '../model/labels.ts';
import { starts } from '../model/starts.ts';
import { List } from './List.tsx';
import { Pane } from './Pane.tsx';
import css from './RubricBank.module.css';
import type { BankProps } from './RubricBank.tsx';
import type { Saving } from './useSaving.tsx';

export interface BankPage extends BankProps {
  readonly saving: Saving;
  readonly onEdit: (id: RubricId) => void;
  readonly onNew: (rubric: WholeRubric) => void;
}

interface Chosen {
  readonly from: ClassId;
  readonly id: RubricId;
}

/** What is listed, and the one chosen: the last looked at in this class, or the first. */
function useBank(classId: ClassId) {
  const [asked, setAsked] = useState<BankAsked>({ isAll: false, search: '', open: [classId] });
  const [hasOthers, setHasOthers] = useState(false);
  const [picked, setPicked] = useState<Chosen | null>(null);
  const bank = useDoor(() => readBank(classId, asked, hasOthers));
  const own = useDoor(() => readBank(classId, HERE, false)).rows;
  const last = own.find(({ id }) => id === (picked?.from === classId ? picked.id : readLastRubric(classId))) ?? own[0];
  const chosen = picked && picked.from !== classId ? picked : last && { from: classId, id: last.id };
  const choose = ({ classId: from, id }: Pick<BankRow, 'classId' | 'id'>) => {
    setPicked({ from, id });
    if (from === classId) keepLastRubric(classId, id);
  };
  const setAll = (isAll: boolean) => {
    setAsked({ ...asked, isAll, open: [classId] });
    if (!isAll) setPicked(null);
  };
  const { isAll } = asked;
  useEffect(() => {
    if (!isAll) return;
    const all = readOtherClasses(classId).map(({ id }) => lookInClass(id));
    Promise.all(all).then(() => setHasOthers(true), reportError);
  }, [isAll, classId]);
  return { asked, setAsked, setAll, bank, chosen: chosen ?? null, choose };
}
const HERE: BankAsked = { isAll: false, search: '', open: [] };

/** The arrows move through the list, and Return opens the editor. */
function useKeys(
  props: Pick<ReturnType<typeof useBank>, 'bank' | 'chosen' | 'choose'> & Pick<BankPage, 'classId' | 'onEdit'>,
) {
  const { classId, bank, chosen, choose } = props;
  const list = useRef<HTMLDivElement>(null);
  const keys = (event: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (event.key === 'Enter' && chosen?.from === classId) {
      event.preventDefault();
      props.onEdit(chosen.id);
    }
    if (!step) return;
    event.preventDefault();
    const at = bank.rows.findIndex(row => row.id === chosen?.id && row.classId === chosen.from);
    const next = bank.rows[at < 0 ? 0 : at + step];
    if (!next) return;
    choose(next);
    list.current?.querySelector(`[data-rubric="${CSS.escape(next.id)}"]`)?.scrollIntoView({ block: 'nearest' });
  };
  return { list, keys };
}

/** The rubrics on the left, and the one chosen on the right, to read. */
export function Bank(props: BankPage) {
  const { classId, onClose } = props;
  const { asked, setAsked, setAll, bank, chosen, choose } = useBank(classId);
  const others = useDoor(() => readOtherClasses(classId)).length;
  const { list, keys } = useKeys({ classId, bank, chosen, choose, onEdit: props.onEdit });
  return (
    <Box
      wide={1160}
      title={LABELS.bank}
      head={<Head {...props} isAll={asked.isAll} hasOthers={others > 0} onAll={setAll} />}
      onClose={onClose}
    >
      <div className={css['body']}>
        {/* oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- the arrows and Return, from the search and the list */}
        <div className={css['side']} onKeyDown={keys}>
          <SearchBox
            label={LABELS.searchLabel}
            placeholder={LABELS.search}
            clearLabel={LABELS.clearSearch}
            text={asked.search}
            onType={search => setAsked({ ...asked, search })}
            isFirst
          />
          <div ref={list} className={css['list']}>
            <List bank={bank} chosen={chosen} asked={asked} onAsk={setAsked} onChoose={choose} />
          </div>
          <p className={css['keys']}>{LABELS.keys}</p>
        </div>
        <Pane
          {...props}
          chosen={chosen}
          hasOthers={others > 0}
          onAll={() => setAll(true)}
          onHere={id => {
            setAll(false);
            choose({ classId, id });
          }}
        />
      </div>
    </Box>
  );
}

const SCOPES = [
  { id: 'class', name: LABELS.thisClass },
  { id: 'all', name: LABELS.allClasses },
] as const;

function Head(
  props: BankPage & {
    readonly isAll: boolean;
    readonly hasOthers: boolean;
    readonly onAll: (isAll: boolean) => void;
  },
) {
  const { classId, leads, onNew } = props;
  const guides = useDoor(() => readGuides(classId));
  const actions = starts(guides).map(({ style, guide, name, about }) => ({
    name,
    note: about,
    onChoose: () => onNew(guide === null ? leads.blank(style) : sixPointRubric(guide)),
  }));
  return (
    <>
      {props.hasOthers && (
        <Segments
          label={LABELS.whichRubrics}
          kind="toggles"
          segments={SCOPES}
          chosen={props.isAll ? 'all' : 'class'}
          onChoose={id => props.onAll(id === 'all')}
        />
      )}
      <span className={css['ends']}>
        <ActionMenu label={LABELS.newRubric} actions={actions}>
          {LABELS.newRubric} ▾
        </ActionMenu>
        <CloseButton label={LABELS.close} onClose={props.onClose} />
      </span>
    </>
  );
}
