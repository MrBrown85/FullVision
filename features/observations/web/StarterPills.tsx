import type { Starter } from '../../../data-api/observations.ts';
import { contextName, typeName } from '../model/kinds.ts';
import { Dot } from '../../../ui/Options.tsx';
import css from './StarterPills.module.css';

/** What a starter sets besides its words: its type, its context and its tags. */
export function StarterPills({ type, context, tags }: Pick<Starter, 'type' | 'context' | 'tags'>) {
  return (
    <>
      {type && (
        <span className={css['pill']} data-type={type}>
          {typeName(type)}
        </span>
      )}
      {context && <span className={css['pill']}>{contextName(context)}</span>}
      {tags.map(({ id, name, colour }) => (
        <span key={id} className={css['tag']}>
          <Dot colour={colour} />
          {name}
        </span>
      ))}
    </>
  );
}
