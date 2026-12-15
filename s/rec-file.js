// @ts-check
/* rec-file.js — Choose an Audio File (docs/plans/audio-submissions-plan.md,
   slice A3; artboards 27, 29, 6, 9, 51 and 52). Any audio a phone or a
   computer makes goes up as a part, as it is: its length and bars from
   s/rec-file-read.js, the upload and its row on Your Recording the same as a
   take's (s/rec-flow.js, artboard 9). A file that cannot be used says why in
   a plain sentence with the way out (s/rec-file-kind.js), and a GarageBand
   project gets the steps to export it.

   The three places s/rec*.js asks (types/rec-student.d.ts): `choiceHtml` on
   Send Your Work, `homeHtml` on Your Recording, `insteadHtml` on the
   microphone screen; and `noticeHtml` where a refusal is said, `accept` and
   `fromSend` for the Choose a File button of a piece that takes a recording.
   A file arrives by a chooser's change, by a drop (s/rec-wide.js) or from
   Send Your Work; all three end in `take`. */
import { esc } from '../shared/html.js';

export const RecFile = (function () {
  'use strict';
  /** @type {any} */ var S = null;
  var seq = 0;

  /** A button that opens the device's file chooser: a label around a file input, as s/send.js does. @param {string} cls @param {string} aid @param {string} ic @param {number} size @param {string} label */
  function pick(cls, aid, ic, size, label) {
    return (
      '<label class="' +
      cls +
      ' sp-rec-pick">' +
      window.RecIcons.icon(ic, size, 2) +
      esc(label) +
      '<input type="file" class="sp-rec-file-input" data-rec-file data-aid="' +
      esc(aid) +
      '" accept="' +
      esc(window.RecFileKind.ACCEPT) +
      '"></label>'
    );
  }

  /** Choose an Audio File, on Send Your Work (artboard 27). @param {{ aid: string }} ctx */
  function choiceHtml(ctx) {
    return pick('sp-rec-choice sp-rec-choice-tint', ctx.aid, 'note', 30, 'Choose an Audio File');
  }

  /** Add an Audio File, under Record Another Part (artboard 29). @param {{ aid: string }} ctx */
  function homeHtml(ctx) {
    return pick('sp-btn sp-btn-line sp-rec-btn sp-rec-addfile', ctx.aid, 'note', 20, 'Add an Audio File');
  }

  /** Choose an Audio File Instead, under Your Microphone Is Blocked (artboard 6). @param {{ aid: string }} ctx */
  function insteadHtml(ctx) {
    return pick('sp-btn sp-btn-tint sp-rec-btn', ctx.aid, 'note', 18, 'Choose an Audio File Instead');
  }

  /** What a piece that takes a recording adds to its file chooser, so audio can be picked there too. @param {any} p */
  function accept(p) {
    return window.RecStudent && p && window.RecStudent.takesPiece(p) ? ',audio/*' : '';
  }

  /** The refusal, in the card of a warning. @param {any} R */
  function noticeHtml(R) {
    var n = R && R.fileNote;
    if (!n) return '';
    var w = window.RecFileKind.words(n.kind, n.size);
    var link = window.RecLink && window.RecLink.allowed(R.aid) ? window.RecLink.openBtn() : '';
    return (
      '<div class="sp-rec-warn sp-rec-file-note" role="alert">' +
      window.RecIcons.icon('warn', 22, 2) +
      '<div><strong>' +
      esc(w.title) +
      '</strong><span>' +
      esc(w.text) +
      '</span>' +
      (w.steps ? '<ol class="sp-rec-steps">' + w.steps.map(t => '<li>' + esc(t) + '</li>').join('') + '</ol>' : '') +
      '<div class="sp-rec-file-btns">' +
      pick('sp-btn sp-btn-tint sp-rec-btn', R.aid, 'note', 18, 'Choose Another File') +
      link +
      window.RecUi.btn('quiet', 'rec-file-ok', 'close', 'Close') +
      '</div></div></div>'
    );
  }

  /** @param {any} R @param {string} kind @param {File} file */
  function refuse(R, kind, file) {
    R.fileNote = { kind: kind, size: file.size };
    window.RecStudent.paint('.sp-rec-file-note');
  }

  /** Reads the file, then sends it up as the next part. @param {any} R @param {File} file */
  function take(R, file) {
    var K = window.RecFileKind;
    var c = window.RecFileSqueeze ? window.RecFileSqueeze.classify(file) : K.classify(file);
    if (['other', 'project', 'big', 'empty'].indexOf(c.kind) >= 0) return refuse(R, c.kind, file);
    if (!window.RecHome.open(R.rec)) {
      R.msg = 'This recording has already been sent. Unsend it to add a part.';
      return window.RecStudent.paint();
    }
    R.fileNote = null;
    R.msg = '';
    var up = {
      id: 'fu' + Date.now().toString(36) + seq++,
      n: window.RecRecord.numberOf(R),
      progress: 0,
      take: /** @type {any} */ (null),
      replaces: null,
      failed: false,
      what: 'Checking ' + file.name,
    };
    R.uploads = (R.uploads || []).concat([up]);
    window.RecStudent.paint();
    var Q = window.RecFileSqueeze;
    return (Q ? Q.read(up, file, c.kind) : window.RecFileRead.read(file, c.kind)).then(
      function (info) {
        up.what = file.name + ' · ' + K.sizeText(file.size);
        up.take = {
          blob: info.blob,
          mime: info.mime,
          ms: info.ms,
          peaks: info.peaks,
          url: '',
          key: '',
          ready: Promise.resolve(),
        };
        window.RecStudent.paint();
        return window.RecFlow.upload(S, R, up);
      },
      function (/** @type {any} */ err) {
        R.uploads = (R.uploads || []).filter((/** @type {any} */ u) => u !== up);
        var why = String((err && err.message) || '');
        refuse(R, ['big', 'video', 'long', 'phone', 'ipad'].indexOf(why) >= 0 ? why : 'unreadable', file);
      },
    );
  }

  /** A file arrived for a piece: onto Your Recording, wherever the student was. @param {string} aid @param {File} file */
  function route(aid, file) {
    var R = S && S.screen === 'rec' && S.rec && S.rec.aid === aid && S.rec.rec ? S.rec : null;
    if (R) {
      if (R.step !== 'home') {
        R.step = 'home';
        R.edit = null;
      }
      return take(R, file);
    }
    window.RecStudent.enter(aid, 'send', function (/** @type {any} */ made) {
      made.step = 'home';
      window.RecStudent.paint('#sp-rec-title');
      take(made, file);
    });
  }

  /** The Choose a File button of Send Your Work: audio goes to the recording, and true says it was taken. @param {any} send @param {File[]} files */
  function fromSend(send, files) {
    var audio = files.filter(f => /^audio\//i.test(f.type) || window.RecFileKind.classify(f).kind === 'audio');
    var p = window.SendWays ? window.SendWays.piece(send) : null; // the tick, where the read carries it
    if (
      !audio.length ||
      !window.RecStudent ||
      !(p ? window.RecStudent.takesPiece(p) : window.RecStudent.takes(send.id))
    )
      return false;
    route(send.id, audio[0]);
    return true;
  }

  StudentPage.addScreens({
    file: 'rec-file',
    click: function (/** @type {string} */ act) {
      var R = S && S.screen === 'rec' && S.rec;
      if (act !== 'rec-file-ok' || !R) return;
      R.fileNote = null;
      window.RecStudent.paint();
    },
    change: function (/** @type {any} */ el) {
      if (!el || !el.hasAttribute || !el.hasAttribute('data-rec-file') || !S) return;
      var file = el.files && el.files[0];
      var aid = el.getAttribute('data-aid') || '';
      el.value = '';
      if (file && aid) route(aid, file);
    },
    share: function (/** @type {any} */ state) {
      S = state;
    },
  });

  return {
    choiceHtml: choiceHtml,
    homeHtml: homeHtml,
    insteadHtml: insteadHtml,
    noticeHtml: noticeHtml,
    accept: accept,
    fromSend: fromSend,
    take: take,
    route: route,
    pick: pick,
  };
})();

window.RecFile = RecFile; // bridge until the classic files that read it import it
