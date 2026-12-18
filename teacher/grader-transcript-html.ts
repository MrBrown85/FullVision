// @ts-check
/* grader-transcript-html.js — the markup of the transcript panel in the grader (A10b; boards 38, 39, 40).
   Strings only. Every word that came from a person or a file goes through esc; icons and labels are fixed.
   teacher/grader-transcript.js draws it and moves what changes while the recording plays (the lit line)
   by class, so this markup stays put under a playing player. */
import { esc } from '../shared/html.ts';

/** One line of the transcript as the panel draws it. */
export interface TranscriptLineView {
  i: number;
  at: number;
  text: string;
  time: string;
  pins: { at: number; time: string; text: string }[];
}
export interface TranscriptSectionView {
  id: string;
  label: string;
  who: string;
  by: string;
  soft: string;
  text: string;
  lines: TranscriptLineView[];
}
/** What the transcript panel shows (made in teacher/grader-transcript.js viewOf). */
export interface TranscriptView {
  open: boolean;
  shows: string;
  both: boolean;
  lang: string;
  langs: typeof GraderTranscriptModel.LANGS;
  sections: TranscriptSectionView[];
  running: boolean;
  run: ReturnType<typeof GraderTranscriptModel.progressView> | null;
  error: string;
}
export const GraderTranscriptHtml = (function () {
  'use strict';
  var I = {
    doc: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/><path d="M8 13h8"/><path d="M8 17h5"/>',
    lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    check: '<path d="M5 12l5 5L20 7"/>',
    stop: '<path d="M18 6L6 18"/><path d="M6 6l12 12"/>',
    chev: '<path d="M6 9l6 6 6-6"/>',
    make: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    comment: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  };

  function ico(d: string, size?: number, w?: number) {
    var n = size || 14;
    return (
      '<svg width="' +
      n +
      '" height="' +
      n +
      '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' +
      (w || 2.2) +
      '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      d +
      '</svg>'
    );
  }

  function chip(kind: string, words: string, icon?: string) {
    return '<span class="gra-tr-chip is-' + kind + '">' + (icon ? ico(icon, 13) : '') + esc(words) + '</span>';
  }

  /** The head: the Transcript control, what kind it is, the lock.*/
  function head(v: TranscriptView) {
    var kind = v.running ? 'none' : v.shows === 'students' ? 'ok' : v.shows === 'mine' ? 'warn' : 'none';
    var words = v.running
      ? v.shows === 'none'
        ? 'None Sent'
        : v.shows === 'students'
          ? 'Sent by the Students'
          : 'Made on Your Computer'
      : v.shows === 'students'
        ? 'Sent by the Students'
        : v.shows === 'mine'
          ? 'Made on Your Computer · Not Checked by the Students'
          : 'None Sent';
    var lock = v.running
      ? chip('lock', 'Saved With This Submission · You Only', I.lock)
      : v.shows === 'mine'
        ? chip('lock', 'You Only', I.lock)
        : '';
    return (
      '<div class="gra-tr-head"><button type="button" class="gra-tr-toggle" data-tr="toggle" aria-expanded="' +
      !!v.open +
      '" aria-controls="gra-tr-body">' +
      ico(I.doc, 18, 2) +
      '<span>Transcript</span>' +
      '<span class="gra-tr-chev">' +
      ico(I.chev, 14) +
      '</span></button>' +
      chip(kind, words) +
      '<span class="gra-grow"></span>' +
      lock +
      '</div>'
    );
  }

  /** The two rows and the bar while a transcript is being made. @param r the progress as GraderTranscriptModel.progressView */
  function running(r: NonNullable<TranscriptView['run']>) {
    var ready = r.gettingReady === 'done';
    var first = ready
      ? '<span class="gra-tr-dot is-done">' + ico(I.check, 14, 2.6) + '</span>'
      : '<span class="gra-tr-dot is-spin" aria-hidden="true"></span>';
    var size = r.mb ? (ready || !r.loadedMb ? r.mb + ' MB' : r.loadedMb + ' of ' + r.mb + ' MB') : '';
    var note = r.mb || ready ? [size, 'First Time on This Computer'].filter(Boolean).join(' · ') : '';
    return (
      '<div class="gra-tr-run" data-tr-run="' +
      esc(r.gettingReady + '|' + r.writing) +
      '">' +
      '<div class="gra-tr-step">' +
      first +
      '<span class="gra-tr-step-name">Getting Ready</span><span class="gra-tr-step-note" data-tr-mb>' +
      esc(note) +
      '</span></div>' +
      (ready
        ? '<div class="gra-tr-step"><span class="gra-tr-dot is-spin" aria-hidden="true"></span><span class="gra-tr-step-name">' +
          esc(r.writing) +
          '</span><span class="gra-tr-step-count">' +
          esc(r.step) +
          '</span></div>'
        : '') +
      '<div class="gra-tr-bar" role="progressbar" aria-label="Transcript Progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' +
      r.pct +
      '"><div class="gra-tr-bar-fill" data-tr-fill style="width:' +
      r.pct +
      '%"></div></div>' +
      '<div class="gra-tr-actions"><button type="button" class="gra-tr-btn" data-tr="stop">' +
      ico(I.stop) +
      'Stop</button></div></div>'
    );
  }

  function langMenu(lang: string, langs: { code: string; name: string }[]) {
    return (
      '<label class="gra-tr-lang"><span class="gra-sr">Language of the Recording</span><select data-tr-lang aria-label="Language of the Recording">' +
      langs
        .map(function (l) {
          return (
            '<option value="' +
            esc(l.code) +
            '"' +
            (l.code === lang ? ' selected' : '') +
            '>' +
            esc(l.name) +
            '</option>'
          );
        })
        .join('') +
      '</select></label>'
    );
  }

  /** The row above the words: which transcript, and making one.*/
  function tools(v: TranscriptView) {
    var both = v.both
      ? '<div class="seg" role="group" aria-label="Which Transcript">' +
        ['students', 'mine']
          .map(function (k) {
            return (
              '<button type="button" class="seg-btn" data-tr="pick" data-which="' +
              k +
              '" aria-pressed="' +
              (v.shows === k) +
              '">' +
              (k === 'students' ? 'Sent by the Students' : 'Made on Your Computer') +
              '</button>'
            );
          })
          .join('') +
        '</div>'
      : '';
    var make =
      v.shows === 'mine'
        ? 'Make It Again'
        : v.shows === 'students' && !v.both
          ? 'Make My Own'
          : v.both
            ? 'Make It Again'
            : 'Make a Transcript Here';
    return (
      '<div class="gra-tr-tools">' +
      both +
      '<span class="gra-grow"></span>' +
      langMenu(v.lang, v.langs) +
      '<button type="button" class="gra-tr-btn" data-tr="make">' +
      ico(I.make) +
      esc(make) +
      '</button></div>'
    );
  }

  /** One line: its time, its words, the pins that fall in it.*/
  function line(l: TranscriptLineView) {
    var pins = l.pins
      .map(function (p) {
        return (
          '<button type="button" class="gra-tr-pin" data-tr="pin" data-at="' +
          p.at +
          '" title="' +
          esc(p.text || 'Comment at ' + p.time) +
          '" aria-label="Comment at ' +
          esc(p.time) +
          '">' +
          ico(I.comment, 11) +
          esc(p.time) +
          '</button>'
        );
      })
      .join('');
    return (
      '<div class="gra-tr-line" role="button" tabindex="0" data-tr="line" data-i="' +
      l.i +
      '" data-at="' +
      l.at +
      '"><span class="gra-tr-time">' +
      esc(l.time) +
      '</span><span class="gra-tr-words">' +
      esc(l.text) +
      '</span>' +
      pins +
      '</div>'
    );
  }

  /** The words in sections by part, and the side with Comment on These Words.*/
  function words(v: TranscriptView) {
    var secs = v.sections
      .map(function (sec) {
        return (
          '<div class="gra-tr-sec"><span class="gra-tr-sec-head" style="background:' +
          esc(sec.soft) +
          ';color:' +
          esc(sec.text) +
          '">' +
          esc(sec.label + (sec.who ? ' · ' + sec.who : '')) +
          '</span>' +
          sec.lines.map(line).join('') +
          '</div>'
        );
      })
      .join('');
    return (
      '<div class="gra-tr-cols"><div class="gra-tr-lines" data-tr-lines tabindex="-1">' +
      (secs || '<p class="gra-empty">There are no words in this transcript.</p>') +
      '</div><div class="gra-tr-side"><button type="button" class="gra-tr-btn is-primary" data-tr="comment-words" disabled>' +
      ico(I.comment) +
      'Comment on These Words</button></div></div>'
    );
  }

  /** The whole panel.*/
  function panel(v: TranscriptView) {
    var body = '';
    if (v.open) {
      body =
        '<div class="gra-tr-body" id="gra-tr-body">' +
        (v.running ? running(v.run!) : v.shows === 'none' ? tools(v) : tools(v) + words(v)) +
        (v.error ? '<p class="gra-tr-error" role="alert">' + esc(v.error) + '</p>' : '') +
        '</div>';
    }
    return head(v) + body;
  }

  return { panel: panel, running: running, ico: ico };
})();

window.GraderTranscriptHtml = GraderTranscriptHtml; // bridge until the classic files that read it import it
