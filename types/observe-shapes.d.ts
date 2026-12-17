// Shapes for teacher-mobile/tab-observe.ts, written so that file passes `tsc --strict`. Types only; no running code reads this.

/** What ObsCard.context builds for a class (shared/obs-card.ts): the fields the phone's observation cards read. */
interface ObserveCardContext {
  studentsById: Record<string, FvStudent>;
}
