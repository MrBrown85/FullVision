import type { ReactNode } from 'react';
import type { Standing } from '../../../data-api/results.ts';
import { StatusCounts } from '../../../ui/StatusCounts.tsx';
import css from './Band.module.css';

/** The grey block at the top: how the class did, in figures. */
export const Band = ({ children }: { readonly children: ReactNode }) => <div className={css['band']}>{children}</div>;

/** `isPoints`: the first is longer, "7.3/10 · 73%", and has more of the room. */
export const Stats = (props: { readonly count: number; readonly isPoints?: boolean; readonly children: ReactNode }) => (
  <div className={css['stats']} data-count={props.count} data-points={props.isPoints}>
    {props.children}
  </div>
);

export const Stat = (props: { readonly name: string; readonly level?: number; readonly children: ReactNode }) => (
  <div className={css['stat']} data-level={props.level || undefined}>
    <span>{props.name}</span>
    <b>{props.children}</b>
  </div>
);

/** How many are Missing, Excused and Late, each only if there are any. */
export function Chips({ standing, lead }: { readonly standing: Standing; readonly lead?: string }) {
  const { missing, excused, late } = standing;
  if (!lead && !missing.length && !excused.length && !late.length) return null;
  return (
    <div className={css['chips']}>
      {lead && <b>{lead}</b>}
      <StatusCounts missing={missing} excused={excused} late={late} />
    </div>
  );
}
