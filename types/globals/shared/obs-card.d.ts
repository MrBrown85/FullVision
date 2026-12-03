// What shared/obs-card.js sets for other files to use, as the type check sees it.
// The observation card (shared/obs-card.js, not checked yet). Only the
// members the Voice and Observations piece uses are typed.
declare var ObsCard: {
  obDay(ob: unknown): string;
  context(cid: string, opts?: unknown): unknown;
  html(ob: unknown, ctx: unknown, opts?: unknown): string;
  cardWhen(ob: unknown, dayOnly?: boolean): string;
  TRASH_SVG: string;
  typePillHtml(...args: any[]): any;
};
