// @ts-check
/* assign-form-rec.js: New Assessment and Edit Assessment, the recording rows and the group rows of the Student Work
   card (slice A7 of docs/plans/audio-submissions-plan.md; boards 50 and 68).

   "Can They Send a Recording?" with its length and link rows is behind `recordings`; "Can Students Make Their Own
   Groups?" with its size row is behind `workTogether`. With both flags off nothing here changes what is drawn, kept
   or sent. The answers ride on the piece's Student Work answers (saveAssessmentStudentWork) under the plan's keys.
   teacher/assign-form-work.js calls in at seed, draw, press, preview and save; it loads after this file. */
(function () {
  'use strict';
  var win = /** @type {any} */ (window);

  var REC_KEYS = ['takes_recording', 'recording_minutes', 'recording_minutes_per', 'takes_link'];
  var TOG_KEYS = ['self_groups', 'self_group_max'];
  var DEFAULTS = {
    takes_recording: false,
    recording_minutes: null,
    recording_minutes_per: 'all',
    takes_link: false,
    self_groups: 'no',
    self_group_max: null,
  };
  // Where a length or a size starts when the teacher chooses to give one (the boards' 8 and 3).
  var START_MINUTES = 8;
  var START_GROUP = 3;

  var ICON = {
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"></rect><path d="M5 11a7 7 0 0 0 14 0"></path><path d="M12 18v3"></path>',
    file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"></path><path d="M14 3v5h5"></path>',
    camera:
      '<rect x="3" y="7" width="18" height="13" rx="2"></rect><path d="M8 7l2-3h4l2 3"></path><circle cx="12" cy="13.5" r="3.5"></circle>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"></path><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"></path>',
    people:
      '<circle cx="9" cy="8" r="3.5"></circle><path d="M2.5 20a6.5 6.5 0 0 1 13 0"></path><path d="M16 4.5a3.5 3.5 0 0 1 0 7"></path><path d="M18 14a6.5 6.5 0 0 1 3.5 6"></path>',
  };

  /** The form's open Student Work answers, as last drawn: the number boxes write to it. */
  var cur = /** @type {any} */ (null);

  function flagOn(name) {
    return typeof BuildFlags !== 'undefined' && BuildFlags.on(name);
  }
  function recFlag() {
    return flagOn('recordings');
  }
  function togFlag() {
    return flagOn('workTogether');
  }
  function isQuiz(w) {
    return !!(win.QuizBuilder && win.QuizBuilder.chosen(w.students_send) === 'quiz');
  }
  /** Does this piece take a recording as the form stands? */
  function recOn(w) {
    return recFlag() && w.takes_recording === true && w.students_send !== 'nothing' && !isQuiz(w);
  }
  function togOn(w) {
    return togFlag() && (w.self_groups === 'yes' || w.self_groups === 'ok') && !isQuiz(w);
  }

  function icon(name) {
    return (
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      ICON[name] +
      '</svg>'
    );
  }

  /* ── The model ─────────────────────────────────────────────────────────── */

  function wholeNumber(v) {
    var n = typeof v === 'number' ? v : parseInt(String(v == null ? '' : v), 10);
    return isFinite(n) && n >= 1 && n <= 999 ? Math.floor(n) : null;
  }

  /* `out`, the form's answers, with the new ones added for the flags that are on. `saved` is what the piece holds. rec_target ('none' | 'all' | 'each') and group_cap ('any' | 'upto') are the form's
     own state for the two segmented controls and never leave it. */
  function seed(saved, out) {
    var s = saved || {};
    if (recFlag()) {
      out.takes_recording = s.takes_recording === true;
      out.recording_minutes = wholeNumber(s.recording_minutes);
      out.recording_minutes_per = s.recording_minutes_per === 'each' ? 'each' : 'all';
      out.takes_link = s.takes_link === true;
      out.rec_target = out.recording_minutes == null ? 'none' : out.recording_minutes_per;
    }
    if (togFlag()) {
      out.self_groups = s.self_groups === 'yes' || s.self_groups === 'ok' ? s.self_groups : 'no';
      out.self_group_max = wholeNumber(s.self_group_max);
      out.group_cap = out.self_group_max == null ? 'any' : 'upto';
    }
    return out;
  }

  /* The answers as they are saved: the plan's keys only, a quiz taking neither a recording nor groups. */
  function forSave(w) {
    if (!w || (!('takes_recording' in w) && !('self_groups' in w))) return w;
    var out = Object.assign({}, w);
    var quiz = isQuiz(w);
    if ('takes_recording' in w) {
      var rec = recOn(w) && !quiz;
      out.takes_recording = rec;
      out.takes_link = rec && w.takes_link === true;
      var target = w.rec_target || 'none';
      out.recording_minutes = rec && target !== 'none' ? wholeNumber(w.recording_minutes) : null;
      out.recording_minutes_per = target === 'each' ? 'each' : 'all';
    }
    if ('self_groups' in w) {
      out.self_groups = quiz ? 'no' : w.self_groups;
      out.self_group_max = out.self_groups !== 'no' && w.group_cap === 'upto' ? wholeNumber(w.self_group_max) : null;
    }
    delete out.rec_target;
    delete out.group_cap;
    return out;
  }

  /* The keys saveAssessmentStudentWork adds to a piece's row. Signed in, only a key whose flag is on, and only when
     the server already holds it or it differs from its default (so a piece nobody touched sends nothing new). Demo
     Mode keeps what was asked, and what the piece held when the form did not ask (a flag off). Signed in, they go
     through RecordingData.settingsOut, never the row: set_assessment_student_work refuses them. */
  function rowKeys(w, now, demo, cid, aid) {
    var out = {};
    REC_KEYS.concat(TOG_KEYS).forEach(function (k) {
      var flag = REC_KEYS.indexOf(k) >= 0 ? recFlag() : togFlag();
      if (k in w && (demo || flag)) {
        if (demo || k in now || w[k] !== DEFAULTS[k]) out[k] = w[k];
      } else if (demo && k in now) out[k] = now[k];
    });
    return demo || !cid || !win.RecordingData ? out : win.RecordingData.settingsOut(cid, aid, out, now);
  }

  /* A press on the card. True when it was one of ours (the card is drawn again); false for any other, after the
     answers that depend on it are fixed. */
  function set(field, value, w) {
    if (field === 'students_send') {
      if ((value === 'nothing' || value === 'quiz') && 'takes_recording' in w) w.takes_recording = false;
      return false;
    }
    if (!pressed(field, value, w)) return false;
    var sel = '.af-card-work [data-field="' + field + '"][data-value="' + value + '"]';
    win.AssignFormWork._refreshFormWorkCard(sel);
    return true;
  }

  function pressed(field, value, w) {
    if (field === 'takes_recording' && recFlag()) {
      var turningOn = value === 'yes' && !w.takes_recording;
      w.takes_recording = value === 'yes';
      // Plan, call 2: a recording rides on the piece's Student Work rules.
      if (w.takes_recording && w.students_send === 'nothing') w.students_send = 'photos_files';
      if (turningOn && !w.link_touched) w.takes_link = true;
    } else if (field === 'takes_link' && recFlag()) {
      w.takes_link = value === 'yes';
      w.link_touched = true;
    } else if (field === 'rec_target' && recFlag() && ['none', 'all', 'each'].indexOf(value) >= 0) {
      w.rec_target = value;
      w.recording_minutes = value === 'none' ? null : w.recording_minutes || START_MINUTES;
      if (value !== 'none') w.recording_minutes_per = value;
    } else if (field === 'self_groups' && togFlag() && ['no', 'yes', 'ok'].indexOf(value) >= 0) {
      w.self_groups = value;
    } else if (field === 'group_cap' && togFlag() && (value === 'any' || value === 'upto')) {
      w.group_cap = value;
      w.self_group_max = value === 'any' ? null : w.self_group_max || START_GROUP;
    } else return false;
    return true;
  }

  /* ── The rows ──────────────────────────────────────────────────────────── */

  function segHtml(field, labelId, choices, chosen) {
    return (
      '<div class="seg af-work-seg" role="radiogroup" aria-labelledby="' +
      labelId +
      '">' +
      choices
        .map(function (c) {
          var on = c[0] === chosen;
          return (
            '<button type="button" class="seg-btn' +
            (on ? ' active' : '') +
            '" role="radio" aria-checked="' +
            on +
            '" data-action="setFormWork" data-field="' +
            field +
            '" data-value="' +
            c[0] +
            '">' +
            esc(c[1]) +
            '</button>'
          );
        })
        .join('') +
      '</div>'
    );
  }

  var YES_NO = [
    ['yes', 'Yes'],
    ['no', 'No'],
  ];

  // One line of a block: the question on the left, its answers on the right; a sub line is indented.
  function lineHtml(field, question, control, opts) {
    var id = 'af-rec-' + field + '-label';
    var o = opts || {};
    return (
      '<div class="af-rec-line' +
      (o.sub ? ' is-sub' : '') +
      '"' +
      (o.sub ? ' data-rec-sub="' + field + '"' : '') +
      '>' +
      '<span class="af-rec-ask">' +
      (o.icon ? icon(o.icon) : '') +
      (o.input
        ? '<label class="af-rec-q" for="' + o.input + '">' + esc(question) + '</label>'
        : '<span class="af-work-q af-rec-q" id="' + id + '">' + esc(question) + '</span>') +
      (o.isNew ? '<span class="af-rec-new">New</span>' : '') +
      '</span>' +
      '<span class="af-rec-answer">' +
      control(id) +
      '</span>' +
      '</div>'
    );
  }

  function numberHtml(id, kind, value, unit, disabled) {
    return (
      '<span class="af-rec-num-wrap"><input type="text" inputmode="numeric" maxlength="3" class="af-input af-rec-num" id="' +
      id +
      '" data-rec-num="' +
      kind +
      '" value="' +
      esc(value == null ? '' : String(value)) +
      '"' +
      (disabled ? ' disabled' : '') +
      ' aria-label="' +
      esc(unit ? 'Minutes' : 'Students in a Group') +
      '">' +
      (unit ? '<span class="af-rec-unit">' + esc(unit) + '</span>' : '') +
      '</span>'
    );
  }

  function recordingBlock(w, collab) {
    var lines = [
      lineHtml(
        'takes_recording',
        'Can They Send a Recording?',
        function (id) {
          return segHtml('takes_recording', id, YES_NO, w.takes_recording ? 'yes' : 'no');
        },
        { icon: 'mic', isNew: true },
      ),
    ];
    if (w.takes_recording) {
      var targets = [['all', 'In All']];
      if (collab !== 'individual') targets.push(['each', 'Each Student']);
      targets.push(['none', 'No Target']);
      if (w.rec_target === 'each' && collab === 'individual') w.rec_target = 'all';
      lines.push(
        lineHtml(
          'rec_target',
          'About How Long?',
          function (id) {
            return (
              numberHtml('af-rec-minutes', 'minutes', w.recording_minutes, 'Min', w.rec_target === 'none') +
              segHtml('rec_target', id, targets, w.rec_target)
            );
          },
          { sub: true, input: 'af-rec-minutes' },
        ),
        lineHtml(
          'takes_link',
          'Can They Paste a Link Instead?',
          function (id) {
            return segHtml('takes_link', id, YES_NO, w.takes_link ? 'yes' : 'no');
          },
          { sub: true },
        ),
      );
    }
    return '<div class="af-rec-block" data-work-row="takes_recording">' + lines.join('') + '</div>';
  }

  function groupBlock(w) {
    var lines = [
      lineHtml(
        'self_groups',
        'Can Students Make Their Own Groups?',
        function (id) {
          return segHtml(
            'self_groups',
            id,
            [
              ['no', 'No'],
              ['yes', 'Yes'],
              ['ok', 'Yes, With My OK'],
            ],
            w.self_groups,
          );
        },
        { icon: 'people', isNew: true },
      ),
    ];
    if (w.self_groups !== 'no') {
      lines.push(
        lineHtml(
          'group_cap',
          'How Many in a Group?',
          function (id) {
            return (
              segHtml(
                'group_cap',
                id,
                [
                  ['any', 'Any Number'],
                  ['upto', 'Up To'],
                ],
                w.group_cap,
              ) + numberHtml('af-rec-max', 'max', w.self_group_max, '', w.group_cap !== 'upto')
            );
          },
          { sub: true, input: 'af-rec-max' },
        ),
      );
    }
    return '<div class="af-rec-block" data-work-row="self_groups">' + lines.join('') + '</div>';
  }

  /* The card's rows with ours put in: the recording block under the first row, the group block before Students See
     What You Write (after Who Sends the Work?, board 50). Nothing for a quiz. */
  function rows(list, cid, w, collab) {
    cur = w;
    if (isQuiz(w) || (!recFlag() && !togFlag())) return list;
    var out = list.slice();
    if (recFlag() && 'takes_recording' in w) out.splice(1, 0, recordingBlock(w, collab));
    if (togFlag() && 'self_groups' in w) {
      var at = out.findIndex(function (h) {
        return h.indexOf('data-work-row="students_see_markup"') >= 0;
      });
      out.splice(at < 0 ? out.length : at, 0, groupBlock(w));
    }
    return out;
  }

  /* ── The preview ("<First> Sees") ──────────────────────────────────────── */

  function peekBtn(name, label, cls) {
    return '<span class="af-peek-btn ' + cls + '">' + icon(name) + esc(label) + '</span>';
  }

  /* True when the preview draws the student's buttons itself (a recording is taken). */
  function peekOwns(w) {
    return recOn(w);
  }

  function peekHtml(w) {
    if (!w) return '';
    var out = '';
    if (recOn(w))
      out +=
        '<div class="af-peek-send">' +
        peekBtn('mic', 'Record Here', '') +
        peekBtn('file', 'Choose a File', 'is-tint') +
        peekBtn('camera', 'Use the Camera', 'is-tint') +
        (w.takes_link ? peekBtn('link', 'Paste a Link', 'is-tint') : '') +
        '</div>';
    if (togOn(w))
      out +=
        '<div class="af-peek-send"><span class="af-peek-sub">Work Together</span>' +
        peekBtn('people', 'Start or Join a Group', 'is-line') +
        '</div>';
    return out;
  }

  /* ── The number boxes ──────────────────────────────────────────────────── */

  document.addEventListener('input', function (e) {
    var el = /** @type {any} */ (e.target);
    if (!el || !el.matches || !el.matches('.af-rec-num') || !cur) return;
    var digits = String(el.value).replace(/\D/g, '').slice(0, 3);
    if (digits !== el.value) el.value = digits;
    var n = wholeNumber(digits);
    if (el.dataset.recNum === 'minutes') cur.recording_minutes = n;
    else cur.self_group_max = n;
  });

  win.AssignFormRec = {
    seed: seed,
    set: set,
    rows: rows,
    peekOwns: peekOwns,
    peekHtml: peekHtml,
    forSave: forSave,
    rowKeys: rowKeys,
    REC_KEYS: REC_KEYS,
    TOG_KEYS: TOG_KEYS,
  };
})();
