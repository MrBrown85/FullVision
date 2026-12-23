import type { Starter } from '../../../data-api/observations.ts';
import { typeName } from '../model/kinds.ts';
import { setsWords } from '../model/starters.ts';
import css from './StarterLook.module.css';

/** A starter in a list: its type, its sentence, and what else it sets. */
export function StarterLook({ starter }: { readonly starter: Starter }) {
  const sets = setsWords(starter);
  return (
    <>
      <span className={css['type']} data-type={starter.type}>
        {starter.type && typeName(starter.type)}
      </span>
      <span className={css['words']}>
        <span>{starter.text}</span>
        {sets && <small className={css['sets']}>{sets}</small>}
      </span>
    </>
  );
}
