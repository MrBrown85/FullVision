// @ts-check
/* page-reflections.js — Reflections: the questionnaires on the student page. Moved from s/page-view.js
   on 2026-12-04 with scripts/split/cut.mjs, as text, unchanged. StudentPageView hands
   over what this file uses through configure(). It loads before page-view.js. */
import { esc } from '../shared/html.ts';

/** What StudentPageView hands over, in two calls (configure). */
interface ReflectionsDeps {
  DAY: Intl.DateTimeFormatOptions;
  NEXT_ARROW: string;
  SEP: string;
  fmtDate: (iso: string | null | undefined, opts: Intl.DateTimeFormatOptions) => string;
  pieceIn: <T extends { id?: unknown }>(pieces: T[], id: unknown) => T | null;
}

export const StudentPageReflections = (function () {
  'use strict';

  /* Handed over by StudentPageView (configure). */
  let DAY: Intl.DateTimeFormatOptions,
    NEXT_ARROW: string,
    SEP: string,
    fmtDate: (iso: string | null | undefined, opts: Intl.DateTimeFormatOptions) => string,
    pieceIn: <T extends { id?: unknown }>(pieces: T[], id: unknown) => T | null;
  function configure(h: Partial<ReflectionsDeps>) {
    if ('DAY' in h) DAY = h.DAY!;
    if ('NEXT_ARROW' in h) NEXT_ARROW = h.NEXT_ARROW!;
    if ('SEP' in h) SEP = h.SEP!;
    if ('fmtDate' in h) fmtDate = h.fmtDate!;
    if ('pieceIn' in h) pieceIn = h.pieceIn!;
  }

  /* ── Reflections (the artboard's "Questionnaires Tab" and "Questions on
     a Chromebook"). On a phone: Open Now as cards with Start, then Done
     and Coming Up as lists. On a Chromebook: the list on the left, the one
     picked on the right. Start is the student page's own press
     (s/app.js); in the preview nothing answers it. ───────── */

  const DONE_MARK =
    '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  const SOON_MARK =
    '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/></svg>';

  // When a questionnaire is open, was sent, or opens.
  function formWhen(q: SvForm) {
    if (q.state === 'sent') return q.sentOn ? 'Submitted ' + fmtDate(q.sentOn, DAY) : 'Submitted';
    if (q.state === 'soon') return q.opensOn ? 'Opens ' + fmtDate(q.opensOn, DAY) : '';
    return q.until ? 'Open until ' + fmtDate(q.until, DAY) : '';
  }
  function aboutMinutes(q: SvForm) {
    return q.minutes! > 0 ? 'about ' + q.minutes + ' minutes' : '';
  }

  // The Chromebook's list for either tab: a dot, the title and its line; the one picked marked.
  function formSide(items: SvForm[], picked: SvForm | null, line: (q: SvForm) => string, dot: (q: SvForm) => string) {
    return (
      '<ul class="sp-side">' +
      items
        .map(function (x) {
          const on = x === picked;
          return (
            '<li><button type="button" class="sp-side-row' +
            (on ? ' sp-side-on' : '') +
            '" data-act="form-pick" data-form-id="' +
            esc(x.id) +
            '" aria-pressed="' +
            (on ? 'true' : 'false') +
            '"><span class="sp-dot sp-dot-' +
            dot(x) +
            '" aria-hidden="true"></span><span class="sp-row-text"><span class="sp-side-title">' +
            esc(x.title) +
            '</span><span class="sp-row-sub">' +
            esc(line(x)) +
            '</span></span></button></li>'
          );
        })
        .join('') +
      '</ul>'
    );
  }

  function startButton(q: SvForm) {
    return q.state === 'open'
      ? '<button type="button" class="sp-btn sp-btn-primary sp-btn-big" data-act="q-start" data-form-id="' +
          esc(q.id) +
          '">Start</button>'
      : '';
  }

  // One questionnaire as a card: when, its title, what it asks and how long, Start.
  function formCard(view: SvView, q: SvForm, desk: boolean) {
    const sub = desk
      ? [view.course && view.course.name, aboutMinutes(q)].filter(Boolean).join(SEP)
      : [q.line, aboutMinutes(q)].filter(Boolean).join(SEP);
    const when = formWhen(q);
    return (
      '<section class="sp-form-card">' +
      (when
        ? '<span class="sp-flag sp-flag-' + (q.state === 'sent' ? 'back' : 'due') + '">' + esc(when) + '</span>'
        : '') +
      '<h2 class="sp-form-title" tabindex="-1">' +
      esc(q.title) +
      '</h2>' +
      (sub ? '<p class="sp-form-sub">' + esc(sub) + '</p>' : '') +
      (desk && q.line ? '<p class="sp-form-line">' + esc(q.line) + '</p>' : '') +
      startButton(q) +
      '</section>'
    );
  }

  // A row of the phone's list: a mark, the title and its line; a button when it opens something.
  function formRow(x: SvForm, line: string, mark: string[], act: string) {
    const inner =
      (mark ? '<span class="sp-form-mark sp-form-mark-' + mark[0] + '">' + mark[1] + '</span>' : '') +
      '<span class="sp-row-text"><span class="sp-row-title">' +
      esc(x.title) +
      '</span><span class="sp-row-sub">' +
      esc(line) +
      '</span></span>';
    return (
      '<li class="sp-row">' +
      (act
        ? '<button type="button" class="sp-row-open" data-act="' +
          act +
          '" data-form-id="' +
          esc(x.id) +
          '">' +
          inner +
          NEXT_ARROW +
          '</button>'
        : '<span class="sp-row-open">' + inner + '</span>') +
      '</li>'
    );
  }

  // A heading over one part of the phone's list: Open Now, Done, Coming Up.
  function formsPartHtml(title: string, html: string) {
    return html ? '<h2 class="sp-list-head">' + esc(title) + '</h2>' + html : '';
  }

  function questionnairesBody(view: SvView, ui: SvUi) {
    const items = view.questionnaires;
    const of = function (state: string) {
      return items.filter(function (q) {
        return q.state === state;
      });
    };
    const open = of('open');
    const done = of('sent');
    const soon = of('soon');
    const rows = function (list: SvForm[], mark: string[]) {
      return list.length
        ? '<ul class="sp-list">' +
            list
              .map(function (q) {
                return formRow(q, formWhen(q), mark, '');
              })
              .join('') +
            '</ul>'
        : '';
    };
    const picked = pieceIn(items, ui.form);
    return (
      '<h1 class="sp-page-title" tabindex="-1">Reflect</h1>' +
      '<div class="sp-split sp-forms">' +
      formSide(items, picked, formWhen, function (q) {
        return q.state === 'open' ? 'missing' : q.state === 'sent' ? 'back' : 'due';
      }) +
      '<div class="sp-forms-main"><div class="sp-forms-desk">' +
      formCard(view, picked!, true) +
      '</div><div class="sp-forms-phone">' +
      formsPartHtml(
        'Open Now',
        open
          .map(function (q) {
            return formCard(view, q, false);
          })
          .join(''),
      ) +
      formsPartHtml('Done', rows(done, ['done', DONE_MARK])) +
      formsPartHtml('Coming Up', rows(soon, ['soon', SOON_MARK])) +
      '</div></div></div>'
    );
  }

  return {
    configure: configure,
    questionnairesBody: questionnairesBody,
  };
})();

window.StudentPageReflections = StudentPageReflections; // bridge until the classic files that read it import it
