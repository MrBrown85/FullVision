/* Assignments' two lists, To Do and Coming Up: which pieces are in each, their order, their counts, and what an empty
   one says. */
import { esc } from '../shared/html.ts';

const NO_RESULTS = 'The results did not load. Check the internet connection and try again.';

/* ── To Do and Coming Up (Colin, 2026-11-14; named 2026-12-04) ─────

   Assignments holds what the student still has to hand in. To Do (the id
   'outstanding'): work due today or earlier (or with no due date), work
   marked Missing, and work returned for revision (S11-F2), a revision
   first and then the oldest due date first. Coming Up ('upcoming'): work
   due after today, soonest first. Work handed in stays in its place as a
   Handed In card until it comes back, and is not counted on the segment
   (docs/decisions/2026-12-04-handed-in-stays.md); work that came back is
   on My Learning. */
const SEGMENTS = [
  { id: 'outstanding', label: 'To Do' },
  { id: 'upcoming', label: 'Coming Up' },
];

// The class's today (the view's), or this device's, as YYYY-MM-DD.
export function todayOf(view: SvView) {
  if (view && /^\d{4}-\d{2}-\d{2}$/.test(String(view.today || ''))) return view.today;
  const d = new Date();
  const pad = function (n: number) {
    return (n < 10 ? '0' : '') + n;
  };
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

// Which of To Do and Coming Up a piece is in, or '' (back on My Learning, or Excused). A revision handed in stays in To Do.
export function segmentOf(p: SvPiece, view: SvView) {
  if (!p) return '';
  if (p.kind === 'revise' || p.kind === 'missing') return 'outstanding';
  if (p.kind === 'sent' && p.revision) return 'outstanding';
  if (p.kind !== 'due' && p.kind !== 'sent') return '';
  return p.dueDate && p.dueDate > todayOf(view) ? 'upcoming' : 'outstanding';
}

export function inSegment(view: SvView, id: string) {
  const list = view.work.filter(function (p: SvPiece) {
    return segmentOf(p, view) === id;
  });
  // Soonest first, by due date (its date when it has none); undated work last.
  const day = function (p: SvPiece) {
    return p.dueDate || p.date || '9999-12-31';
  };
  return list
    .map(function (p: SvPiece, i) {
      return { p: p, i: i };
    })
    .sort(function (x, y) {
      const r = (x.p.kind === 'revise' ? 0 : 1) - (y.p.kind === 'revise' ? 0 : 1);
      if (r) return r;
      const a = day(x.p);
      const b = day(y.p);
      if (a !== b) return a < b ? -1 : 1;
      return x.i - y.i;
    })
    .map(function (x) {
      return x.p;
    });
}
// A segment's count: only the work still to hand in, not the Handed In cards.
export function counts(view: SvView): Record<string, number> {
  const toDo = function (id: string) {
    return inSegment(view, id).filter(function (p: SvPiece) {
      return p.kind !== 'sent';
    }).length;
  };
  return { outstanding: toDo('outstanding'), upcoming: toDo('upcoming') };
}

export function segmentsHtml(ui: SvUi, view: SvView) {
  const n = counts(view);
  const at = segmentIn(ui);
  return (
    '<div class="sp-segments" role="group" aria-label="Assignments">' +
    SEGMENTS.map(function (s) {
      const on = at === s.id;
      return (
        '<button type="button" class="sp-segment' +
        (on ? ' sp-segment-on' : '') +
        '" data-act="segment" data-segment="' +
        s.id +
        '" aria-pressed="' +
        (on ? 'true' : 'false') +
        '">' +
        esc(s.label + ' ' + n[s.id]) +
        '</button>'
      );
    }).join('') +
    '</div>'
  );
}

// The segment showing: To Do unless Coming Up was picked.
export function segmentIn(ui: SvUi) {
  return ui && ui.segment === 'upcoming' ? 'upcoming' : 'outstanding';
}

export const TICK =
  '<svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

// Nothing outstanding: All Caught Up, and the way to what is coming when something is.
export function caughtUpHtml(view: SvView) {
  const next = counts(view).upcoming;
  return (
    '<div class="sp-caught-up"><span class="sp-out-mark">' +
    TICK +
    '</span><p class="sp-caught-up-words">Nothing Due</p>' +
    (next
      ? '<button type="button" class="sp-btn sp-btn-tint sp-btn-pill" data-act="segment" data-segment="upcoming">View Coming Up</button>'
      : '') +
    '</div>'
  );
}

/* The line over the list when the results didn't load and a piece has
   come back: the results are missing, not empty. */
export function noResultsHtml(ui: SvUi, view: SvView) {
  const any = view.work.some(function (p: SvPiece) {
    return p.kind === 'back';
  });
  if (!ui.noResults || !any) return '';
  return (
    '<div class="sp-no-results"><p class="sp-msg" role="status">' +
    esc(NO_RESULTS) +
    '</p><button type="button" class="sp-btn sp-btn-quiet" data-act="grades-retry"' +
    (ui.sending ? ' disabled' : '') +
    '>' +
    (ui.sending ? 'Loading…' : 'Try Again') +
    '</button></div>'
  );
}

export const NOTHING_UPCOMING = '<p class="sp-lead sp-empty">Nothing Coming Up</p>';
