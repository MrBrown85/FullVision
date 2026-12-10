// Shapes for teacher-mobile/tab-observe.js, written so that file passes `tsc --strict`. Types only; no running code reads this.

/** What ObsCard.context builds for a class (shared/obs-card.js): the fields the phone's observation cards read. */
interface ObserveCardContext {
  studentsById: Record<string, FvStudent>;
}
