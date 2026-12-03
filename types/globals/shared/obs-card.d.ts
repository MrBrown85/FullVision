// What shared/obs-card.js sets for other files to use, as the type check sees it.
// The observation card (shared/obs-card.js, not checked yet). Only the
// members the Voice and Observations piece uses are typed.
declare var ObsCard: {
  obDay(ob: unknown): string;
  context(cid: string, opts?: unknown): unknown;
  html(ob: unknown, ctx: unknown, opts?: unknown): string;
  cardWhen(ob: unknown, dayOnly?: boolean): string;
  parts(ob: unknown, ctx: unknown): any;
  typeBandHtml(opts: unknown): string;
  syncTypeBand(root: Element, value: unknown): void;
  TRASH_SVG: string;
  typePillHtml(...args: any[]): any;
  typeBlockHtml(sentiment: unknown, asFilter?: boolean): string;
  contextMenuHtml(opts: unknown): string;
  focusContextMenu(root: Element): void;
  contextMenuKey(e: KeyboardEvent, root: Element): boolean;
};
