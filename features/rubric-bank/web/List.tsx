import type { ClassId, RubricId } from '../../../data-api/ids.ts';
import { Icon } from '../../../ui/Icon.tsx';
import type { BankAsked, BankGroup, BankRow, Bank as Listed } from '../model/bank.ts';
import css from './RubricBank.module.css';

interface Props {
  readonly bank: Listed;
  readonly chosen: { readonly from: ClassId; readonly id: RubricId } | null;
  readonly asked: BankAsked;
  readonly onAsk: (asked: BankAsked) => void;
  readonly onChoose: (row: BankRow) => void;
}

export function List({ bank, chosen, asked, onAsk, onChoose }: Props) {
  if (bank.none) return <p className={css['none']}>{bank.none}</p>;
  const toggle = (id: ClassId, isOpen: boolean) =>
    onAsk({ ...asked, open: isOpen ? asked.open.filter(each => each !== id) : [...asked.open, id] });
  return bank.groups.map(group => (
    <section key={group.key} aria-label={group.name}>
      <GroupName group={group} onToggle={toggle} />
      {group.isOpen && !group.rows.length && group.none && <p className={css['none']}>{group.none}</p>}
      {group.isOpen &&
        group.rows.map(row => (
          <button
            key={row.id}
            type="button"
            className={css['row']}
            data-rubric={row.id}
            aria-current={row.id === chosen?.id && row.classId === chosen.from}
            onClick={() => onChoose(row)}
          >
            <span>
              <b>{row.name}</b>
              {row.style && <span className={css['style']}>{row.style}</span>}
            </span>
            <small>{row.about}</small>
          </button>
        ))}
    </section>
  ));
}

function GroupName(props: { readonly group: BankGroup; readonly onToggle: (id: ClassId, isOpen: boolean) => void }) {
  const { classId, name, isOpen } = props.group;
  if (!classId) return <h3 className={css['group']}>{name}</h3>;
  return (
    <button
      type="button"
      className={css['group']}
      aria-expanded={isOpen}
      onClick={() => props.onToggle(classId, isOpen)}
    >
      <Icon name="next" /> {name}
    </button>
  );
}
