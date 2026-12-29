// @ts-check
/* student-detail.js — Mobile student detail rendering helpers */
import { readNewestFirst } from '../data-api/assessments.ts';
import { onChange } from '../data-api/changes.ts';
import { readClassObservations } from '../data-api/classObservations.ts';
import { type CompetencyStanding, readCompetencyStandings } from '../data-api/competencyLevels.ts';
import { askForWording, type CompetencyScores, readCompetencyScores } from '../data-api/competencyScores.ts';
import { deleteFollowUp, type FollowUpKind, saveFollowUp } from '../data-api/followUps.ts';
import { readCellShown } from '../data-api/grades.ts';
import { type ClassId, type StudentId, toClassId, toObservationId, toStudentId } from '../data-api/ids.ts';
import { areAnswersRead, askForAnswers } from '../data-api/reflectAnswers.ts';
import { readEachReflection } from '../data-api/reflections.ts';
import { readPieces, type StudentPiece } from '../data-api/studentPieces.ts';
import { readStudents, type Student } from '../data-api/students.ts';
import { type AboutMe, readVoice, type Voice } from '../data-api/studentVoice.ts';
import { FOLLOW_UPS } from '../features/observations/model/followUps.ts';
import { scoreLine, unscored } from '../features/student/model/phoneShared.ts';
import { BC_DESIGNATIONS, PROF_LABELS } from '../shared/constants.ts';
import { initialsOf } from './student-card.ts';

export const MStudentDetail = (function () {
  'use strict';

  var MC = window.MComponents;

  var LEVELS = PROF_LABELS as Record<number, string>;

  /* What comes later (students' answers, the curriculum bank's wording) is drawn once, when it is here. */
  var _waiting: Record<string, () => void> = {};
  function _drawWhen(what: string, isHere: () => boolean, draw: () => void) {
    if (_waiting[what]) _waiting[what]();
    var stop = onChange(function () {
      if (!isHere()) return;
      stop();
      delete _waiting[what];
      draw();
    });
    _waiting[what] = stop;
  }

  /* The five newest scores, the oldest of them first. Those of one piece stay in the order it lists what it measures. */
  function _newestScores(all: CompetencyScores['scores']) {
    var runs: CompetencyScores['scores'][number][][] = [];
    all.forEach(function (s) {
      var run = runs[0];
      if (run && run[0].date === s.date && run[0].assessmentId === s.assessmentId) run.push(s);
      else runs.unshift([s]);
    });
    return runs.flat().slice(-5);
  }

  // html-safe: the titles go through MC.esc; the scores and the days are the data layer's
  function _timelineHtml(all: CompetencyScores['scores']) {
    if (!all.length) return '<div class="m-sec-empty">No evidence scored yet</div>';
    return (
      '<div class="m-sec-timeline">' +
      _newestScores(all)
        .map(function (s) {
          var shortDate = new Date(s.date + 'T00:00:00').toLocaleDateString('en-CA', {
            month: 'short',
            day: 'numeric',
          });
          return (
            '<div class="m-sec-tl-item">' +
            '<div class="m-sec-tl-dot" style="background:' +
            MC.profBg(s.level) +
            '">' +
            MC.esc(s.score) +
            '</div>' +
            '<div class="m-sec-tl-info">' +
            '<div class="m-sec-tl-name">' +
            (s.assessmentId ? MC.esc(s.title) : '') +
            '</div>' +
            '<div class="m-sec-tl-date">' +
            shortDate +
            ' · ' +
            LEVELS[s.level] +
            '</div>' +
            '</div>' +
            '</div>'
          );
        })
        .join('') +
      '</div>'
    );
  }

  /* How the scores that count have moved, by the first and the last of them. With no scores, what work there is: work the
     teacher marked Missing or Excused says so, and only the rest is "not yet scored". */
  // html-safe: the words are the levels' names and counts
  function _insightHtml(classId: ClassId, sid: StudentId, standing: CompetencyStanding, scores: CompetencyScores) {
    var run = scores.run;
    if (!run) {
      var words = scores.scores.length ? '' : unscored(classId, standing.id, readPieces(classId, sid));
      return words
        ? '<div class="m-sec-insight m-sec-insight-alert">' + words.split('\n').map(MC.esc).join('<br>') + '</div>'
        : '';
    }
    var first = '<strong>' + LEVELS[run.first] + '</strong>';
    if (run.isSame)
      return '<div class="m-sec-insight">Consistently ' + first + ' across ' + run.count + ' assessments</div>';
    if (run.first === run.last) return '';
    var isUp = run.last > run.first;
    return (
      '<div class="m-sec-insight ' +
      (isUp ? 'm-sec-insight-up">Improving' : 'm-sec-insight-down">Dropped') +
      ' from ' +
      first +
      ' → <strong>' +
      LEVELS[run.last] +
      '</strong></div>'
    );
  }

  // html-safe: the name goes through MC.esc; the level's words are the data layer's; the rest is built escaped above
  function _renderSectionCard(classId: ClassId, sid: StudentId, standing: CompetencyStanding) {
    var scores = readCompetencyScores(classId, sid, standing.id);
    return (
      '<div class="m-section-card" role="button" tabindex="0" aria-expanded="false" data-action="m-toggle-section" data-sec="' +
      MC.esc(standing.id) +
      '">' +
      '<div class="m-section-header">' +
      '<div class="m-section-name">' +
      MC.esc(standing.shortName) +
      '</div>' +
      '<span class="m-section-prof" style="color:' +
      MC.profBg(standing.now.level) +
      '">' +
      MC.esc(standing.now.text) +
      '</span>' +
      '</div>' +
      '<div class="m-section-detail">' +
      _secNowHtml(classId, sid, standing) +
      _timelineHtml(scores.scores) +
      _insightHtml(classId, sid, standing, scores) +
      '</div>' +
      '</div>'
    );
  }

  /* Where the student is now and the next step (Nov 2 mockup, batch 2), at
     the top of an opened competency, as the desktop student page has it:
     the level's descriptor and the next step toward the level above. The
     level word follows the class's grading style. A bank competency's
     wording loads the first time and fills in place. */
  var _bankAsked = false;
  // The class last drawn, for the refresh once the bank's wording lands.
  var _nowClass: ClassId | null = null;
  // html-safe: the level word, the descriptor and the step go through MC.esc
  function _secNowHtml(classId: ClassId, sid: StudentId, standing: CompetencyStanding) {
    _nowClass = classId;
    var words = readCompetencyScores(classId, sid, standing.id);
    if (!words.canDo && !words.next) return '';
    if (words.awaitsWording && !_bankAsked) {
      _bankAsked = true;
      _drawWhen(
        'wording',
        function () {
          return !readCompetencyScores(classId, sid, standing.id).awaitsWording;
        },
        _refreshNow,
      );
      askForWording();
    }
    var word = standing.now.word;
    return (
      '<div class="m-sec-now" data-sid="' +
      MC.esc(sid) +
      '">' +
      (words.canDo
        ? '<div><b>Now' + (word ? ' \u00b7 ' + MC.esc(word) : '') + ':</b> ' + MC.esc(words.canDo) + '</div>'
        : '') +
      (words.next ? '<div><b>Next step:</b> ' + MC.esc(words.next) + '</div>' : '') +
      '</div>'
    );
  }
  function _refreshNow() {
    var classId = _nowClass;
    if (!classId) return;
    var here = classId;
    document.querySelectorAll('.m-section-card[data-sec] .m-sec-now').forEach(function (box) {
      var card = box.closest('.m-section-card') as Element;
      var sid = box.getAttribute('data-sid');
      if (!sid) return;
      var one = readCompetencyStandings(here, toStudentId(sid)).competencies.find(function (each) {
        return each.id === card.getAttribute('data-sec');
      });
      // html-safe: _secNowHtml escapes the level word, descriptor and step (MC.esc)
      if (one) box.outerHTML = _secNowHtml(here, toStudentId(sid), one);
    });
  }

  function _shortDay(dateStr: string | null | undefined) {
    if (!dateStr) return '';
    var d = new Date(String(dateStr).slice(0, 10) + 'T00:00:00');
    return isNaN(d as unknown as number) ? '' : d.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });
  }

  /* ── The student's own words (questionnaires) ─────────────── */
  function _voiceDay(iso: string | null | undefined) {
    if (!iso) return '';
    var t = new Date(String(iso).length === 10 ? iso + 'T12:00:00' : iso);
    return isNaN(t as unknown as number) ? '' : t.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });
  }
  /* ── The profile ─────────────────────────────────────────────────
     The student's own words first (the board "Profile New"): who they are
     with + Observe, the private note behind a tap, their goal, About Me,
     what you have noticed, their reflections, then All Work and
     Competencies, each opening in place (<details>, so a tap needs no
     script). To Grade is not here: it is the Students card's. */
  var CHEVRON =
    '<svg class="m-sp-chev" width="8" height="13" viewBox="0 0 8 13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 1.5l5 5-5 5"/></svg>';
  var LOCK =
    '<svg width="16" height="18" viewBox="0 0 16 18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="8" width="12" height="9" rx="2"/><path d="M5 8V5.5a3 3 0 016 0V8"/></svg>';

  // html-safe: the words go through MC.esc
  function _bubble(text: string, clamp: boolean) {
    // The cut is on the text inside the bubble: padding on the cut box would show a sixth line.
    var bubble =
      '<div class="m-sp-bubble">' +
      (clamp ? '<div class="m-sp-clamp">' + MC.esc(text) + '</div>' : MC.esc(text)) +
      '</div>';
    // More shows only on an answer that is cut (measure below).
    return clamp
      ? '<div class="m-sp-answer">' +
          bubble +
          '<button type="button" class="m-sp-more" data-sp-action="more" aria-expanded="false">More</button></div>'
      : bubble;
  }

  // html-safe: the title and the date go through MC.esc; body is markup the caller built
  function _card(title: string, when: string | null | undefined, body: string) {
    return (
      '<section class="m-sp-card"><div class="m-sp-head"><h2>' +
      MC.esc(title) +
      '</h2>' +
      (when ? '<span class="m-sp-when">' + MC.esc(when) + '</span>' : '') +
      '</div>' +
      body +
      '</section>'
    );
  }

  // A row that opens in place: its label, an optional tag at the right, then what it holds.
  // html-safe: the label and the tag go through MC.esc; body is markup the caller built
  function _row(label: string, tag: string, body: string, cls?: string) {
    return (
      '<details class="m-sp-row' +
      (cls ? ' ' + cls : '') +
      '"><summary><span class="m-sp-row-label">' +
      MC.esc(label) +
      '</span>' +
      (tag ? '<span class="m-sp-tag">' + MC.esc(tag) + '</span>' : '') +
      CHEVRON +
      '</summary><div class="m-sp-row-body">' +
      body +
      '</div></details>'
    );
  }

  // A row with nothing to open: a reflection not answered.
  function _flatRow(label: string, tag: string) {
    return (
      '<div class="m-sp-row m-sp-flat"><span class="m-sp-row-label">' +
      MC.esc(label) +
      '</span><span class="m-sp-tag m-sp-tag-warn">' +
      MC.esc(tag) +
      '</span></div>'
    );
  }

  // html-safe: the label and the answer go through MC.esc
  function _qa(label: string, text: string, clamp: boolean) {
    return '<div class="m-sp-label">' + MC.esc(label) + '</div>' + _bubble(text, clamp);
  }

  /* How to say their name as the student wrote it: a syllable written in
     capitals is the stressed one ("SHAY-oon"), shown bold. */
  // html-safe: every word goes through MC.esc
  function _sayHtml(text: string) {
    return String(text)
      .split(/([-\s]+)/)
      .map(function (part) {
        var shout = part.length > 1 && /[A-Z]/.test(part) && part === part.toUpperCase();
        return shout ? '<b>' + MC.esc(part) + '</b>' : MC.esc(part);
      })
      .join('');
  }

  // "with a partner" as the board shows it: "With a Partner".
  function _titleCase(text: string) {
    return String(text).replace(/[A-Za-z']+/g, function (w, at) {
      return at > 0 && /^(a|an|the|of|in|on|to|and|or|at|by|for)$/i.test(w)
        ? w.toLowerCase()
        : w.charAt(0).toUpperCase() + w.slice(1);
    });
  }

  // What they answered to one of the questions every class is asked, '' when they didn't.
  function _aboutPart(about: AboutMe | null, part: AboutMe['answers'][number]['part']) {
    var found = about
      ? about.answers.find(function (each) {
          return each.part === part;
        })
      : null;
    return found ? found.answer : '';
  }

  // The reflections a class has on and a student has not answered, in the order they open.
  function _unanswered(classId: ClassId, answeredIds: string[]) {
    return readEachReflection(classId).filter(function (one) {
      return one.state !== 'off' && answeredIds.indexOf(one.id) < 0;
    });
  }

  // html-safe: titles, dates and answers go through MC.esc
  function _reflectionsHtml(classId: ClassId, sent: Voice['sent']) {
    var answered: string[] = [];
    var rows = '';
    sent.forEach(function (one) {
      if (!one.answers.length) return;
      answered.push(one.id);
      var qa = one.answers.map(function (each) {
        return _qa(each.question, each.answer, false);
      });
      rows += _row(one.title || 'Reflection', _voiceDay(one.at), qa.join(''));
    });
    var missing = _unanswered(classId, answered)
      .map(function (one) {
        return _flatRow(one.title || 'Reflection', 'Not Answered');
      })
      .join('');
    if (rows) return _card('Reflections', '', rows + missing);
    // Nothing answered: one row that says so, opening to what is waiting.
    return (
      '<section class="m-sp-card m-sp-rows">' +
      (missing
        ? _row('Reflections', 'None Answered', missing, 'm-sp-tag-row')
        : _flatRow('Reflections', 'None Answered')) +
      '</section>'
    );
  }

  /* What the profile page is drawn from. `voice` is null until students' answers have come. */
  interface Profile {
    st: Student;
    cid: string;
    badges: string;
    voice: Voice | null;
    concerns: number;
    notes: readonly string[];
    assessHtml: string;
    compsHtml: string;
  }

  // html-safe: names, answers, titles and dates go through MC.esc; the badges, the observation cards, the work and the competencies are built escaped below and by MObserve.studentCards
  function _profileHtml(p: Profile) {
    var st = p.st;
    var cid = p.cid;
    var first = st.shortName || st.name;
    var a = p.voice ? p.voice.about : null;
    var c = p.voice ? p.voice.checkIn : null;

    // Who they are.
    var say = a ? a.sayName : '';
    var line = (say ? _sayHtml(say) : '') + (say && st.pronouns ? ' · ' : '') + MC.esc(st.pronouns);
    var alerts =
      p.badges +
      (st.flagged ? '<span class="m-sp-chip m-sp-chip-alert">Flagged</span>' : '') +
      (p.concerns
        ? '<button type="button" class="m-sp-hit" data-sp-action="concerns" data-cid="' +
          MC.esc(cid) +
          '" data-sid="' +
          MC.esc(st.id) +
          '"><span class="m-sp-chip m-sp-chip-alert">' +
          p.concerns +
          (p.concerns === 1 ? ' Open Concern' : ' Open Concerns') +
          ' ›</span></button>'
        : '');
    var langs = _aboutPart(a, 'languages');
    var learns = _aboutPart(a, 'learns');
    var facts =
      (langs
        ? langs
            .split(/,\s*/)
            .filter(Boolean)
            .map(function (l) {
              return '<span class="m-sp-chip">' + MC.esc(l) + '</span>';
            })
            .join('')
        : '') + (learns ? '<span class="m-sp-chip">' + MC.esc('Learns Best ' + _titleCase(learns)) + '</span>' : '');
    var who =
      '<section class="m-sp-card m-sp-who"><div class="m-sp-who-top"><span class="m-sp-avatar" style="background:' +
      MC.avatarColor(st.id) +
      '">' +
      MC.esc(initialsOf(st)) +
      '</span><div class="m-sp-who-text"><h1 class="m-sp-name">' +
      MC.esc(st.name) +
      '</h1>' +
      (line ? '<div class="m-sp-line">' + line + '</div>' : '') +
      '</div></div>' +
      (alerts ? '<div class="m-sp-chips">' + alerts + '</div>' : '') +
      (facts ? '<div class="m-sp-chips">' + facts + '</div>' : '') +
      '<button type="button" class="m-sp-observe" data-sp-action="observe" data-cid="' +
      MC.esc(cid) +
      '" data-sid="' +
      MC.esc(st.id) +
      '">+ Observe</button></section>';

    // The private note, behind a tap.
    var note = a ? a.note : '';
    var noteHtml = note
      ? '<details class="m-sp-card m-sp-note"><summary>' +
        LOCK +
        '<span class="m-sp-row-label">' +
        MC.esc('A Private Note From ' + first) +
        '</span>' +
        CHEVRON +
        '</summary><div class="m-sp-row-body">' +
        _bubble(note, false) +
        '</div></details>'
      : '';

    // Their goal: the course goal and its check-in, then a Core Competency goal.
    var goalBody = '';
    var goal = a ? a.goal : '';
    if (goal) goalBody += _bubble(goal, true);
    var status = c ? c.status : '';
    var next = c ? c.next : '';
    if (status) goalBody += '<span class="m-sp-chip m-sp-chip-status">' + MC.esc(status) + '</span>';
    if (next) goalBody += _bubble(next, true);
    var core = c ? c.core : '';
    var coreGoal = c ? c.coreGoal : '';
    if (core)
      goalBody +=
        '<div class="m-sp-label">' +
        MC.esc('Core Competency: ' + core) +
        '</div>' +
        (coreGoal ? _bubble(coreGoal, true) : '');
    var goalHtml = goalBody ? _card(first + '’s Goal', _voiceDay((c && c.at) || (a && a.at)), goalBody) : '';

    // About Me: what they are good at, what is hard, outside school, then the rest.
    var aboutBody = '';
    if (a) {
      [
        { question: 'Good At', answer: _aboutPart(a, 'goodAt') },
        { question: 'Hard Right Now', answer: _aboutPart(a, 'hard') },
        { question: 'Outside School', answer: _aboutPart(a, 'outside') },
      ]
        .concat(
          a.answers.filter(function (each) {
            return !each.part;
          }),
        )
        .forEach(function (each) {
          if (each.answer) aboutBody += _qa(each.question, each.answer, true);
        });
    }
    var aboutHtml = aboutBody ? _card('About Me', _voiceDay(a && a.at), aboutBody) : '';

    // What you have noticed: the newest observation, then all of them.
    var notes = p.notes;
    var noticed = notes.length
      ? _card(
          'What You’ve Noticed',
          '',
          notes[0] +
            (notes.length > 1
              ? _row('All ' + notes.length + ' Observations', '', notes.slice(1).join(''), 'm-sp-inline')
              : ''),
        )
      : '';

    var reflections = p.voice ? _reflectionsHtml(toClassId(cid), p.voice.sent) : '';
    var tail =
      '<section class="m-sp-card m-sp-rows">' +
      _row('All Work', '', p.assessHtml) +
      _row('Competencies', '', p.compsHtml) +
      '</section>';
    return who + noteHtml + goalHtml + aboutHtml + noticed + reflections + tail;
  }

  /* One piece in All Work, opening its grading screen on this student. */
  // html-safe: the title, the score, the day and the category go through MC.esc; ids are escaped
  function _workRowHtml(classId: ClassId, sid: StudentId, piece: StudentPiece, hasCategory: boolean) {
    var cell = readCellShown(classId, sid, piece.id);
    return (
      '<div class="m-assess-compact" role="button" tabindex="0" data-action="m-assess-grade" data-sid="' +
      MC.esc(sid) +
      '" data-aid="' +
      MC.esc(piece.id) +
      '" aria-label="Grade ' +
      MC.esc(piece.title) +
      '">' +
      '<div class="m-assess-top">' +
      '<span class="m-assess-title">' +
      MC.esc(piece.title) +
      (piece.status === 'missing'
        ? ' <span class="m-badge" style="background:var(--priority-light);color:var(--priority)">M</span>'
        : piece.status === 'excused'
          ? ' <span class="m-badge" style="background:var(--active-light);color:var(--link)">EXC</span>'
          : '') +
      '</span>' +
      '<span class="m-st-score m-st-level-' +
      // A reading benchmark's word is no level: it stays grey here.
      (cell.kind === 'dibels' ? 0 : cell.level) +
      '">' +
      MC.esc(scoreLine(piece, cell)) +
      '</span>' +
      '</div>' +
      '<div class="m-st-assess-sub">' +
      '<span class="m-assess-date">' +
      MC.esc(_shortDay(piece.date)) +
      '</span>' +
      (piece.category
        ? '<span class="m-type-badge ' +
          (hasCategory ? 'm-type-summative' : 'm-type-formative') +
          '">' +
          MC.esc(piece.category) +
          '</span>'
        : '') +
      '</div>' +
      '</div>'
    );
  }

  // html-safe: a count, and rows built escaped above
  function _allWorkHtml(classId: ClassId, sid: StudentId) {
    var pieces = readPieces(classId, sid);
    var missing = pieces.filter(function (piece) {
      return piece.status === 'missing';
    }).length;
    return (
      (missing ? '<div class="m-st-note m-st-note-warn">' + missing + ' missing</div>' : '') +
      (pieces.length
        ? ''
        : '<div class="m-empty" style="padding:20px"><div class="m-empty-subtitle">No assessments yet</div></div>') +
      readNewestFirst(classId)
        .map(function (a) {
          var piece = pieces.find(function (each) {
            return each.id === a.id;
          });
          return piece ? _workRowHtml(classId, sid, piece, a.categoryId !== null) : '';
        })
        .join('')
    );
  }

  /* Competencies, by folder, each opening in place. */
  // html-safe: a folder's name and note go through MC.esc; its level's words are the data layer's
  function _competenciesHtml(classId: ClassId, sid: StudentId) {
    _bankAsked = false; // asked again with each profile, since it doesn't come without the internet
    var all = readCompetencyStandings(classId, sid);
    var cards = function (ids: CompetencyStanding['id'][] | readonly CompetencyStanding['id'][]) {
      return all.competencies
        .filter(function (each) {
          return ids.indexOf(each.id) >= 0;
        })
        .map(function (each) {
          return _renderSectionCard(classId, sid, each);
        })
        .join('');
    };
    return (
      all.folders
        .map(function (folder) {
          return (
            '<div class="m-group-header">' +
            '<span class="m-group-name">' +
            MC.esc(folder.name) +
            (folder.note ? '<span class="m-group-note">' + MC.esc(folder.note) + '</span>' : '') +
            '</span>' +
            '<span class="m-group-prof" style="color:' +
            MC.profBg(folder.now.level) +
            '">' +
            MC.esc(folder.now.text) +
            '</span>' +
            '</div>' +
            cards(folder.competencies)
          );
        })
        .join('') + cards(all.loose)
    );
  }

  /* The student's own words come once for a class, and the profile is drawn again when they do. */
  function _voiceOf(classId: ClassId, sid: StudentId): Voice | null {
    if (areAnswersRead(classId)) return readVoice(classId, sid);
    _drawWhen(
      'answers',
      function () {
        return areAnswersRead(classId);
      },
      function () {
        refreshPanels(classId);
      },
    );
    askForAnswers(classId);
    return null;
  }

  function _openConcerns(classId: ClassId, sid: StudentId) {
    return readClassObservations(classId)
      .filter(function (note) {
        return note.studentId === sid && note.isOpenConcern;
      })
      .sort(function (a, b) {
        return b.written.localeCompare(a.written);
      });
  }

  // html-safe: names, titles, goals, reflections and observation text go through MC.esc; colours are the data layer's or constants; MObserve.studentCards is checked.
  function renderDetail(opts: { cid: string; sid: string; renderBadges: (st: Student) => string }) {
    var classId = toClassId(opts.cid);
    var st = readStudents(classId, 'lastName').find(function (each) {
      return each.id === opts.sid;
    });
    if (!st) return '<div class="m-screen"><div class="m-empty">Student not found</div></div>';

    // The sync dot is where a sync problem shows.
    var nav = MC.navBar({
      id: 'student-detail',
      title: st.name,
      backLabel: 'Students',
      rightHTML: MC.syncDot(),
    });
    // Each Ministry designation by its code and name ("P Gifted"), as the desktop header shows them, then the IEP / MOD /
    // ELL badges. A support flag, ELL among them, is only its badge.
    var desPills = st.designations
      .filter(function (des) {
        return des.code in BC_DESIGNATIONS;
      })
      .map(function (des) {
        return '<span class="m-badge m-badge-des">' + MC.esc(des.code + ' ' + des.name) + '</span>';
      })
      .join('');

    return (
      '<div class="m-screen m-screen-hidden m-sp-screen" id="m-screen-student-detail">' +
      nav +
      '<div class="m-screen-content"><div class="m-sp-page" id="m-st-panel-profile">' +
      _profileHtml({
        st: st,
        cid: classId,
        badges: desPills + opts.renderBadges(st),
        voice: _voiceOf(classId, st.id),
        concerns: _openConcerns(classId, st.id).length,
        notes: MObserve.studentCards(classId, st.id).map(function (card) {
          return card.html;
        }),
        assessHtml: '<div class="m-st-list">' + _allWorkHtml(classId, st.id) + '</div>',
        compsHtml: _competenciesHtml(classId, st.id),
      }) +
      '</div></div></div>'
    );
  }

  /* ── Answers that run long are cut at five lines, with More ───────
     An answer whose words do not fit its five lines gets a More button
     (the class is-long); opened, it keeps its button, now Less. A
     ResizeObserver measures it when it is laid out, and again if the
     width or the text size changes. */
  var _measure: ResizeObserver | null = null;
  function _fits(box: HTMLElement) {
    var answer = box.closest('.m-sp-answer');
    if (!answer || box.classList.contains('is-open')) return;
    answer.classList.toggle('is-long', box.scrollHeight > box.clientHeight + 1);
  }
  function watchLong(root: Element | null | undefined) {
    if (!root || !root.querySelectorAll || typeof ResizeObserver !== 'function') return;
    if (!_measure)
      _measure = new ResizeObserver(function (entries) {
        entries.forEach(function (e) {
          _fits(e.target as HTMLElement);
        });
      });
    root.querySelectorAll('.m-sp-clamp').forEach(function (box) {
      (_measure as ResizeObserver).observe(box);
    });
  }

  /* A screen just pushed: its answers are measured. */
  function opened(screen: Element | null) {
    watchLong(screen);
  }

  /* After an observation is edited, deleted or put back from the student's
     page, the profile is drawn again in place. */
  function refreshEvidence(cid: string) {
    refreshPanels(cid);
  }

  /* Draws the open profile again in place, where it is scrolled. */
  function refreshPanels(cid: string) {
    var screen = document.getElementById('m-screen-student-detail');
    if (!screen) return;
    var desc: { sid?: string } | null = null;
    try {
      desc = JSON.parse(screen.getAttribute('data-restore') || 'null');
    } catch (e) {
      desc = null;
    }
    if (!desc || !desc.sid) return;
    var tmp = document.createElement('div');
    if (!window.MStudents || !MStudents.renderDetail) return;
    // html-safe: MStudents.renderDetail escapes its text (checked where the shell places it).
    tmp.innerHTML = MStudents.renderDetail(cid, desc.sid);
    var fresh = tmp.querySelector('#m-st-panel-profile');
    var panel = screen.querySelector('#m-st-panel-profile');
    if (fresh && panel) {
      // A row the teacher has open stays open.
      var open = Array.prototype.map.call(panel.querySelectorAll('details'), function (d) {
        return d.open;
      });
      // html-safe: the panel comes from MStudents.renderDetail above.
      panel.innerHTML = fresh.innerHTML;
      panel.querySelectorAll('details').forEach(function (d, i) {
        if (open[i]) d.open = true;
      });
      watchLong(panel);
    }
  }

  /* ── The profile's own taps ──────────────────────────────────────
     More and Less on a long answer, + Observe (the student's own words
     start it), and an open concern's follow-up. One listener, since a
     concern's buttons sit in a sheet, outside the screen. */

  // + Observe: the quick menu, as on the Students card. No quote of the student's own words over the note (Colin,
  // Dec 6 2026: "why does that pop up when i'm recording an observation about a student?").
  function observeFrom(cid: string, sid: string) {
    if (window.MObserve) MObserve.presentQuickMenu(cid, sid);
  }

  // The open concerns, each with its one-tap follow-ups, in a sheet.
  // html-safe: names, dates and the teacher's words go through MC.esc; kinds are constants
  function concernsSheetHtml(cid: string, sid: string) {
    var cards = _openConcerns(toClassId(cid), toStudentId(sid))
      .map(function (ob) {
        return (
          '<div class="m-sp-concern"><div class="m-sp-concern-top"><span class="m-sp-concern-type">Concern</span><span class="m-sp-when">' +
          MC.esc(_shortDay(ob.day)) +
          '</span><span class="m-sp-chip m-sp-chip-alert m-sp-open">Open</span></div>' +
          '<div class="m-sp-concern-text">' +
          MC.esc(ob.text) +
          '</div><div class="m-sp-concern-acts">' +
          FOLLOW_UPS.map(function (kind) {
            return (
              '<button type="button" class="m-sp-concern-btn' +
              (kind.id === 'resolved' ? ' is-resolved' : '') +
              '" data-sp-action="follow-up" data-cid="' +
              MC.esc(cid) +
              '" data-sid="' +
              MC.esc(sid) +
              '" data-obid="' +
              MC.esc(ob.id) +
              '" data-kind="' +
              kind.id +
              '">' +
              MC.esc(kind.name) +
              '</button>'
            );
          }).join('') +
          '</div></div>'
        );
      })
      .join('');
    return '<div class="m-sp-concerns">' + cards + '</div>';
  }

  function showConcerns(cid: string, sid: string) {
    MC.presentSheet(concernsSheetHtml(cid, sid));
  }

  /* A follow-up from the sheet: the same write the Observe tab's follow-up
     makes. The sheet closes and the profile is drawn again, so the chip's
     count is right at once. */
  function followUp(cid: string, sid: string, obId: string, kind: string) {
    var classId = toClassId(cid);
    var noteId = toObservationId(obId);
    var named = FOLLOW_UPS.find(function (each) {
      return each.id === kind;
    });
    var all = function () {
      var note = readClassObservations(classId).find(function (each) {
        return each.id === noteId && each.studentId === sid;
      });
      return note ? note.followUps : [];
    };
    var had = all().map(function (each) {
      return each.id;
    });
    if (!saveFollowUp(classId, noteId, null, { kind: named ? (named.id as FollowUpKind) : null, text: '' })) return;
    var added = all().find(function (each) {
      return had.indexOf(each.id) < 0;
    });
    MC.dismissSheet();
    refreshPanels(cid);
    MC.showToast(named ? named.name : '', {
      onUndo: function () {
        if (added) deleteFollowUp(classId, noteId, added.id);
        refreshPanels(cid);
      },
    });
  }

  if (typeof document !== 'undefined')
    document.addEventListener('click', function (e) {
      var el = e.target && (e.target as Element).closest ? (e.target as Element).closest('[data-sp-action]') : null;
      if (!el) return;
      var action = el.getAttribute('data-sp-action');
      var cid = el.getAttribute('data-cid');
      var sid = el.getAttribute('data-sid');
      if (action === 'more') {
        var box = (el.parentNode as Node & ParentNode).querySelector('.m-sp-clamp');
        var openNow = (box as Element).classList.toggle('is-open');
        el.setAttribute('aria-expanded', String(openNow));
        el.textContent = openNow ? 'Less' : 'More';
      } else if (action === 'observe') observeFrom(cid as string, sid as string);
      else if (action === 'concerns') showConcerns(cid as string, sid as string);
      else if (action === 'follow-up')
        followUp(
          cid as string,
          sid as string,
          el.getAttribute('data-obid') as string,
          el.getAttribute('data-kind') as string,
        );
    });

  return {
    renderDetail: renderDetail,
    opened: opened,
    refreshEvidence: refreshEvidence,
    refreshPanels: refreshPanels,
    concernsSheetHtml: concernsSheetHtml,
    followUp: followUp,
  };
})();

window.MStudentDetail = MStudentDetail; // bridge until the classic files that read it import it
