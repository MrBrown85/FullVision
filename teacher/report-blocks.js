// @ts-check
/* report-blocks.js — Report block renderers (extracted from page-reports.js) */
import {
  REPORTING_BASIS_NOTE,
  REPORTING_BASIS_TEXT,
  averageLevels,
  countsTowardGrades,
  courseShowsLetterGrades,
  formatLevelAs,
  formatPointsPercent,
  getAssessmentGroupPercentage,
  getAssessmentOverallScore,
  getAssessmentWeight,
  getRubricAssessmentScore,
  levelFigure,
  levelText,
  levelToPercent,
  pieceTotal,
  reportName,
  reportingBasis,
  sectionOverrideInView,
  startAndNow,
  tagMarksByAssessment,
} from '../shared/calc.js';

export const ReportBlocks = (function () {
  'use strict';

  /* ── The report's set of scores ──────────────────────────────
     Every block is drawn in the set of scores Progress Reports use
     (teacher/report-scores.js). Each function named here runs inside
     ReportScores.withReportScores every time it is called, from a click, a
     timer or another module alike, so no block reads a grade outside it.
     A block drawn for another surface (a phone copy) takes that one's set. */
  /**
   * @template {(...args: never[]) => unknown} F
   * @param {F} fn
   * @returns {F}
   */
  const _inReportScores = fn => /** @type {any} */ (ReportScores).scoped('progress', fn);
  var renderReportBlock = _inReportScores(renderReportBlockBare);
  var focusArea = _inReportScores(focusAreaBare);
  var renderBlockHeader = _inReportScores(renderBlockHeaderBare);
  var renderBlockAcademicSummary = _inReportScores(renderBlockAcademicSummaryBare);
  var renderBlockLearnerDimensions = _inReportScores(renderBlockLearnerDimensionsBare);
  var renderBlockTeacherNarrative = _inReportScores(renderBlockTeacherNarrativeBare);
  var renderBlockCompetencyTable = _inReportScores(renderBlockCompetencyTableBare);
  var renderBlockObservations = _inReportScores(renderBlockObservationsBare);
  var renderBlockSectionOutcomes = _inReportScores(renderBlockSectionOutcomesBare);
  var renderBlockNextSteps = _inReportScores(renderBlockNextStepsBare);
  var renderBlockProgress = _inReportScores(renderBlockProgressBare);
  var renderBlockProficiency = _inReportScores(renderBlockProficiencyBare);
  var renderBlockLegend = _inReportScores(renderBlockLegendBare);
  var renderBlockParentResponse = _inReportScores(renderBlockParentResponseBare);
  var renderBlockStudentReflectionLearning = _inReportScores(renderBlockStudentReflectionLearningBare);
  var renderBlockStudentReflectionHabits = _inReportScores(renderBlockStudentReflectionHabitsBare);
  var renderBlockSectionChart = _inReportScores(renderBlockSectionChartBare);
  var renderBlockScoreDistribution = _inReportScores(renderBlockScoreDistributionBare);
  var renderBlockCoreCompetencies = _inReportScores(renderBlockCoreCompetenciesBare);
  var renderBlockTermGlance = _inReportScores(renderBlockTermGlanceBare);
  var renderBlockGrowth = _inReportScores(renderBlockGrowthBare);
  var renderBlockAttendance = _inReportScores(renderBlockAttendanceBare);
  var renderBlockSelfAssessment = _inReportScores(renderBlockSelfAssessmentBare);

  /* ── Report context ──────────────────────────────────────────
     Block renderers are pure: they take the report's term as an argument
     and never read the page. The one place that reads the term picker is
     reportContext(), for the Reports page and the questionnaire. */
  function termIdFromPeriod(/** @type {string | null} */ period) {
    period = (period || 'Report 1').trim();
    // Map "Report N" → "term-N" for backwards compatibility with stored data
    const m = period.match(/Report\s+(\d+)/i);
    if (m) return 'term-' + m[1];
    return period
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/-+$/, '');
  }

  /** { termId: 'term-2', termLabel: 'Nov Report Card' } from the term picker. */
  function reportContext() {
    const sel = /** @type {HTMLSelectElement | null} */ (
      typeof document !== 'undefined' ? document.getElementById('report-period') : null
    );
    const opt = sel && sel.options ? sel.options[sel.selectedIndex] : null;
    return { termId: termIdFromPeriod(sel && sel.value), termLabel: opt ? opt.text : '' };
  }

  function getTermId() {
    return reportContext().termId;
  }

  /* The year's attendance as one sentence for the comment, from the totals
     to date (getTermAttendance). Empty when neither number is entered. */
  function attendanceSentence(/** @type {FvStudent} */ student, /** @type {ReportAttendance | null} */ att) {
    const first = displayNameFirst(student);
    const a = att ? att.absences : null;
    const l = att ? att.lates : null;
    const missed =
      a == null ? '' : a === 0 ? 'has not missed any classes' : 'has missed ' + a + (a === 1 ? ' class' : ' classes');
    const late =
      l == null
        ? ''
        : l === 0
          ? a === 0
            ? 'has always been on time'
            : 'has not been late'
          : 'has been late ' + l + (l === 1 ? ' time' : ' times');
    if (!missed && !late) return '';
    if (missed && late) return first + ' ' + missed + ' this year and ' + late + '.';
    return first + ' ' + (missed || late) + ' this year.';
  }

  /* ── Pronoun helpers ─────────────────────────────────────── */
  /* The pronouns a sentence about this student uses. A stored value counts
     only when it parses as a set: he/him, she/her, they/them, or a custom
     subject/object[/possessive] (ze/zir/zir). "prefer not to say", "not
     set", empty, or anything else means no pronouns on file, and the
     student reads as they/them/their with plural verbs (Colin, Nov 1,
     #596). onFile says whether a set parsed.
     A known subject (she, he, they, xe, ze, zie, ey, fae, ve, it) followed
     by another subject ("she/they", "xe/they") or by forms of its own set
     ("he/his", "she/hers", "they/theirs", "xe/xem") reads as its full set:
     she/her/her, he/him/his, they/them/their, xe/xem/xyr, ze/zir/zir,
     fae/faer/faer. An unknown subject followed by a subject ("co/they")
     takes them/their. Anything else, such as "ze/hir/hir", is used as
     written. */
  // subject: [object, possessive, possessive pronoun, reflexive]
  /** @type {Record<string, string[]>} */
  const PRONOUN_SETS = {
    she: ['her', 'her', 'hers', 'herself'],
    he: ['him', 'his', 'his', 'himself'],
    they: ['them', 'their', 'theirs', 'themselves'],
    xe: ['xem', 'xyr', 'xyrs', 'xemself'],
    ze: ['zir', 'zir', 'zirs', 'zirself'],
    zie: ['zir', 'zir', 'zirs', 'zirself'],
    ey: ['em', 'eir', 'eirs', 'emself'],
    fae: ['faer', 'faer', 'faers', 'faerself'],
    ve: ['ver', 'vis', 'vis', 'verself'],
    it: ['it', 'its', 'its', 'itself'],
  };
  function getPronouns(/** @type {FvStudent | null | undefined} */ student) {
    const raw = String((student && student.pronouns) || '')
      .trim()
      .toLowerCase();
    const parts = raw ? raw.split('/').map(x => x.trim()) : [];
    /** @param {string | undefined} x */
    const word = x => /^[a-z]{2,}$/.test(x || '');
    const ok = parts.length >= 2 && parts.length <= 3 && parts.every(word) && parts[0] !== parts[1];
    const subj = ok ? parts[0] : 'they';
    const set = PRONOUN_SETS[subj];
    /** @param {string} x */
    const isSubject = x => Object.prototype.hasOwnProperty.call(PRONOUN_SETS, x);
    const rest = ok ? parts.slice(1) : [];
    let obj, poss, refl;
    const ownForms = set && rest.every(x => set.indexOf(x) >= 0);
    if (!ok || (set && (isSubject(rest[0]) || ownForms))) {
      [obj, poss, , refl] = set;
    } else if (!set && isSubject(rest[0])) {
      obj = 'them';
      poss = 'their';
      refl = 'themself';
    } else if (subj === 'she' || subj === 'he' || subj === 'they') {
      obj = parts[1];
      poss = set[1];
      refl = set[3];
    } else {
      obj = parts[1];
      poss = parts[2] || obj;
      refl = obj + 'self';
    }
    const verb = subj === 'they' ? '' : 's';
    return { subj, obj, poss, refl, verb, capSubj: subj[0].toUpperCase() + subj.slice(1), onFile: ok };
  }

  /* ●●●○ for level 3: the level as a shape, so a photocopy still reads it
     (DECISIONS.md, "Report forms" 6). Nothing for no evidence. */
  function levelDots(/** @type {CalcNumberish} */ level) {
    const n = Math.max(0, Math.min(4, roundLevel(Number(level) || 0)));
    if (n === 0) return '';
    return `<span class="report-dots" aria-hidden="true">${'\u25CF'.repeat(n)}${'\u25CB'.repeat(4 - n)}</span>`;
  }

  /* A level's printed figure in tenths (2.47 prints 2.5, so 25), for
     comparing two figures as they print (calc.js printedLevel). */
  /** @param {number} v */
  const _tenths = v => Math.round(printedLevel(v) * 10);

  /* sanitizeNarrativeHtml — delegates to shared sanitizeHtml in gb-ui.js */
  function sanitizeNarrativeHtml(/** @type {string} */ raw) {
    return sanitizeHtml(raw);
  }

  /* A student's scores as levels: points work becomes its level on the
     grading scale (18/20 is Extending, not level 18), a + or − is counted in
     (3+ = 3.33), and excused work is left out. Same as the proficiency calc. */
  function _levelScores(/** @type {string} */ cid, /** @type {string} */ sid) {
    const tagIds = [...new Set(/** @type {ReportScore[]} */ (ReportScores.entries(cid, sid)).map(s => s.tagId))];
    return tagIds.flatMap(tagId => /** @type {ReportScore[]} */ (getTagScores(cid, sid, tagId)));
  }

  /** @type {Record<string, { prompt: string, desc: string, example: string }>} */
  const OBS_DESCRIPTORS = {
    // Learning Dispositions
    engagement: {
      prompt: 'I participate actively and stay focused on my learning',
      desc: 'Active participation and focus in learning',
      example: 'Stays on task, asks questions, contributes ideas',
    },
    curiosity: {
      prompt: 'I explore new ideas, take risks in my thinking, and connect learning to the world around me',
      desc: 'Exploring ideas, taking intellectual risks, and connecting to place',
      example: 'Asks "what if?", tries new approaches, ventures into unfamiliar territory',
    },
    selfRegulation: {
      prompt: 'I manage my time, reflect on my learning, and understand my own growth',
      desc: 'Managing time and emotions while developing reflective awareness',
      example: 'Plans ahead, reflects on what worked, recognizes own growth areas',
    },
    resilience: {
      prompt: 'I keep trying when things are difficult and learn from setbacks',
      desc: 'Persevering through challenges and adapting',
      example: "Tries again after mistakes, seeks help, doesn't give up",
    },
    // Relational & Identity
    belonging: {
      prompt: 'I feel part of our learning community and connected to the people and places around me',
      desc: 'Feeling connected to community, place, and learning environment',
      example: 'Seeks connection with teacher and classmates, feels at home in class, engages with community',
    },
    identity: {
      prompt: 'I know my strengths, explore who I am, and bring my whole self to learning',
      desc: 'Developing self-knowledge, personal identity, and awareness of gifts',
      example: 'Can name own strengths, brings personal/cultural knowledge to learning, growing self-awareness',
    },
    collaboration: {
      prompt: 'I work well with others and support my group',
      desc: 'Working effectively with others',
      example: 'Shares ideas, listens to peers, supports group goals',
    },
    respect: {
      prompt: 'I show care for my classmates and our community',
      desc: 'Showing care for others and the community',
      example: 'Kind words, active listening, inclusive behavior',
    },
    responsibility: {
      prompt: 'I think about how my actions affect others and give back to my community',
      desc: 'Recognizing consequences of actions and contributing to community',
      example: 'Shares what they learn, considers impact on others, takes on roles that help the group',
    },
  };

  /* ══════════════════════════════════════════════════════════════
   REPORT BLOCK RENDERERS — Each renders one configurable block
   ══════════════════════════════════════════════════════════════ */
  /* "Sep 2 – Nov 14, 2026": one year when both dates share it. */
  function _formatDateRange(/** @type {string | null | undefined} */ a, /** @type {string | null | undefined} */ b) {
    if (!a || !b) return '';
    const da = parseLocalDate(a);
    const db = parseLocalDate(b);
    const short = /** @type {Intl.DateTimeFormatOptions} */ ({ month: 'short', day: 'numeric' });
    const long = /** @type {Intl.DateTimeFormatOptions} */ ({ month: 'short', day: 'numeric', year: 'numeric' });
    const first = da.toLocaleDateString('en-CA', da.getFullYear() === db.getFullYear() ? short : long);
    return first + ' \u2013 ' + db.toLocaleDateString('en-CA', long);
  }

  /* The letterhead: school (when the class uses a school's preset terms),
     class and block, the student; then the report by its name, the term's
     dates, the teacher and the student number. DECISIONS.md, "Report forms" 7. */
  function renderBlockHeaderBare(
    /** @type {string} */ cid,
    /** @type {FvStudent} */ student,
    /** @type {ReportBlockCtx} */ ctx,
    /** @type {ReportBlockOptions} */ options,
  ) {
    options = options || {};
    const course = COURSES[cid];
    const period = (ctx && ctx.termLabel) || '';
    const terms = /** @type {ReportBlockTerm[]} */ (
      typeof getReportingTerms === 'function' ? getReportingTerms(cid) : []
    );
    const match =
      terms.length && typeof reportingTermsSchoolMatch === 'function' ? reportingTermsSchoolMatch(terms) : null;
    const school = options.school !== false && match && match.school ? match.school.name : '';
    const n = Number((((ctx && ctx.termId) || '').match(/^term-(\d+)$/) || [])[1]);
    const term = /** @type {ReportBlockTerm} */ (terms.find(t => Number(t.ordinal) === n) || null);
    const block = typeof courseBlockLabel === 'function' ? courseBlockLabel(course) : '';
    const teacher = (typeof getConfig === 'function' && getConfig().displayName) || '';

    const titleParts = [school, course.name, block, period].filter(Boolean);
    let dates = term && options.dates !== false ? _formatDateRange(term.starts_on, term.ends_on) : '';
    if (dates && term.label && term.label !== period) dates = esc(term.label) + ' \u00B7 ' + dates;
    const meta = /** @type {string[][]} */ (
      [
        dates ? ['Term', dates] : null,
        teacher && options.teacher !== false ? ['Teacher', esc(teacher)] : null,
        student.studentNumber && options.studentNumber !== false ? ['Student No.', esc(student.studentNumber)] : null,
      ].filter(Boolean)
    )
      .map(([k, v]) => `<span class="report-header-k">${k}</span><span>${v}</span>`)
      .join('');

    // The Student Page's code, beside the details (report-student-page.js).
    if (options.studentPage && window.ReportStudentPage.on(cid))
      return window.ReportStudentPage.header(
        titleParts.join(' \u00B7 '),
        printedStudentName(student, options.name),
        meta,
      );
    return `<div class="report-header">
    <div class="report-header-main">
      <div class="report-course-title">${esc(titleParts.join(' \u00B7 '))}</div>
      <div class="report-student-name">${esc(printedStudentName(student, options.name))}</div>
    </div>
    <div class="report-header-meta">${meta}</div>
  </div>`;
  }

  /* The line at the top of every side after the Front, so a loose sheet names its
     student: the name as the letterhead prints it, the class and block.
     options: the letterhead's ({ name }). */
  function renderContinuedLine(
    /** @type {string} */ cid,
    /** @type {FvStudent} */ student,
    /** @type {ReportBlockOptions} */ options,
  ) {
    const course = COURSES[cid] || {};
    const block = typeof courseBlockLabel === 'function' ? courseBlockLabel(course) : '';
    const parts = [printedStudentName(student, (options || {}).name), course.name, block].filter(Boolean);
    return `<div class="sheet-name-line">${esc(parts.join(' \u00B7 '))} (continued)</div>`;
  }

  /* ctx: the report ({ termId }); its reporting basis can print IE, or No
     Letter Grade for language or IEP goals, in place of the letter
     (calc.js reportingBasis). */
  function renderBlockAcademicSummaryBare(
    /** @type {string} */ cid,
    /** @type {FvStudent} */ student,
    /** @type {ReportBlockCtx} */ ctx,
  ) {
    const sections = /** @type {FvSection[]} */ (getSections(cid));
    const overall = getOverallProficiency(cid, student.id);
    const overallRound = roundLevel(overall);
    const cc = getCourseConfig(cid);
    // A Proficiency class reports its proficiency, never a % (DECISIONS,
    // "Student-facing levels are proficiencies", 2026-11-12).
    const usePercentage = (cc.reportAsPercentage && courseGradeMode(cid) !== 'proficiency') || false;
    const course = COURSES[cid];
    const isLetter = courseShowsLetterGrades(course);
    const letterData = getCourseLetterData(cid, student.id);
    const profDisplay = overall > 0 ? /** @type {Record<number, string>} */ (PROF_LABELS)[overallRound] : 'No Evidence';
    let overallDisplay, overallHeading;
    // Letter and Both classes lead with the letter and %, as Class Summary
    // does ("A (97%)"). Both also keeps the proficiency word under it.
    let profLine = '';
    if (isLetter) {
      overallHeading = 'Overall Grade';
      overallDisplay = letterData && letterData.S ? `${letterData.S} (${letterData.R}%)` : 'No Evidence';
      const basis = reportingBasis(cid, student.id, ctx && ctx.termId);
      if (basis !== 'grade') {
        overallDisplay = /** @type {Record<string, string>} */ (REPORTING_BASIS_TEXT)[basis];
        profLine = `<div class="report-overall-label" style="margin-top:6px">${esc(/** @type {Record<string, string>} */ (REPORTING_BASIS_NOTE)[basis])}</div>`;
      }
      if (course.gradingSystem === 'both') {
        profLine += `<div class="report-overall-label" style="margin-top:6px">Overall Proficiency: ${profDisplay}</div>`;
      }
    } else if (usePercentage && (overall > 0 || (letterData && letterData.R != null))) {
      overallDisplay = letterData && letterData.R != null ? letterData.R + '%' : formatLevelAs(cid, overall, 'percent');
      overallHeading = 'Overall Grade';
    } else {
      overallDisplay = profDisplay;
      overallHeading = 'Overall Proficiency';
    }
    let html = `<div class="report-overall">
    <div class="report-overall-main">
      <div class="report-overall-label">${overallHeading}</div>
      <div class="report-overall-word">${overallDisplay}</div>${profLine}
    </div>
    <div class="report-overall-sections">`;
    const _rptGrouped = /** @type {ReportGrouped} */ (getGroupedSections(cid));
    const _renderChip = (/** @type {string} */ name, /** @type {number} */ prof, /** @type {string} */ color) => {
      const sr = roundLevel(prof);
      const slabel = prof > 0 ? esc(levelText(cid, prof)) : 'No Evidence';
      const scolor =
        /** @type {Record<number, string>} */ (PROF_COLORS)[sr] ||
        /** @type {Record<number, string>} */ (PROF_COLORS)[0];
      return `<div class="report-section-chip">
      <div class="report-section-chip-name" style="color:${cssColor(color)}">${esc(name)}</div>
      <div class="report-section-chip-value" data-prof="${sr}" style="color:${scolor}">${prof > 0 ? levelDots(sr) : ''}${slabel}</div>
    </div>`;
    };
    if (_rptGrouped.groups.some(gi => gi.sections.length > 0)) {
      // One chip per group (averaged) + one per ungrouped section
      _rptGrouped.groups.forEach(gi => {
        if (gi.sections.length === 0) return;
        const gp = getGroupProficiency(cid, student.id, gi.group.id);
        html += _renderChip(gi.group.name, gp, gi.group.color);
      });
      _rptGrouped.ungrouped.forEach(sec => {
        const sp = getSectionProficiency(cid, student.id, sec.id);
        html += _renderChip(sec.shortName || sec.name, sp, sec.color);
      });
    } else {
      sections.forEach(sec => {
        const sp = getSectionProficiency(cid, student.id, sec.id);
        html += _renderChip(sec.shortName || sec.name, sp, sec.color);
      });
    }
    html += `</div></div>`;
    return html;
  }

  // renderBlockNarrative removed — teacher-narrative block now handles all narrative output

  /* ── Learning Dispositions ────────────────────────────────────────
     The six work habits the teacher rated in the Term Questionnaire
     (term_rating.habits, DECISIONS 14), as how often: Rarely · Sometimes ·
     Usually · Consistently. Not Seen and unrated habits are left off (Only
     Rated off lists the unrated with a dash); a student with none rated
     prints no block. Three columns at Row width, one at Side by Side. No
     dots, no bars; Developing only means proficiency. */
  function renderBlockLearnerDimensionsBare(
    /** @type {string} */ cid,
    /** @type {FvStudent} */ student,
    /** @type {ReportBlockCtx} */ ctx,
    /** @type {ReportBlockOptions} */ options,
  ) {
    options = options || {};
    const half = options.size === 'half';
    const termId = ctx && ctx.termId;
    const rating = getStudentTermRating(cid, student.id, termId);
    const habits = (rating && rating.habits) || {};
    const bank = window.CommentBank;
    // Rarely to Consistently (the bank's scale ends in Not Seen).
    const scale = /** @type {string[]} */ (bank.SCALE.slice(0, 4));
    /** @param {ReportHabit} h */
    const rated = h => habits[h.key] >= 1 && habits[h.key] <= 4;
    // The student rates every habit beside the teacher's, on paper.
    const mine = options.student === true;
    if (!bank.HABITS.some(rated) && !mine) return '';
    const list = bank.HABITS.filter(
      h => rated(h) || mine || (options.rated === false && habits[h.key] !== bank.NOT_SEEN),
    );
    const desc = options.desc !== false;
    const first = esc(displayNameFirst(student));
    const bubbles = mine
      ? scale.map(() => '<td class="report-habit-o"><span class="report-bubble"></span></td>').join('')
      : '';
    const rows = list
      .map(
        h =>
          `<tr><td class="report-habit-k"><span class="report-habit-name">${esc(h.name)}</span>${desc && h.desc ? `<span class="report-habit-desc">${esc(h.desc)}</span>` : ''}</td><td class="report-habit-t report-disp-word" data-level="${rated(h) ? habits[h.key] : 0}">${esc(rated(h) ? scale[habits[h.key] - 1] : '—')}</td>${bubbles}</tr>`,
      )
      .join('');
    const head = `<thead>${mine ? `<tr class="report-habit-over"><th></th><th></th><th colspan="${scale.length}">${first}’s Own Rating</th></tr>` : ''}<tr><th>Work Habit</th><th class="report-habit-t">Teacher</th>${mine ? scale.map(w => `<th class="report-habit-o">${esc(w)}</th>`).join('') : ''}</tr></thead>`;
    // What the four words mean, for a family reading them for the first time.
    const key =
      options.scale !== false
        ? `<div class="report-habit-key"><b>Consistently</b> almost always, without reminders · <b>Usually</b> most of the time · <b>Sometimes</b> now and then, often with a reminder · <b>Rarely</b> seldom so far</div>`
        : '';
    return `<div class="report-block-box report-learner-profile${half ? ' report-disp-half' : ''}${mine ? ' report-habits-mine' : ''}">
    <div class="report-prof-head report-disp-head"><div class="report-block-title">Learning Dispositions</div><div class="report-prof-meta">From my observation in class</div></div>
    <div class="report-habit-intro">How often ${first} showed each habit this term.${mine ? ` ${first}: fill in one circle per row for how often you think you do it.` : ''}</div>
    <table class="report-ct report-habits-tbl">${head}<tbody>${rows}</tbody></table>
    ${key}
  </div>`;
  }

  /* The Teacher Comment box around already-safe HTML. The sheet engine
     measures one line of it to size the room the form reserves. */
  function renderCommentBox(/** @type {string} */ contentHtml) {
    let html = `<div class="report-block-box report-comment-box" style="page-break-inside:avoid">`;
    html += `<div class="report-block-title">Teacher Comment</div>`;
    html += `<div class="report-comment-text" style="font-size:0.88rem;color:var(--text);line-height:1.6;padding:4px 0">${contentHtml}</div>`;
    html += `</div>`;
    return html;
  }

  // A comment saved by the old editor is HTML until it is next edited; the
  // questionnaire saves plain text, a paragraph per line.
  const HTML_COMMENT = /<\/?(p|div|br|ul|ol|li|b|i|u|strong|em|span)\b[^>]*>/i;

  /* A term comment as it goes home: the Teacher Comment on Progress
     Reports and phone reports all print it through this. A
     comment saved before Nov 2 may say [date] in its Deadline sentence: it
     never prints. The sentence is left out until a deadline is picked, then
     says the date; a saved date that has passed or falls after the school
     year counts as none. An approved comment is printed as approved. */
  /** @returns {string} */
  function printableComment(
    /** @type {string} */ cid,
    /** @type {ReportTermRating | null | undefined} */ rating,
    /** @type {string | null | undefined} */ narrative,
  ) {
    narrative = String(narrative == null ? '' : narrative);
    if (HTML_COMMENT.test(narrative) || (rating && rating.approvedAt)) return narrative;
    if (typeof CommentBank === 'undefined' || !CommentBank.withDeadline) return narrative;
    const iso = rating && rating.ieDeadline;
    const ok = !iso || !CommentBank.deadlineOk || CommentBank.deadlineOk(cid, iso);
    return CommentBank.withDeadline(narrative, /** @type {string} */ (iso), ok);
  }

  function renderBlockTeacherNarrativeBare(
    /** @type {string} */ cid,
    /** @type {FvStudent} */ student,
    /** @type {ReportBlockCtx} */ ctx,
  ) {
    const termId = ctx && ctx.termId;
    // ctx.narrativeOverride is the questionnaire's unsaved draft, so the
    // editor can say how the comment will sit on the form while it is typed.
    /** @type {string | null | undefined} */
    let narrative;
    const rating = getStudentTermRating(cid, student.id, termId);
    if (ctx && ctx.narrativeOverride != null) narrative = ctx.narrativeOverride;
    else narrative = rating && rating.narrative;
    if (!narrative || !String(narrative).trim()) return '';
    const isHtml = HTML_COMMENT.test(String(narrative));
    narrative = printableComment(cid, rating, narrative);
    const content = isHtml
      ? sanitizeNarrativeHtml(narrative.trim())
      : narrative
          .trim()
          .split(/\n+/)
          .map(p => p.trim())
          .filter(Boolean)
          .map(p => `<p>${esc(p)}</p>`)
          .join('');
    return renderCommentBox(content);
  }

  /* ── Curricular Competencies table ──────────────────────────────
     One row per competency (grouped when the class groups them), the level
     as dots and a word that follows the class's grading setting, and how
     many assessments the level rests on. A fixed block: its rows come from
     the learning map, so its height is the same for every student. */
  /* A competency's level as the class's grading setting shows it: dots and
     the word, the letter, or both with the %. Nothing computes a grade
     here; calc.js does (formatLevel). */
  function _levelHtml(/** @type {string} */ cid, /** @type {number} */ sp) {
    const r = roundLevel(sp);
    const mode = courseGradeMode(cid);
    if (!(sp > 0)) return '<span class="report-ct-none">No evidence yet</span>';
    if (mode === 'proficiency') return levelDots(r) + esc(/** @type {Record<number, string>} */ (PROF_LABELS)[r] || '');
    if (mode === 'letter') return levelDots(r) + esc(formatLevel(cid, sp));
    return (
      levelDots(r) +
      esc(/** @type {Record<number, string>} */ (PROF_LABELS)[r] || '') +
      ' <span class="report-ct-pct">' +
      esc(formatLevel(cid, sp).split(' \u00B7 ').pop()) +
      '</span>'
    );
  }

  /* The class's competencies in report order: grouped sections first, then
     the ungrouped, else every section. */
  function _reportSections(/** @type {string} */ cid) {
    const grouped = /** @type {ReportGrouped} */ (getGroupedSections(cid));
    if (grouped.groups.some(g => g.sections.length)) {
      const out = /** @type {FvSection[]} */ ([]);
      grouped.groups.forEach(g => g.sections.forEach(sec => out.push(sec)));
      grouped.ungrouped.forEach(sec => out.push(sec));
      return out;
    }
    return /** @type {FvSection[]} */ (getSections(cid));
  }

  function renderBlockCompetencyTableBare(
    /** @type {string} */ cid,
    /** @type {FvStudent} */ student,
    /** @type {ReportBlockCtx} */ ctx,
    /** @type {ReportBlockOptions} */ options,
  ) {
    options = options || {};
    const showEvidence = options.evidence !== false;
    const hideEmpty = options.noEvidence === 'hide';
    const titles = /** @type {Record<string, string | undefined>} */ ({});
    if (options.assignments)
      /** @type {FvAssessment[]} */ (getAssignedAssessments(cid)).forEach(a => (titles[a.id] = a.title));
    const cols = showEvidence ? 3 : 2;
    const grouped = /** @type {ReportGrouped} */ (getGroupedSections(cid));
    /**
     * @param {FvSection} sec
     */
    const row = sec => {
      const sp = getSectionProficiency(cid, student.id, sec.id);
      const r = roundLevel(sp);
      const ids = new Set();
      (sec.tags || []).forEach(tag => {
        /** @type {ReportScore[]} */ (getTagScores(cid, student.id, tag.id)).forEach(sc => {
          if (sc.score > 0) ids.add(sc.assessmentId);
        });
      });
      if (!(sp > 0) && hideEmpty) return '';
      const level = _levelHtml(cid, sp);
      let notes = '';
      if (options.ican) {
        const icans = (sec.tags || [])
          .map(t => (t.i_can_statements || [])[0])
          .filter(Boolean)
          .slice(0, 3);
        if (icans.length) notes += `<div class="report-ct-note">${icans.map(esc).join(' \u00B7 ')}</div>`;
      }
      if (options.assignments && ids.size) {
        const names = Array.from(ids)
          .map(id => titles[id])
          .filter(Boolean);
        const shown = names.slice(0, 4).map(esc).join(', ');
        notes += `<div class="report-ct-note">${shown}${names.length > 4 ? ` and ${names.length - 4} more` : ''}</div>`;
      }
      return `<tr><td class="report-ct-name">${esc(sec.shortName || sec.name)}${notes}</td><td class="report-ct-level" data-prof="${sp > 0 ? r : 0}">${level}</td>${showEvidence ? `<td class="report-ct-evidence">${ids.size}</td>` : ''}</tr>`;
    };
    let rows = '';
    if (grouped.groups.some(g => g.sections.length)) {
      grouped.groups.forEach(g => {
        if (!g.sections.length) return;
        rows += `<tr class="report-ct-group"><td colspan="${cols}">${esc(g.group.name)}</td></tr>`;
        g.sections.forEach(sec => (rows += row(sec)));
      });
      grouped.ungrouped.forEach(sec => (rows += row(sec)));
    } else {
      /** @type {FvSection[]} */ (getSections(cid)).forEach(sec => (rows += row(sec)));
    }
    if (!rows) return '';
    return `<div class="report-block-box report-competency-table">
    <div class="report-block-title">Curricular Competencies</div>
    <table class="report-ct"><thead><tr><th>Competency</th><th>Level</th>${showEvidence ? '<th class="report-ct-evidence">Evidence</th>' : ''}</tr></thead><tbody>${rows}</tbody></table>
    <div class="report-ct-legend">${levelDots(1)}Emerging &nbsp; ${levelDots(2)}Developing &nbsp; ${levelDots(3)}Proficient &nbsp; ${levelDots(4)}Extending</div>
  </div>`;
  }

  function renderBlockObservationsBare(/** @type {string} */ cid, /** @type {FvStudent} */ student) {
    // Private (Concern, Note) observations never print.
    const quickObs = getStudentQuickObs(cid, student.id).filter(ob => !isPrivateObservation(ob));
    const recentObs = quickObs.slice(0, 5);
    if (recentObs.length === 0) return '';
    let html = `<div class="report-learner-profile">`;
    html += `<div class="report-learner-title">Observation Evidence</div>`;
    html += `<div class="report-obs-notes">`;
    recentObs.forEach(ob => {
      const dimPills = /** @type {string[]} */ (ob.dims || [])
        .map(d => {
          const info = resolveTag(d);
          return `<span style="display:inline-flex;align-items:center;gap:3px;font-size:0.62rem;padding:1px 6px;border-radius:8px;background:var(--overlay-hover);color:var(--text-2);margin-left:4px;"><span style="width:5px;height:5px;border-radius:50%;background:${info.color};display:inline-block;"></span>${esc(info.label)}</span>`;
        })
        .join('');
      const assignPill = ob.assignmentContext
        ? `<span style="font-size:0.55rem;font-weight:600;color:var(--link);background:rgba(0,122,255,0.08);padding:1px 6px;border-radius:8px;margin-right:4px">${esc(ob.assignmentContext.assessmentTitle)}</span>`
        : '';
      html += `<div class="report-obs-note">${assignPill}${esc(ob.text)}${dimPills}
      <div class="report-obs-note-date">${formatDate(ob.created || ob.date)}</div>
    </div>`;
    });
    html += `</div></div>`;
    return html;
  }

  function renderBlockSectionOutcomesBare(/** @type {string} */ cid, /** @type {FvStudent} */ student) {
    const sections = /** @type {FvSection[]} */ (getSections(cid));
    const assessments = /** @type {FvAssessment[]} */ (getAssignedAssessments(cid));
    const allScores = /** @type {ReportScore[]} */ (ReportScores.entries(cid, student.id));
    let html = `<div class="report-block-box">
    <div class="report-block-title">Learning Outcomes</div>
    <div style="font-size:0.62rem;color:var(--text-3);margin:-2px 0 6px">Competency levels: ${esc(describeCalcMethod(cid))}</div>`;
    sections.forEach(sec => {
      const secProf = getSectionProficiency(cid, student.id, sec.id);
      const sr = roundLevel(secProf);
      // Only an override that applies to this report (dated by its end).
      const secOverride = sectionOverrideInView(cid, student.id, sec.id);
      // A competency the teacher set by hand reads the teacher's level on
      // every row under it, never a calculated one beside it (Colin,
      // 2026-11-12: "they only see the proficiency, because teachers may
      // override it"). A Letter class prints as before.
      const letterClass = courseGradeMode(cid) === 'letter';
      const handSet = secOverride && !letterClass;
      html += `<div class="report-outcome-section" style="page-break-inside:avoid">
      <div class="report-outcome-section-header" style="display:flex;align-items:center;justify-content:space-between">
        <span>${esc(sec.shortName || sec.name)}</span>`;
      if (secProf > 0) {
        html += `<span data-prof="${sr}" style="font-size:0.68rem;font-weight:600;color:${/** @type {Record<number, string>} */ (PROF_COLORS)[sr]}">${esc(levelText(cid, secProf))}</span>`;
      }
      html += `</div>`;
      if (secOverride && letterClass) {
        // The level the scores give now, worked out here rather than taken
        // from the server.
        const calculated = getSectionProficiencyRaw(cid, student.id, sec.id);
        html += `<div style="font-size:0.62rem;color:var(--text-3);font-style:italic;margin:2px 0 6px;padding-left:2px">Teacher override (calculated: ${esc([formatLevel(cid, calculated), levelWord(cid, calculated)].filter(Boolean).join(' '))}): ${esc(secOverride.reason)}</div>`;
      }
      sec.tags.forEach(tag => {
        const prof = handSet ? secProf : getTagProficiency(cid, student.id, tag.id);
        const r = roundLevel(prof);
        const color =
          /** @type {Record<number, string>} */ (PROF_COLORS)[r] ||
          /** @type {Record<number, string>} */ (PROF_COLORS)[0];
        const tint =
          /** @type {Record<number, string>} */ (PROF_TINT)[r] || /** @type {Record<number, string>} */ (PROF_TINT)[0];
        const label = prof > 0 ? esc(levelText(cid, prof)) : 'Not yet assessed';
        // By whole proficiency in a Proficiency class: the bar's length
        // shows no figure behind the word.
        const barPct = studentLevelBarPercent(cid, prof);
        // Gather per-tag assessment evidence. getTagScores turns points into
        // a level (18/20 is Extending, not level 18) and leaves out excused work.
        // The pieces are named in the order they count in (calc.js
        // inCountingOrder), never where their entries are stored: a returned
        // grade cleared since sits at the end of the returned grades, and
        // must not move its piece to the end of the line (ROADMAP 1.9).
        const tagScores = inCountingOrder(
          cid,
          /** @type {ReportScore[]} */ (getTagScores(cid, student.id, tag.id)).filter(s => s.score > 0),
        );
        const evidenceMap = /** @type {Record<string, number[]>} */ ({});
        const pieceOrder = /** @type {string[]} */ ([]);
        tagScores.forEach(s => {
          if (!evidenceMap[s.assessmentId]) {
            evidenceMap[s.assessmentId] = [];
            pieceOrder.push(s.assessmentId);
          }
          evidenceMap[s.assessmentId].push(s.score);
        });
        const evidence = /** @type {{ title: string, r: number, label: string }[]} */ (
          pieceOrder
            .map(aId => {
              const a = assessments.find(x => x.id === aId);
              if (!a) return null;
              const avg = evidenceMap[aId].reduce((s, x) => s + x, 0) / evidenceMap[aId].length;
              const ar = roundLevel(avg);
              return { title: a.title, r: ar, label: /** @type {Record<number, string>} */ (PROF_LABELS)[ar] || '?' };
            })
            .filter(Boolean)
        );
        html += `<div class="report-outcome-row">
        <div class="report-outcome-info">
          <div class="report-outcome-label">${esc(tag.label || tag.text)}</div>`;
        // Evidence: assignment names with proficiency in brackets — displayed as a wrapping block
        if (evidence.length > 0) {
          const evStr = evidence
            .map(
              e =>
                `<span class="report-outcome-ev" data-prof="${e.r}" style="color:${/** @type {Record<number, string>} */ (PROF_COLORS)[e.r] || 'var(--text-3)'}">${esc(e.title)}\u2009<span style="font-weight:600">[${e.label[0]}]</span></span>`,
            )
            .join('<span style="color:var(--text-3);margin:0 3px">·</span>');
          html += `<div class="report-outcome-evidence">${evStr}</div>`;
        }
        if (tag.text && tag.text !== tag.label) {
          html += `<div class="report-outcome-statement">${esc(tag.text)}</div>`;
        }
        // Render I Can statements as student-facing language
        if (tag.i_can_statements && tag.i_can_statements.length > 0) {
          html += `<ul class="report-ican-list">`;
          tag.i_can_statements.forEach(stmt => {
            html += `<li class="report-ican-item">${esc(stmt)}</li>`;
          });
          html += `</ul>`;
        }
        html += `</div>
        <div class="report-outcome-status">
          <div class="report-outcome-bar"><div class="report-outcome-bar-fill" data-prof-bg="${r}" style="width:${barPct}%;background:${color}"></div></div>
          <span class="report-outcome-pill report-level-pill" data-prof="${r}" data-prof-bg="${r}" style="background:${prof > 0 ? tint : 'var(--overlay-hover)'};color:${prof > 0 ? color : 'var(--text-3)'}">${prof > 0 ? levelDots(r) : ''}${label}</span>
        </div>
      </div>`;
      });
      html += `</div>`;
    });
    html += `</div>`;
    return html;
  }

  /* ── The Focus Area ─────────────────────────────────────────────
     One competency per student, used by Next Steps, Ways to Support at
     Home and Progress in One Area: the one picked in the Term
     Questionnaire (rating.focusSectionId) when there is one, else the one
     whose level changed most since the last report (or the start of this
     term), ties to the lowest now. Returns { sec, name, then, now } or
     null without evidence. */
  function _areaRows(/** @type {string} */ cid, /** @type {FvStudent} */ student, /** @type {ReportBlockCtx} */ ctx) {
    const sid = student.id;
    const sections = _reportSections(cid);
    const last = _lastReportLevels(cid, sid, sections);
    return sections
      .map((sec, i) => {
        const now = getSectionProficiency(cid, sid, sec.id);
        // The last report's level when it had one for this competency, else
        // the start of this term (a competency first assessed this term).
        const fromLast = !!last && last.levels[i] > 0;
        const then = fromLast ? last.levels[i] : _startLevel(cid, sid, sec);
        return {
          sec,
          name: _competencyLabel(sec),
          then: then > 0 ? then : 0,
          now,
          thenLabel: fromLast ? last.label : 'Start of Term',
        };
      })
      .filter(r => r.now > 0);
  }
  /**
   * @param {string} cid
   * @param {FvStudent} student
   * @param {ReportBlockCtx} ctx
   * @param {string} [which]
   * @returns {ReportAreaRow | null}
   */
  function focusAreaBare(cid, student, ctx, which) {
    const rows = _areaRows(cid, student, ctx);
    if (!rows.length) return null;
    const termId = ctx && ctx.termId;
    const rating = typeof getStudentTermRating === 'function' ? getStudentTermRating(cid, student.id, termId) : null;
    const picked = rating && rating.focusSectionId ? rows.find(r => r.sec.id === rating.focusSectionId) : null;
    if ((!which || which === 'focus') && picked) return Object.assign({ picked: true }, picked);
    const sorted = rows.slice();
    if (which === 'highest') sorted.sort((a, b) => b.now - a.now);
    else if (which === 'lowest') sorted.sort((a, b) => a.now - b.now);
    else {
      // The biggest change, then the lowest now. by says which picked it,
      // so a block never calls a change of 0.0 the biggest (step 4 group 3
      // #63).
      /**
       * @param {ReportAreaRow} r
       */
      const change = r => (r.then > 0 ? Math.abs(_tenths(r.now) - _tenths(r.then)) : -1);
      sorted.sort((a, b) => change(b) - change(a) || a.now - b.now);
      return Object.assign({ by: change(sorted[0]) > 0 ? 'change' : 'lowest' }, sorted[0]);
    }
    return sorted[0];
  }
  /* A section's scored work, in date order: [{ a, d, score }], the highest
     mark per assessment. Each mark is the competency's on the piece, as the
     gradebook shows it: rubric criteria that disagree give the lowest
     (Colin, 2026-11-03). Progress in One Area and Next Steps read it. Pieces with the same date are in the order the
     grades count them in (calc.js samePieceDateOrder: the one made later is
     later), so "Latest" here is the piece the grade treats as latest. */
  function _sectionWork(/** @type {string} */ cid, /** @type {string} */ sid, /** @type {FvSection} */ sec) {
    const byId = /** @type {Record<string, FvAssessment>} */ ({});
    /** @type {FvAssessment[]} */ (getAssignedAssessments(cid)).forEach(a => (byId[a.id] = a));
    const best = /** @type {Record<string, number>} */ ({});
    (sec.tags || []).forEach(tag => {
      // One mark per piece of work on each competency (tagMarksByAssessment).
      /** @type {ReportScore[]} */ (tagMarksByAssessment(cid, sid, tag.id)).forEach(sc => {
        if (!(sc.score > 0) || !byId[sc.assessmentId]) return;
        if (!best[sc.assessmentId] || sc.score > best[sc.assessmentId]) best[sc.assessmentId] = sc.score;
      });
    });
    return Object.keys(best)
      .map(id => ({
        a: byId[id],
        d: typeof _assessmentDate === 'function' ? _assessmentDate(byId[id]) : byId[id].date || '',
        score: best[id],
      }))
      .sort((x, y) => (x.d || '').localeCompare(y.d || '') || samePieceDateOrder(cid, x.a.id, y.a.id));
  }
  /* "Chemical Reactions Lab, Oct 12 · Proficient +" */
  /* A mark as a student reads it (calc.js studentMarkText): the level with
     its + or −, "Proficient +"; "Proficient + · 83%" for Both; "83%" for a
     letter class. Never a figure out of 4 (DECISIONS, "Student-facing
     levels are proficiencies", 2026-11-12). `own`: the piece's own %
     (_ownPercent), printed in place of the % its level counts as. */
  function _mark(
    /** @type {string} */ cid,
    /** @type {number} */ v,
    /** @type {boolean | undefined} */ word,
    /** @type {string | null | undefined} */ own,
  ) {
    if (!(v > 0)) return '\u2014';
    const pct = own || formatLevelAs(cid, v, 'percent');
    return studentMarkText(cid, v, pct);
  }
  /* Points and Complete/Incomplete work's own %, points earned out of
     possible (calc.js), as Generate prints it (#565): its level is only a
     band of that %, so the % its level counts as is not what it earned.
     null for other work. */
  function _ownPct(
    /** @type {string} */ cid,
    /** @type {string} */ sid,
    /** @type {FvAssessment | null | undefined} */ a,
  ) {
    if (!a || !isPointsScored(a)) return null;
    const pc = getAssessmentGroupPercentage(cid, sid, [a]);
    return pc && pc.pct != null ? pc.pct : null;
  }
  function _ownPercent(
    /** @type {string} */ cid,
    /** @type {string} */ sid,
    /** @type {FvAssessment | null | undefined} */ a,
  ) {
    const pct = _ownPct(cid, sid, a);
    return pct == null ? null : formatPointsPercent(pct, 100);
  }
  /* One piece's mark: w is { a, score }, or a whole piece (_wholeWork)
     with the text it prints. */
  /**
   * @param {string} cid
   * @param {string} sid
   * @param {ReportWork} w
   * @param {boolean} [word]
   */
  function _workMark(cid, sid, w, word) {
    if (w.text) return w.text;
    return _mark(cid, w.score, word, _ownPercent(cid, sid, w.a));
  }
  /* A piece's whole mark as Assignment Grades prints it by default
     (assessmentCellValue, _rowMarks): { a, score, ownPct, text }, or null
     for work with no level (Complete/Incomplete, Missing, Excused, DIBELS)
     (step 4 group 2 #3). */
  function _wholeWork(/** @type {string} */ cid, /** @type {string} */ sid, /** @type {FvAssessment} */ a) {
    const cv = assessmentCellValue(cid, sid, a);
    const mode = courseGradeMode(cid);
    if (cv.kind === 'points') {
      const m = _rowMarks(cid, a, cv);
      const text = mode === 'letter' ? m.percent : mode === 'both' ? m.score + ' \u00B7 ' + m.percent : m.score;
      return { a, score: cv.level, ownPct: _ownPct(cid, sid, a), text };
    }
    if (cv.kind === 'level' && cv.value > 0) {
      return { a, score: cv.value, ownPct: cv.percent, text: _mark(cid, cv.value, false, cv.percentText) };
    }
    return null;
  }
  /* Orders pieces { a, score } best first (or lowest first, best false).
     A Letter or Both class ranks them by the % it prints for them (points
     work's own %, else the % the level counts as), level as tie-break, so
     a 17/20 (85%) is above a 3+ (83%); a Proficiency class by level. */
  function _byMark(/** @type {string} */ cid, /** @type {string} */ sid, /** @type {boolean} */ best) {
    const pctOn = courseGradeMode(cid) !== 'proficiency';
    /**
     * @param {ReportWork} w
     */
    const shown = w => {
      const own = w.ownPct != null ? w.ownPct : _ownPct(cid, sid, w.a);
      return own != null ? own : levelToPercent(cid, w.score);
    };
    return (/** @type {ReportWork} */ x, /** @type {ReportWork} */ y) => {
      const [p, q] = best ? [y, x] : [x, y];
      // Whole pieces at one level (16/20 and 17/20) go by the % they earned.
      return (pctOn ? shown(p) - shown(q) : 0) || p.score - q.score || (p.text && q.text ? shown(p) - shown(q) : 0);
    };
  }
  /* The pieces a Best or Lowest line names: at the highest (or lowest)
     mark (_byMark), at most two, sharing the mark the line prints.
     Returns { list, mark } or null. */
  function _namedWork(
    /** @type {string} */ cid,
    /** @type {string} */ sid,
    /** @type {ReportWork[]} */ items,
    /** @type {boolean} */ best,
  ) {
    if (!items.length) return null;
    const byMark = _byMark(cid, sid, best);
    // At one mark: newest first, and on one date the piece made later first
    // (calc.js samePieceDateOrder, reversed). The Comment Bank names a tied
    // piece the same way (CommentBank bestOrderOf), so the comment and this
    // line do not name different pieces for one tie. Best and Lowest alike.
    const sorted = items
      .slice()
      .sort(
        (x, y) =>
          byMark(x, y) ||
          _assessmentDate(y.a).localeCompare(_assessmentDate(x.a)) ||
          samePieceDateOrder(cid, y.a.id, x.a.id),
      );
    // A piece that scored two of the tied competencies is named once, at
    // its best (or lowest) mark among them.
    const once = sorted.filter((w, i) => sorted.findIndex(x => x.a === w.a) === i);
    const mark = _workMark(cid, sid, once[0], false);
    return { list: once.filter(w => _workMark(cid, sid, w, false) === mark).slice(0, 2), mark };
  }
  /* "Chemical Reactions Lab, Oct 12 · Proficient +" */
  function _workLine(/** @type {string} */ cid, /** @type {string} */ sid, /** @type {ReportWork} */ w) {
    const when = _assessmentWhen(w.a);
    return esc(w.a.title || '') + (when ? ', ' + when : '') + ' \u00B7 ' + esc(_workMark(cid, sid, w));
  }
  function _firstICan(/** @type {FvSection} */ sec) {
    const tag = (sec.tags || []).find(t => (t.i_can_statements || []).length);
    return tag ? String(/** @type {string[]} */ (tag.i_can_statements)[0]).trim() : '';
  }

  /* ── Next Steps ───────────────────────────────────────────────────
     The Focus Area (and the next lowest competency on request): its I Can
     statement and the student's latest score on it. The student's goal
     prints in Self-Assessment and Goal, not here. */
  function renderBlockNextStepsBare(
    /** @type {string} */ cid,
    /** @type {FvStudent} */ student,
    /** @type {ReportBlockCtx} */ ctx,
    /** @type {ReportBlockOptions} */ options,
  ) {
    options = options || {};
    const half = options.size === 'half';
    const focus = focusArea(cid, student, ctx, 'focus');
    if (!focus) return '';
    const areas = [focus];
    if (options.areas === 'two') {
      const next = _areaRows(cid, student, ctx)
        .filter(r => r.sec.id !== focus.sec.id)
        .sort((a, b) => a.now - b.now)[0];
      if (next) areas.push(next);
    }
    const rows = areas
      .map(r => {
        const ican = _firstICan(r.sec);
        const work = _sectionWork(cid, student.id, r.sec);
        const latest = work[work.length - 1];
        return (
          `<div class="report-steps-k">${esc(r.name)}</div><div class="report-steps-v">${ican ? '“' + esc(ican) + '”' : 'Keep building on this competency.'}</div>` +
          (options.latest !== false && latest
            ? `<div></div><div class="report-steps-latest">Latest: ${_workLine(cid, student.id, latest)}</div>`
            : '')
        );
      })
      .join('');
    return `<div class="report-block-box report-next-steps${half ? ' report-steps-half' : ''}">
    <div class="report-block-title">Next Steps</div>
    <div class="report-steps">${rows}</div>
  </div>`;
  }

  /* ── Progress in One Area ──────────────────────────────────────────
     One competency (the Focus Area, or the lowest or highest now) as
     figures: every score this term with its date and work, the level at
     the start of the term and now with the change, the best and latest
     work, and the first I Can statement to work toward. Side by Side
     stacks the facts over the list. */
  function renderBlockProgressBare(
    /** @type {string} */ cid,
    /** @type {FvStudent} */ student,
    /** @type {ReportBlockCtx} */ ctx,
    /** @type {ReportBlockOptions} */ options,
  ) {
    options = options || {};
    const half = options.size === 'half';
    const which = options.area === 'lowest' || options.area === 'highest' ? options.area : 'focus';
    const area = focusArea(cid, student, ctx, which);
    if (!area) return '';
    const work = _sectionWork(cid, student.id, area.sec).filter(w => assessmentInTermWindow(cid, w.a));
    // Now is the competency's level as calc.js grades it (override
    // included), the year to date as of the report's end, the figure the
    // Proficiency block prints. Then is the same competency at the last
    // report, the year to date as of its end, as the Proficiency block's
    // column (_lastReportLevels); on the first report, the start of the
    // term on the same footing, each rubric criterion its own score
    // (_sectionStart): the first weeks' mean, or with too few dated scores
    // the first piece's. A start inside a later term beside a year-to-date
    // Now would compare two different spans of work. The pieces below show
    // the gradebook's mark on each (_sectionWork).
    const sinceLast = area.thenLabel && area.thenLabel !== 'Start of Term';
    const startV = sinceLast ? area.then : _startLevel(cid, student.id, area.sec);
    const nowV = area.now;
    const bests = _namedWork(cid, student.id, work, true);
    const latest = work[work.length - 1];
    const sub = (area.sec.tags || [])[0] && area.sec.tags[0].label !== area.sec.name ? area.sec.name : '';
    const why =
      which === 'lowest'
        ? 'Lowest now'
        : which === 'highest'
          ? 'Highest now'
          : area.picked
            ? 'Focus area'
            : area.by === 'lowest'
              ? 'Focus area (lowest now)'
              : 'Focus area (biggest change)';
    /**
     * @param {FvAssessment} a
     */
    const when = a => (_assessmentWhen(a) ? ', ' + _assessmentWhen(a) : '');
    const facts = [];
    if (options.startNow !== false && (startV > 0 || nowV > 0)) {
      // As a student reads them: the proficiency (with its % in a Both
      // class), or a % for a letter class; the change in words.
      /**
       * @param {number} v
       */
      const plain = v => studentLevelText(cid, v);

      facts.push([sinceLast ? esc(area.thenLabel) : 'Start of term', esc(plain(startV))]);
      facts.push([
        'Now',
        `<b>${esc(plain(nowV))}</b> <span class="report-progress-chg">(${esc(studentLevelChange(cid, startV, nowV))} ${sinceLast ? 'since ' + esc(area.thenLabel) : 'this term'})</span>`,
      ]);
    }
    if (options.best !== false && bests) {
      facts.push(['Best', bests.list.map(w => esc(w.a.title || '') + when(w.a)).join(' · ') + ' · ' + esc(bests.mark)]);
    }
    if (options.latest !== false && latest) {
      facts.push([
        'Latest',
        esc(latest.a.title || '') + when(latest.a) + ' · ' + esc(_workMark(cid, student.id, latest, false)),
      ]);
    }
    const ican = _firstICan(area.sec);
    if (options.toward !== false && ican) facts.push(['Working toward', '“' + esc(ican) + '”']);
    const factsHtml = facts.map(([k, v]) => `<span class="report-progress-k">${k}</span><span>${v}</span>`).join('');
    let list = '';
    if (options.list !== false && work.length) {
      list =
        `<div class="report-progress-list"><div class="report-progress-lh"><span>Date</span><span>Every score this term</span><span class="report-progress-n">Score</span></div>` +
        work
          .map(
            w =>
              `<div class="report-progress-li"><span class="report-progress-date">${esc(_assessmentWhen(w.a))}</span><span class="report-progress-title">${esc(w.a.title || '')}</span><span class="report-progress-n">${esc(_workMark(cid, student.id, w))}</span></div>`,
          )
          .join('') +
        '</div>';
    }
    if (!factsHtml && !list) return '';
    return `<div class="report-block-box report-progress${half ? ' report-progress-half' : ''}">
    <div class="report-prof-head"><div class="report-block-title">Progress: ${esc(area.name)}${sub ? ` <span class="report-progress-sub">· ${esc(sub)}</span>` : ''}</div><div class="report-prof-meta">${esc(why)}</div></div>
    <div class="report-progress-body">${factsHtml ? `<div class="report-progress-facts">${factsHtml}</div>` : ''}${list}</div>
  </div>`;
  }

  /* ── Proficiency ────────────────────────────────────────────────
     Each competency's level as figures: the score out of 4 at the last
     report (or the start of this term) and now, the proficiency word, the
     change, and how many assessments the level rests on; Overall on top;
     two lines of facts under the table naming the highest and lowest
     competencies now and the best and lowest work. Rows are the class's
     competencies in curriculum order (or lowest first), named by the
     competency's own label; a class with groups prints a heading per
     group and Other Competencies for the rest, or one averaged row per
     group. More than 12 rows go in two columns, a group never split. No
     dots, no colour. Replaces Overall and Competencies, the Competency
     Table and Growth Since Last Report (DECISIONS "Report forms" 13). */
  function _competencyLabel(/** @type {FvSection} */ sec) {
    const tag = (sec.tags || [])[0];
    return (tag && tag.label) || sec.name || '';
  }
  /* The assessments a section's level rests on: distinct, scored, and
     the best and lowest of them with their dates. */
  function _sectionEvidence(/** @type {string} */ cid, /** @type {string} */ sid, /** @type {FvSection} */ sec) {
    const titles = /** @type {Record<string, FvAssessment>} */ ({});
    /** @type {FvAssessment[]} */ (getAssignedAssessments(cid)).forEach(a => (titles[a.id] = a));
    const byId = /** @type {Record<string, ReportWork>} */ ({});
    (sec.tags || []).forEach(tag => {
      // The competency's mark on each piece, as the gradebook shows it.
      /** @type {ReportScore[]} */ (tagMarksByAssessment(cid, sid, tag.id)).forEach(sc => {
        if (!(sc.score > 0)) return;
        const prev = byId[sc.assessmentId];
        if (!prev || sc.score > prev.score) byId[sc.assessmentId] = { score: sc.score, a: titles[sc.assessmentId] };
      });
    });
    const list = Object.keys(byId).map(id => byId[id]);
    return { count: list.length, list };
  }
  /* A section's scores on one piece of work, each rubric criterion its own
     (calc.js getTagScores), as one level (averageLevels); 0 without any. */
  function _pieceLevel(
    /** @type {string} */ cid,
    /** @type {string} */ sid,
    /** @type {FvSection} */ sec,
    /** @type {FvAssessment} */ a,
  ) {
    const entries = /** @type {ReportScore[]} */ ([]);
    (sec.tags || []).forEach(tag =>
      /** @type {ReportScore[]} */ (getTagScores(cid, sid, tag.id)).forEach(sc => {
        if (sc.assessmentId === a.id) entries.push(sc);
      }),
    );
    return averageLevels(entries) || 0;
  }
  /* A section's level at the start of this term, from its scores in date
     order (calc.js startAndNow); null without enough dated scores. */
  function _sectionStart(/** @type {string} */ cid, /** @type {string} */ sid, /** @type {FvSection} */ sec) {
    const now = typeof getActiveTerm === 'function' ? getActiveTerm(cid) : null;
    return _pass('start|' + cid + '|' + sid + '|' + (now ? now.ordinal : '') + '|' + sec.id, () =>
      _sectionStartNow(cid, sid, sec),
    );
  }
  /* A section's Start of Term as every block prints it: _sectionStart, or
     with too few dated scores the first piece's level this term; 0 without
     any. The Proficiency table printed "—" where Progress in One Area
     printed the first piece's level (step 4 group 3 #63). */
  function _startLevel(/** @type {string} */ cid, /** @type {string} */ sid, /** @type {FvSection} */ sec) {
    const start = _sectionStart(cid, sid, sec);
    if (start != null) return start;
    const work = _sectionWork(cid, sid, sec).filter(w => assessmentInTermWindow(cid, w.a));
    return work.length ? _pieceLevel(cid, sid, sec, work[0].a) : 0;
  }
  function _sectionStartNow(/** @type {string} */ cid, /** @type {string} */ sid, /** @type {FvSection} */ sec) {
    // The start is measured inside the report's own term (the scores read
    // are the year to date as of its end; Colin, 2026-11-03).
    const dates = /** @type {Record<string, string>} */ ({});
    /** @type {FvAssessment[]} */ (getAssignedAssessments(cid)).forEach(a => {
      const d = typeof _assessmentDate === 'function' ? _assessmentDate(a) : a.date || a.dueDate || null;
      if (d && assessmentInTermWindow(cid, a)) dates[a.id] = d;
    });
    const points = /** @type {{ t: number, v: number }[]} */ ([]);
    (sec.tags || []).forEach(tag => {
      /** @type {ReportScore[]} */ (getTagScores(cid, sid, tag.id)).forEach(sc => {
        const d = dates[sc.assessmentId];
        if (!(sc.score > 0) || !d) return;
        points.push({ t: Math.round(parseLocalDate(d).getTime() / 86400000), v: sc.score });
      });
    });
    const r = startAndNow(points);
    return r ? r.start : null;
  }
  /* Every section's level at the last report: the year to date as of the
     previous reporting term's end, read through calc.js with that term in
     view and put back (Colin, 2026-11-03); null without one. Labelled by
     its report ("Report 1"). */
  /* The previous term's levels and the start-of-term levels are read by
     Proficiency and by every Focus Area block for the same student in one
     render; they are kept until the current task ends (scores can't change
     inside it). The key holds the set of scores in use, so a level read
     from returned grades is never given to a report on all work. */
  /** @type {Object<string, any> | null} */
  let _passCache = null;
  /**
   * @template T
   * @param {string} key
   * @param {() => T} make
   * @returns {T}
   */
  function _pass(key, make) {
    key = ReportScores.setInUse() + '#' + key;
    if (!_passCache) {
      _passCache = {};
      Promise.resolve().then(() => (_passCache = null));
    }
    if (!(key in _passCache)) _passCache[key] = make();
    return _passCache[key];
  }
  function _lastReportLevels(
    /** @type {string} */ cid,
    /** @type {string} */ sid,
    /** @type {FvSection[]} */ sections,
  ) {
    const now = typeof getActiveTerm === 'function' ? getActiveTerm(cid) : null;
    const key = 'last|' + cid + '|' + sid + '|' + (now ? now.ordinal : '') + '|' + sections.map(s => s.id).join(',');
    return _pass(key, () => _lastReportLevelsNow(cid, sid, sections));
  }
  /** @returns {ReportLastLevels | null} */
  function _lastReportLevelsNow(
    /** @type {string} */ cid,
    /** @type {string} */ sid,
    /** @type {FvSection[]} */ sections,
  ) {
    const now = typeof getActiveTerm === 'function' ? getActiveTerm(cid) : null;
    if (!now) return null;
    const prev = previousReportTerm(cid);
    if (!prev) return null;
    const before = /** @type {number[]} */ (
      readAsOfTerm(cid, prev.ordinal, () => sections.map(sec => getSectionProficiency(cid, sid, sec.id)))
    );
    if (!before.some(v => v > 0)) return null;
    return { label: reportName(prev), levels: before };
  }
  /* The course % (calc.js getCourseLetterData), null without one. */
  function _coursePct(/** @type {string} */ cid, /** @type {string} */ sid) {
    const lg = getCourseLetterData(cid, sid);
    return lg && lg.R != null ? lg.R : null;
  }
  /* The course grade at the last report (the year to date as of its end),
     read as _lastReportLevels reads levels: { text, pct, level }, or null
     without a previous term. */
  function _lastReportCourse(/** @type {string} */ cid, /** @type {string} */ sid) {
    const now = typeof getActiveTerm === 'function' ? getActiveTerm(cid) : null;
    if (!now) return null;
    const prev = previousReportTerm(cid);
    if (!prev) return null;
    return _pass('course|' + cid + '|' + sid + '|' + now.ordinal, () =>
      readAsOfTerm(cid, prev.ordinal, () => {
        const g = studentGradeText(cid, sid);
        return g.text ? { text: g.text, pct: _coursePct(cid, sid), level: getOverallProficiency(cid, sid) } : null;
      }),
    );
  }
  function _profWord(/** @type {number} */ v) {
    return v > 0 ? /** @type {Record<number, string>} */ (PROF_LABELS)[Math.min(4, Math.max(1, roundLevel(v)))] : '';
  }
  function _assessmentWhen(/** @type {FvAssessment | null | undefined} */ a) {
    const d = a && (typeof _assessmentDate === 'function' ? _assessmentDate(a) : a.date || a.dueDate);
    if (!d) return '';
    const dt = parseLocalDate(d);
    return dt.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });
  }

  function renderBlockProficiencyBare(
    /** @type {string} */ cid,
    /** @type {FvStudent} */ student,
    /** @type {ReportBlockCtx} */ ctx,
    /** @type {ReportBlockOptions} */ options,
  ) {
    options = options || {};
    const sid = student.id;
    const half = options.size === 'half';
    const showScore = options.score !== false;
    const autoWord = showDefaults(cid).word;
    const showWord = (options.word === 'auto' || options.word == null ? autoWord : options.word !== false) && !half;
    const showChange = options.change !== false;
    const showAssessed = options.assessed !== false;
    // Family wording (One Report): the count is Pieces of Work, and the two
    // facts are the strongest competency and the next focus.
    const family = options.family === true;
    const assessedHead = family ? ['Pieces of Work', 'Work'] : ['Assessed', 'Ev.'];
    const hideEmpty = options.noEvidence === 'hide';
    const lowestFirst = options.order === 'lowest';
    const mode = courseGradeMode(cid);
    const grouped = /** @type {ReportGrouped} */ (getGroupedSections(cid));
    const hasGroups = grouped.groups.some(g => g.sections.length);
    const sections = _reportSections(cid);
    if (!sections.length) return '';

    // Then and now, per section. After the first report the comparison is
    // always the last report's year-to-date level, Start of Term or not: a
    // start inside this term beside a year-to-date Now would compare two
    // spans of work (2026-11-03). Start of Term is the first report's.
    const last = _lastReportLevels(cid, sid, sections);
    const thenLabel = last ? last.label : 'Start of Term';
    const nowLabel = 'Now';
    const rowsBySection = /** @type {Record<string, ReportProfRow>} */ ({});
    sections.forEach((sec, i) => {
      const now = getSectionProficiency(cid, sid, sec.id);
      const then = last ? last.levels[i] : _startLevel(cid, sid, sec);
      const ev = _sectionEvidence(cid, sid, sec);
      rowsBySection[sec.id] = { sec, name: _competencyLabel(sec), then: then > 0 ? then : 0, now, ev };
    });
    const live = sections.map(sec => rowsBySection[sec.id]).filter(r => r.now > 0 || !hideEmpty);
    if (!live.length) return '';

    // A letter class: the % with the word where it is on. A Proficiency
    // class: the proficiency, never a figure out of 4, whatever a saved form
    // says for Score (DECISIONS, "Student-facing levels are proficiencies",
    // 2026-11-12); a Both class adds the % with Score on.
    /**
     * @param {number} v
     */
    const fig = v => {
      if (!(v > 0)) return '<span class="report-ct-none">—</span>';
      if (mode !== 'letter') return esc(mode === 'both' && showScore ? studentLevelText(cid, v) : levelWord(cid, v));
      const num = formatLevel(cid, v);
      const parts = [];
      if (showScore) parts.push(esc(num));
      if (showWord) parts.push(esc(_profWord(v)));
      if (!parts.length) parts.push(esc(num));
      return parts.join(' ');
    };
    const change = (/** @type {number} */ a, /** @type {number} */ b) => studentLevelChange(cid, a, b);
    const colCount = 2 + (showChange ? 1 : 0) + (showAssessed ? 1 : 0) + 1;
    const head = (/** @type {string} */ nameLabel, /** @type {boolean} */ short) =>
      `<tr><th>${nameLabel}</th><th class="report-prof-n">${esc(short ? thenLabel.replace(/^(Term|Start of Term)$/, m => (m === 'Start of Term' ? 'Start' : m)) : thenLabel)}</th><th class="report-prof-n">${nowLabel}</th>${showChange ? '<th class="report-prof-n">Change</th>' : ''}${showAssessed ? `<th class="report-prof-n">${assessedHead[short ? 1 : 0]}</th>` : ''}</tr>`;
    /**
     * @param {string} name
     * @param {number} then
     * @param {number} now
     * @param {number} n
     * @param {string} [cls]
     * @param {number} [count]
     */
    const tr = (name, then, now, n, cls, count) =>
      `<tr${cls ? ` class="${cls}"` : ''}><td class="report-ct-name">${esc(name)}${count ? `<span class="report-prof-count"> · ${count} competenc${count === 1 ? 'y' : 'ies'}</span>` : ''}</td><td class="report-prof-n">${fig(then)}</td><td class="report-prof-n">${fig(now)}</td>${showChange ? `<td class="report-prof-n">${esc(change(then, now))}</td>` : ''}${showAssessed ? `<td class="report-prof-n report-prof-ev">${n}</td>` : ''}</tr>`;
    /**
     * @param {string} name
     */
    const headRow = name => `<tr class="report-ct-group"><td colspan="${colCount}">${esc(name)}</td></tr>`;
    // Lowest First goes by what is printed: the figure in a Letter class,
    // the proficiency in a Proficiency or Both class, ties in curriculum
    // order, so the order never shows a figure behind a word.
    /**
     * @param {ReportProfRow} r
     */
    const shownNow = r => (r.now > 0 ? (mode === 'letter' ? r.now : roundLevel(r.now)) : 9);
    /**
     * @param {ReportProfRow[]} list
     */
    const sortRows = list => (lowestFirst ? list.slice().sort((a, b) => shownNow(a) - shownNow(b)) : list);
    const avg = (/** @type {ReportProfRow[]} */ list, /** @type {'then' | 'now'} */ k) => {
      const v = list.map(r => r[k]).filter(x => x > 0);
      return v.length ? v.reduce((t, x) => t + x, 0) / v.length : 0;
    };

    // Overall: the class's roll-up now, and then from the same rows.
    const overallNow = getOverallProficiency(cid, sid);
    // Then rolls up through competency groups as Now does.
    const overallThen = rollUpSectionLevels(cid, sec => {
      const r = rowsBySection[sec.id];
      return r && live.indexOf(r) >= 0 ? r.then : 0;
    });
    // Assessed: each assessment once, however many competencies it scored.
    /**
     * @param {ReportProfRow[]} rs
     */
    const assessedOnce = rs => {
      const ids = new Set();
      rs.forEach(r => r.ev.list.forEach(w => ids.add(w.a || w)));
      return ids.size;
    };
    // A Letter or Both class's Overall is the course grade, as the Back's
    // Course Grade prints it (studentGradeSummary), so a report has one
    // overall figure; then is the course grade at the last report (step 4
    // group 2 #2). A Proficiency class rolls its competencies up.
    let overallRow = '';
    if (options.overall !== false && mode === 'proficiency') {
      overallRow = tr('Overall', overallThen, overallNow, assessedOnce(live), 'report-prof-overall');
    } else if (options.overall !== false) {
      const termId = ctx && ctx.termId;
      // A Both class's course grade leads with its proficiency
      // (studentGradeText: "Proficient · B 82%"), so the word is in it.
      const nowG = { text: studentGradeText(cid, sid, termId).text, pct: _coursePct(cid, sid), level: overallNow };
      const thenG = last ? _lastReportCourse(cid, sid) : null;
      /**
       * @param {{ text?: string } | null} g
       */
      const cell = g => (g && g.text ? esc(g.text) : '<span class="report-ct-none">—</span>');
      let ch = '\u2014';
      if (thenG && mode === 'both') ch = studentLevelChange(cid, thenG.level, nowG.level);
      else if (thenG && thenG.pct != null && nowG.pct != null) {
        const d = Math.round((nowG.pct - thenG.pct) * 10) / 10;
        ch = (d > 0 ? '+' : d < 0 ? '\u2212' : '') + Math.abs(d) + '%';
      }
      overallRow = `<tr class="report-prof-overall"><td class="report-ct-name">Overall</td><td class="report-prof-n">${cell(thenG)}</td><td class="report-prof-n">${cell(nowG)}</td>${showChange ? `<td class="report-prof-n">${esc(ch)}</td>` : ''}${showAssessed ? `<td class="report-prof-n report-prof-ev">${assessedOnce(live)}</td>` : ''}</tr>`;
    }

    // The rows: blocks that never split across columns. A folder prints as
    // one row (its competencies averaged, as calc.js does) or as its
    // competencies under its name. Rows (options.rows): As Graded ('auto',
    // the default) prints a folder as one row where the grade counts it as
    // one (folderCountsAsOne); Each Folder ('group') every folder; Each
    // Competency ('each') none. Competencies in no folder print one by one.
    const blocks = [];
    const printed = /** @type {ReportProfRow[]} */ ([]);
    const rowsMode = options.rows === 'group' || options.rows === 'each' ? options.rows : 'auto';
    /**
     * @param {ReportGroup} g
     */
    const asOne = g =>
      rowsMode === 'group' ||
      (rowsMode === 'auto' && (typeof folderCountsAsOne !== 'function' || folderCountsAsOne(cid, g.group)));
    // A folder's work: each assessment once, at its best score in the folder.
    /**
     * @param {ReportProfRow[]} rs
     */
    const folderEvidence = rs => {
      const byA = new Map();
      rs.forEach(r =>
        r.ev.list.forEach(w => {
          const prev = byA.get(w.a || w);
          if (!prev || w.score > prev.score) byA.set(w.a || w, w);
        }),
      );
      const list = Array.from(byA.values());
      return { count: list.length, list };
    };
    let folderRowsOnly = hasGroups;
    if (hasGroups) {
      const loose = grouped.ungrouped.map(sec => rowsBySection[sec.id]).filter(r => live.indexOf(r) >= 0);
      let run = /** @type {ReportProfRow[]} */ ([]);
      const flush = () => {
        if (run.length)
          blocks.push(sortRows(run).map(r => tr(r.name, r.then, r.now, r.ev.count, 'report-prof-group', r.count)));
        run = [];
      };
      grouped.groups.forEach(g => {
        const rs = g.sections.map(sec => rowsBySection[sec.id]).filter(r => live.indexOf(r) >= 0);
        if (!rs.length) return;
        if (asOne(g)) {
          const row = {
            name: g.group.name,
            then: avg(rs, 'then'),
            now: getGroupProficiency(cid, sid, g.group.id),
            ev: folderEvidence(rs),
            count: rs.length,
          };
          run.push(row);
          printed.push(row);
        } else {
          flush();
          folderRowsOnly = false;
          blocks.push([headRow(g.group.name)].concat(sortRows(rs).map(r => tr(r.name, r.then, r.now, r.ev.count))));
          rs.forEach(r => printed.push(r));
        }
      });
      flush();
      if (loose.length) {
        folderRowsOnly = false;
        blocks.push(
          [headRow('Other Competencies')].concat(sortRows(loose).map(r => tr(r.name, r.then, r.now, r.ev.count))),
        );
        loose.forEach(r => printed.push(r));
      }
    } else {
      blocks.push(sortRows(live).map(r => tr(r.name, r.then, r.now, r.ev.count)));
      live.forEach(r => printed.push(r));
    }
    const byGroup = hasGroups && folderRowsOnly;
    const total = blocks.reduce((t, b) => t + b.length, 0);
    const twoCols = !half && !byGroup && total > 12;
    const nameLabel = byGroup ? 'Group' : 'Competency';
    let body;
    if (twoCols) {
      let left = /** @type {string[]} */ ([]);
      let right = /** @type {string[]} */ ([]);
      if (blocks.length === 1) {
        const cut = Math.ceil(blocks[0].length / 2);
        left = blocks[0].slice(0, cut);
        right = blocks[0].slice(cut);
      } else {
        let acc = 0;
        blocks.forEach(b => {
          if (!right.length && acc + b.length / 2 <= total / 2) {
            left = left.concat(b);
            acc += b.length;
          } else right = right.concat(b);
        });
      }
      /**
       * @param {string[]} rows
       */
      const table = rows =>
        `<table class="report-ct report-prof"><thead>${head(nameLabel, true)}</thead><tbody>${rows.join('')}</tbody></table>`;
      body =
        (overallRow
          ? `<table class="report-ct report-prof report-prof-top"><tbody>${overallRow}</tbody></table>`
          : '') + `<div class="report-prof-cols">${table(left)}${table(right)}</div>`;
    } else {
      body = `<table class="report-ct report-prof"><thead>${head(nameLabel, half)}</thead><tbody>${overallRow}${blocks.map(b => b.join('')).join('')}</tbody></table>`;
    }

    // The facts: the highest and lowest competencies now, and the best and
    // lowest work in them.
    let facts = '';
    if (options.facts !== false) {
      const ranked = printed
        .filter(r => r.now > 0)
        .slice()
        .sort((a, b) => b.now - a.now);
      if (ranked.length) {
        // Ties are the competencies that print the same: the same figure in
        // a Letter class, the same proficiency in a Proficiency or Both
        // class, named in report order (DECISIONS, "Student-facing levels
        // are proficiencies", 2026-11-12).
        const same = (/** @type {number} */ x, /** @type {number} */ y) =>
          mode === 'letter' ? printedLevel(x) === printedLevel(y) : roundLevel(x) === roundLevel(y);
        const ties = (/** @type {ReportProfRow[]} */ list, /** @type {ReportProfRow} */ pick) =>
          list
            .filter(r => same(r.now, pick.now))
            .sort((x, y) => (mode === 'letter' ? 0 : printed.indexOf(x) - printed.indexOf(y)))
            .slice(0, 3);
        /**
         * @param {ReportProfRow[]} list
         */
        const names = list =>
          list
            .map(r => r.name)
            .join(', ')
            .replace(/, ([^,]*)$/, list.length > 2 ? ', and $1' : ' and $1');
        // A piece named as best work is not named again as lowest work
        // (step 4 group 2 #2): a rubric can put one piece at the top of one
        // competency and the bottom of another.
        const namedBest = new Set();
        // Each piece prints its whole mark, as Assignment Grades does, not
        // its mark on one competency, so one piece shows one score on the
        // report; work with no level is left out (step 4 group 2 #3).
        const whole = new Map();
        /**
         * @param {FvAssessment} a
         */
        const wholeOf = a => {
          if (!whole.has(a)) whole.set(a, _wholeWork(cid, sid, a));
          return whole.get(a);
        };
        const work = (/** @type {ReportProfRow[]} */ list, /** @type {boolean} */ best) => {
          const items = /** @type {ReportWork[]} */ ([]);
          list.forEach(r =>
            r.ev.list.forEach(w => {
              const piece = w.a && (best || !namedBest.has(w.a)) && wholeOf(w.a);
              if (piece) items.push(piece);
            }),
          );
          const top = _namedWork(cid, sid, items, best);
          if (!top) return '';
          if (best) top.list.forEach(w => namedBest.add(w.a));
          const named = top.list
            .map(w => esc(w.a.title) + (_assessmentWhen(w.a) ? ' (' + _assessmentWhen(w.a) + ')' : ''))
            .join(' and ');
          return ` ${best ? 'Best' : 'Lowest'} work: ${named}, ${esc(top.mark)}.`;
        };
        const hi = ties(ranked, ranked[0]);
        const lo = ties(ranked.slice().reverse(), ranked[ranked.length - 1]);
        // Highest Now and Lowest Now print together or not at all: only when
        // the highest and lowest competencies print differently (two or more
        // with a level, not all the same proficiency). With every competency
        // at one word, "highest" would name a figure the report does not
        // print (Colin, 2026-11-12: "go with your recommendations on all
        // four"). A Letter class keeps Highest Now always, as before.
        const differ = ranked.length > 1 && !same(lo[0].now, hi[0].now);
        if (differ || mode === 'letter') {
          facts += `<div class="report-prof-fact"><b>${family ? 'Strongest now:' : 'Highest now:'}</b> ${esc(names(hi))} ${esc(studentLevelText(cid, hi[0].now))}.${work(hi, true)}</div>`;
        }
        if (differ) {
          facts += `<div class="report-prof-fact"><b>${family ? 'Next focus:' : 'Lowest now:'}</b> ${esc(names(lo))} ${esc(studentLevelText(cid, lo[0].now))}.${work(lo, false)}</div>`;
        }
      }
    }
    const course = COURSES[cid] || {};
    const meta = (half ? '' : 'Curricular Competencies · ') + esc(course.name || '');
    return `<div class="report-block-box report-proficiency${half ? ' report-prof-half' : ''}">
    <div class="report-prof-head"><div class="report-block-title">Proficiency</div><div class="report-prof-meta">${meta}</div></div>
    ${body}${facts ? `<div class="report-prof-facts">${facts}</div>` : ''}
  </div>`;
  }

  /* The BC Proficiency Scale: report-legend.js draws it. */
  function renderBlockLegendBare(/** @type {ReportBlockOptions | undefined} */ options, /** @type {string} */ cid) {
    return window.ReportLegend.html(options, cid);
  }

  /* ── Reworded questions (One Report) ─────────────────────────────
     The two reflections and the response slip print fixed wording unless
     options.wording gives the class's own. A field left out prints
     today's text. wordingOf(blockId) gives today's wording in the same
     shape, so a block drawn with wordingOf(id) is the block drawn with
     none, character for character. The shapes:
       student-reflection-learning: { title, intro, scale: [..],
         items: [{ label, prompt, group } | 'label'], open: [..] }
         An item's prompt prints under its label; consecutive items with
         the same group print under that group's name; a plain string is a
         label with no prompt and no group.
       student-reflection-habits: { title, intro, scale: [..], items: [..],
         checkHead, checks: [..], open: [..] }
       parent-response: { title, intro, fields: [..], checks: [..], open: [..] }
         fields are the labelled lines (Signature, Date, …), two to a row;
         open the write-in headings, each with its box.
     In intro, {name} prints the student's first name and {teacher} the
     teacher's name. A teacher's text is escaped; today's own text prints
     as it always has (it is the file's own, and escaping it would change
     an & or an apostrophe in today's output). */
  const _LEARNING_GROUPS = () =>
    /** @type {[string, string[]][]} */ ([
      ['Learning Dispositions', LEARNING_DIMS],
      ['Relational & Identity', RELATIONAL_DIMS],
    ]);
  /** @type {Record<string, () => ReportWording>} */
  const WORDING = {
    'student-reflection-learning': () => ({
      title: 'How I See Myself as a Learner',
      intro: '{name}, rate yourself honestly on each learning disposition. Fill in one circle per row.',
      scale: ['Rarely', 'Sometimes', 'Usually', 'Consistently'],
      items: _LEARNING_GROUPS().flatMap(([group, dims]) =>
        dims.map(dim => ({
          label: /** @type {Record<string, string>} */ (OBS_LABELS)[dim],
          prompt: OBS_DESCRIPTORS[dim].prompt,
          group,
        })),
      ),
      open: ['My biggest strength as a learner:', 'One thing I want to work on:', 'What helps me learn best:'],
    }),
    'student-reflection-habits': () => ({
      title: 'My Classroom Habits & Responsibilities',
      intro: '{name}, think honestly about your habits this term. Fill in one circle per row.',
      scale: ['Needs Work', 'Getting There', 'Good', 'Great'],
      items: [
        'I arrive to class on time',
        'I come prepared with materials',
        'I participate in class discussions',
        'I hand in assignments on time',
        'When I miss class, I check in and catch up',
        'I am respectful to classmates and teachers',
        'I manage distractions (phone, talking, etc.)',
        'I put my best effort into my work',
      ],
      checkHead: 'This term, I…',
      checks: [
        'Missed more than 3 classes',
        'Was late more than 3 times',
        'Had missing assignments',
        'Asked for help when I needed it',
        'Used feedback to improve my work',
        'Set a goal and worked toward it',
      ],
      open: ["One habit I'm proud of:", 'One habit I want to improve:'],
    }),
    'parent-response': () => ({
      title: 'Parent / Guardian Response',
      intro: 'Please review this report with your child and return this section to the school.',
      fields: ['Signature', 'Date', 'Phone', 'Email'],
      checks: [
        'I have reviewed this report with my child',
        'I would like to schedule a meeting with the teacher',
        "I have questions about my child's progress",
      ],
      open: ['Comments or Questions'],
    }),
  };
  /** Today's wording for a block, fresh each call; null for a block without wording. */
  function wordingOf(/** @type {string} */ blockId) {
    return WORDING[blockId] ? WORDING[blockId]() : null;
  }
  // Every string of today's wording: these print as they always have.
  /** @type {Set<string> | null} */
  let _ownText = null;
  function _say(/** @type {string} */ s) {
    if (!_ownText) {
      _ownText = new Set();
      /**
       * @param {unknown} v
       */
      const add = v => {
        if (typeof v === 'string') /** @type {Set<string>} */ (_ownText).add(v);
        else if (Array.isArray(v)) v.forEach(add);
        else if (v && typeof v === 'object')
          Object.keys(v).forEach(k => add(/** @type {Record<string, unknown>} */ (v)[k]));
      };
      Object.keys(WORDING).forEach(id => add(WORDING[id]()));
    }
    s = s == null ? '' : String(s);
    return _ownText.has(s) ? s : esc(s);
  }
  /* The block's wording: options.wording over today's, field by field. */
  function _wording(/** @type {string} */ blockId, /** @type {ReportBlockOptions} */ options) {
    const own = WORDING[blockId]();
    const w = (options && options.wording) || {};
    Object.keys(own).forEach(k => {
      if (w[k] == null) return;
      if (Array.isArray(own[k])) {
        if (Array.isArray(w[k])) own[k] = w[k];
      } else own[k] = w[k];
    });
    return own;
  }
  function _intro(/** @type {string} */ text, /** @type {FvStudent} */ student) {
    const teacher = (typeof getConfig === 'function' && getConfig().displayName) || '';
    return _say(text)
      .replace(/\{name\}/g, function () {
        return esc(displayNameFirst(student));
      })
      .replace(/\{teacher\}/g, function () {
        return esc(teacher);
      });
  }

  /* ── Parent / Guardian Response ── drawn by report-response.js, with
     the class's wording and this file's way of printing it. */
  function renderBlockParentResponseBare(
    /** @type {string} */ cid,
    /** @type {FvStudent} */ student,
    /** @type {ReportBlockOptions} */ options,
  ) {
    return ReportResponse.html(cid, student, options, {
      wording: _wording('parent-response', options),
      say: _say,
      intro: _intro,
      today: WORDING['parent-response']().intro,
    });
  }

  /* ── Student Self-Reflections ──
     Printed forms the student fills in by hand, laid out like the rest of
     the report: a table with a circle per row under each word of the
     scale, then each question with ruled lines to write on
     (options.writeLines a question, 3 unless the part says). Each line is
     an element with a bottom border, not a background pattern: Chrome's
     print engine dropped most of the pattern's one-pixel stripes, and the
     lines did not print (Colin, 2026-11-25). One table, so
     a long form is cut between its rows; the questions print with its last
     rows. */
  function _writeLines(/** @type {ReportBlockOptions} */ options) {
    const n = Number(options && options.writeLines);
    return n >= 1 && n <= 8 ? Math.round(n) : 3;
  }
  function _openHtml(/** @type {string[]} */ list, /** @type {ReportBlockOptions} */ options) {
    if (!list.length) return '';
    const lines = _writeLines(options);
    return `<div class="report-reflect-write">${list
      .map(
        (o, i) =>
          `<div class="report-reflect-q" data-wrow="open.${i}"><div class="report-reflect-q-label" data-wt="open.${i}">${_say(o)}</div><div class="report-write-lines" style="height:${lines * 26}px">${'<div class="report-line"></div>'.repeat(lines)}</div></div>`,
      )
      .join('')}</div>`;
  }
  function _scaleHead(/** @type {string[]} */ scale, /** @type {string} */ first) {
    return `<thead><tr><th>${first}</th>${scale.map((s, i) => `<th class="report-habit-o" data-wt="scale.${i}">${_say(s)}</th>`).join('')}</tr></thead>`;
  }
  function _bubbleCells(/** @type {string[]} */ scale) {
    return scale.map(() => '<td class="report-habit-o"><span class="report-bubble"></span></td>').join('');
  }

  /* The instructions, with the words as typed kept beside them (data-wraw)
     so One Report's page can edit {name} rather than the name. */
  function _introHtml(/** @type {string} */ text, /** @type {FvStudent} */ student) {
    return `<div class="report-habit-intro" data-wt="intro" data-wraw="${esc(text == null ? '' : String(text))}">${_intro(text, student)}</div>`;
  }
  /* The rated rows, a heading row where the heading changes. Each row says
     which wording it prints (data-wrow, data-wt, data-whead) for One
     Report's page to edit; the attributes print as nothing. A heading kept
     with no statement under it yet (a blank statement) prints alone. */
  function _ratedRows(/** @type {Array<string | ReportWordingItem>} */ items, /** @type {string[]} */ scale) {
    let rows = '';
    /** @type {string | null} */
    let group = null;
    items.forEach((it, i) => {
      const item = typeof it === 'string' ? { label: it } : it || {};
      const g = item.group == null ? '' : String(item.group);
      if (g !== group && g)
        rows += `<tr class="report-ct-group" data-whead="${i}"><td colspan="${scale.length + 1}" data-wt="head.${i}">${_say(g)}</td></tr>`;
      group = g;
      const label = item.label == null ? '' : String(item.label);
      if (!label.trim()) return;
      const prompt = item.prompt == null ? '' : String(item.prompt);
      rows += `<tr data-wrow="items.${i}"><td class="report-habit-k"><span class="report-habit-name" data-wt="items.${i}.label">${_say(label)}</span>${prompt ? `<span class="report-habit-desc" data-wt="items.${i}.prompt">${_say(prompt)}</span>` : ''}</td>${_bubbleCells(scale)}</tr>`;
    });
    return rows;
  }

  /* ── Student Self-Reflection: My Learning ── */
  function renderBlockStudentReflectionLearningBare(
    /** @type {string} */ cid,
    /** @type {FvStudent} */ student,
    /** @type {ReportBlockOptions} */ options,
  ) {
    const w = _wording('student-reflection-learning', options);
    const scale = w.scale;
    const rows = _ratedRows(w.items, scale);
    return `<div class="report-block-box report-reflect">
    <div class="report-block-title">${_say(w.title)}</div>
    ${_introHtml(w.intro, student)}
    <table class="report-ct report-reflect-tbl">${_scaleHead(scale, '')}<tbody>${rows}</tbody></table>
    ${_openHtml(w.open, options)}
  </div>`;
  }

  /* ── Student Self-Reflection: My Habits ── */
  function renderBlockStudentReflectionHabitsBare(
    /** @type {string} */ cid,
    /** @type {FvStudent} */ student,
    /** @type {ReportBlockOptions} */ options,
  ) {
    const w = _wording('student-reflection-habits', options);
    const scale = w.scale;
    const rows = _ratedRows(w.items, scale);
    const checks = w.checks.length
      ? `<div class="report-reflect-checks"><div class="report-reflect-q-label" data-wt="checkHead">${_say(w.checkHead)}</div><div class="report-habits-checks">${
          /** @type {string[]} */ (w.checks)
            .map(
              (c, i) =>
                `<div class="report-parent-check" data-wrow="checks.${i}"><span class="report-parent-checkbox"></span> <span data-wt="checks.${i}">${_say(c)}</span></div>`,
            )
            .join('')
        }</div></div>`
      : '';
    return `<div class="report-block-box report-reflect">
    <div class="report-block-title">${_say(w.title)}</div>
    ${_introHtml(w.intro, student)}
    <table class="report-ct report-reflect-tbl">${_scaleHead(scale, '')}<tbody>${rows}</tbody></table>
    ${checks}${_openHtml(w.open, options)}
  </div>`;
  }

  /* ── Section Proficiency Bar Chart (horizontal bars) ── */
  function renderBlockSectionChartBare(/** @type {string} */ cid, /** @type {FvStudent} */ student) {
    const sections = /** @type {FvSection[]} */ (getSections(cid));
    const assessments = /** @type {FvAssessment[]} */ (getAssignedAssessments(cid));
    const levelScores = _levelScores(cid, student.id);
    let html = `<div class="report-block-box report-section-chart">
    <div class="report-block-title">Section Proficiency Breakdown</div>`;

    sections.forEach((sec, si) => {
      const secProf = getSectionProficiency(cid, student.id, sec.id);
      const sr = roundLevel(secProf);
      const secLabel = secProf > 0 ? esc(levelText(cid, secProf)) : 'No Evidence';

      // Tag-level breakdown. A competency the teacher set by hand reads the
      // teacher's level on each row (DECISIONS, "Student-facing levels are
      // proficiencies", 2026-11-12); a Letter class prints as before.
      const handSet = courseGradeMode(cid) !== 'letter' && !!sectionOverrideInView(cid, student.id, sec.id);
      const tagData = sec.tags.map(tag => {
        const prof = handSet ? secProf : getTagProficiency(cid, student.id, tag.id);
        const r = roundLevel(prof);
        return { tag, prof, r };
      });
      const assessed = tagData.filter(t => t.prof > 0);
      const strengths = assessed.filter(t => t.r >= 3).sort((a, b) => b.prof - a.prof);
      const growth = assessed.filter(t => t.r <= 2).sort((a, b) => a.prof - b.prof);
      const notYet = tagData.filter(t => t.prof === 0);

      // Assessments that touched this section + student performance
      const secTagIds = new Set(sec.tags.map(t => t.id));
      const secScores = levelScores.filter(s => secTagIds.has(s.tagId) && s.score > 0);
      const touchedAssessIds = new Set(secScores.map(s => s.assessmentId));
      const touchedAssess = assessments.filter(a => touchedAssessIds.has(a.id));
      // Per-assessment avg for this section's tags
      const assessPerf = /** @type {{ title: string, avg: number, r: number }[]} */ (
        touchedAssess
          .map(a => {
            const aScores = secScores.filter(s => s.assessmentId === a.id);
            if (aScores.length === 0) return null;
            const avg = aScores.reduce((s, x) => s + x.score, 0) / aScores.length;
            return { title: a.title, avg, r: roundLevel(avg) };
          })
          .filter(Boolean)
      ).sort((a, b) => b.avg - a.avg);
      // Missing: assessments with tags in this section labelled Missing.
      const missingAssess = assessments.filter(
        a =>
          (a.tagIds || []).some(tid => secTagIds.has(tid)) &&
          ReportScores.getAssignmentStatus(cid, student.id, a.id) === 'NS',
      );

      // 4-dot proficiency indicator
      let dots = '';
      for (let i = 1; i <= 4; i++) {
        const filled = secProf > 0 && i <= sr;
        dots += `<span style="display:inline-block;width:10px;height:10px;border-radius:50%;border:1.5px solid ${secProf > 0 ? 'var(--text)' : 'var(--border)'};${filled ? 'background:var(--text);' : ''}margin-right:3px"></span>`;
      }

      html += `<div style="${si > 0 ? 'margin-top:12px;padding-top:10px;border-top:1.5px solid var(--border);' : ''}page-break-inside:avoid">`;
      // Header row
      html += `<div style="display:flex;align-items:center;gap:10px;margin-bottom:5px">
      <div style="font-size:0.88rem;font-weight:700;color:var(--text);flex:1">${esc(sec.shortName || sec.name)}</div>
      <div style="display:flex;align-items:center;gap:2px">${dots}</div>
      <div style="font-size:0.82rem;font-weight:700;color:var(--text)">${secLabel}</div>
      <div style="font-size:0.64rem;color:var(--text-3);font-weight:500">${assessed.length}/${tagData.length} outcomes</div>
    </div>`;

      // 3-column layout: strengths | growth | assessments
      html += `<div style="display:flex;gap:14px;font-size:0.76rem;line-height:1.55">`;

      // Col 1: Strengths
      html += `<div style="flex:1;min-width:0">`;
      html += `<div style="font-weight:700;font-size:0.6rem;color:var(--text-2);margin-bottom:2px">Strengths</div>`;
      if (strengths.length > 0) {
        strengths.forEach(t => {
          html += `<div style="display:flex;align-items:baseline;gap:4px;color:var(--text)">
          <span style="font-size:0.64rem;font-weight:600;color:var(--text-3);flex-shrink:0">${(PROF_LABELS[/** @type {ProfLevel} */ (t.r)] || '?')[0]}</span>
          <span>${esc(t.tag.label)}</span>
        </div>`;
        });
      } else {
        html += `<div style="color:var(--text-3);font-style:italic;font-size:0.72rem">None yet</div>`;
      }
      html += `</div>`;

      // Col 2: Growth
      html += `<div style="flex:1;min-width:0">`;
      html += `<div style="font-weight:700;font-size:0.6rem;color:var(--text-2);margin-bottom:2px">Areas for Growth</div>`;
      if (growth.length > 0) {
        growth.forEach(t => {
          html += `<div style="display:flex;align-items:baseline;gap:4px;color:var(--text)">
          <span style="font-size:0.64rem;font-weight:600;color:var(--text-3);flex-shrink:0">${(PROF_LABELS[/** @type {ProfLevel} */ (t.r)] || '?')[0]}</span>
          <span>${esc(t.tag.label)}</span>
        </div>`;
        });
      } else if (assessed.length > 0) {
        html += `<div style="color:var(--text-3);font-style:italic;font-size:0.72rem">All at/above proficient</div>`;
      }
      if (notYet.length > 0) {
        html += `<div style="font-size:0.66rem;color:var(--text-3);margin-top:2px;font-style:italic">${notYet.length} not yet assessed</div>`;
      }
      html += `</div>`;

      // Col 3: Assessments & Evidence
      html += `<div style="flex:1;min-width:0">`;
      html += `<div style="font-weight:700;font-size:0.6rem;color:var(--text-2);margin-bottom:2px">Assessments</div>`;
      if (assessPerf.length > 0) {
        // Three assessments per competency; the rest are counted. With the
        // flat learning map the same titles repeat under every competency.
        assessPerf.slice(0, 3).forEach(a => {
          html += `<div style="display:flex;align-items:baseline;gap:4px;color:var(--text)">
          <span style="font-size:0.64rem;font-weight:600;color:var(--text-3);flex-shrink:0">${(PROF_LABELS[/** @type {ProfLevel} */ (a.r)] || '?')[0]}</span>
          <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(a.title)}</span>
        </div>`;
        });
        if (assessPerf.length > 3) {
          html += `<div style="font-size:0.64rem;color:var(--text-3);font-style:italic">+${assessPerf.length - 3} more</div>`;
        }
      } else {
        html += `<div style="color:var(--text-3);font-style:italic;font-size:0.72rem">No evidence yet</div>`;
      }
      if (missingAssess.length > 0) {
        html += `<div class="report-missing-title" style="font-size:0.64rem;color:var(--score-1);font-weight:600;margin-top:3px">Missing:</div>`;
        missingAssess.slice(0, 3).forEach(a => {
          html += `<div style="font-size:0.68rem;color:var(--text-2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">· ${esc(a.title)}</div>`;
        });
        if (missingAssess.length > 3) {
          html += `<div style="font-size:0.64rem;color:var(--text-3);font-style:italic">+${missingAssess.length - 3} more</div>`;
        }
      }
      html += `</div>`;

      html += `</div>`; // close 3-col
      html += `</div>`; // close section
    });

    html += `</div>`;
    return html;
  }

  /* ── Score Distribution & Assignment Highlights ── */
  function renderBlockScoreDistributionBare(/** @type {string} */ cid, /** @type {FvStudent} */ student) {
    const allScores = /** @type {ReportScore[]} */ (ReportScores.entries(cid, student.id));
    const assessments = /** @type {FvAssessment[]} */ (getAssignedAssessments(cid));
    const scored = _levelScores(cid, student.id).filter(s => s.score > 0);
    if (scored.length === 0) return '';

    // Count by proficiency level
    const counts = /** @type {Record<number, number>} */ ({ 1: 0, 2: 0, 3: 0, 4: 0 });
    scored.forEach(s => {
      const level = roundLevel(s.score);
      if (level >= 1 && level <= 4) counts[level]++;
    });
    const total = scored.length;
    const rawColors = /** @type {Record<number, string>} */ ({
      1: 'var(--score-1)',
      2: 'var(--score-2)',
      3: 'var(--score-3)',
      4: 'var(--score-4)',
    });

    // Build donut chart SVG
    const cx = 50,
      cy = 50,
      r = 40,
      inner = 24;
    const circ = 2 * Math.PI * r;
    let offset = 0;
    let arcs = '';
    levelOrderFor(cid).forEach(level => {
      if (counts[level] === 0) return;
      const pct = counts[level] / total;
      const dash = circ * pct;
      const gap = circ - dash;
      arcs += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${rawColors[level]}" stroke-width="14"
      data-prof-stroke="${level}" stroke-dasharray="${dash} ${gap}" stroke-dashoffset="${-offset}" transform="rotate(-90 ${cx} ${cy})"/>`;
      offset += dash;
    });

    // Per-assessment averages for top/bottom
    const assessAvgs = /** @type {{ title: string, avg: number, r: number, type?: string, id: string }[]} */ (
      assessments
        .map(a => {
          const aScores = scored.filter(s => s.assessmentId === a.id);
          if (aScores.length === 0) return null;
          let avg = aScores.reduce((s, x) => s + x.score, 0) / aScores.length;
          // Rubric work counts each criterion once, at its weight.
          const rawScores = allScores.filter(s => s.assessmentId === a.id && s.score > 0);
          const rubricAvg = getRubricAssessmentScore(cid, a, rawScores);
          if (rubricAvg != null) avg = rubricAvg;
          return { title: a.title, avg, r: roundLevel(avg), type: a.type, id: a.id };
        })
        .filter(Boolean)
    );
    const sorted = [...assessAvgs].sort((a, b) => b.avg - a.avg);
    const top = sorted.filter(a => a.r >= 3).slice(0, 3);
    const bottom = sorted
      .filter(a => a.r <= 2)
      .reverse()
      .slice(0, 3);

    // Missing assignments: work labelled Missing.
    const missing = assessments.filter(a => ReportScores.getAssignmentStatus(cid, student.id, a.id) === 'NS');

    // Proficient+ percentage for circle gauge
    const profPlus = counts[3] + counts[4];
    const profPct = total > 0 ? Math.round((profPlus / total) * 100) : 0;
    const gaugeR = 40,
      gaugeCirc = 2 * Math.PI * gaugeR;
    const gaugeDash = gaugeCirc * (profPct / 100);

    let html = `<div class="report-block-box" style="page-break-inside:avoid">
    <div class="report-block-title">Score Distribution & Highlights</div>
    <div style="display:flex;gap:16px;padding:4px 0">`;

    // LEFT HALF: donut + bars
    html += `<div style="flex:1;min-width:0">
    <div style="display:flex;align-items:center;gap:14px;margin-bottom:8px">
      <svg width="100" height="100" viewBox="0 0 100 100" style="flex-shrink:0">
        ${arcs}
        <circle cx="${cx}" cy="${cy}" r="${inner}" fill="var(--surface)"/>
        <text x="${cx}" y="${cy - 3}" text-anchor="middle" style="font-size:16px;font-weight:800;fill:var(--text)">${total}</text>
        <text x="${cx}" y="${cy + 8}" text-anchor="middle" style="font-size:6.5px;fill:var(--text-3);">scores</text>
      </svg>
      <div style="display:flex;flex-direction:column;gap:4px;flex:1">`;
    levelOrderFor(cid).forEach(level => {
      const pct = total > 0 ? Math.round((counts[level] / total) * 100) : 0;
      html += `<div style="display:flex;align-items:center;gap:6px">
      <span data-prof-bg="${level}" style="width:7px;height:7px;border-radius:50%;background:${rawColors[level]};flex-shrink:0"></span>
      <span style="font-size:0.68rem;font-weight:600;color:var(--text);width:65px">${/** @type {Record<number, string>} */ (PROF_LABELS)[level]}</span>
      <div style="flex:1;height:8px;background:var(--overlay-hover);border-radius:3px;overflow:hidden">
        <div data-prof-bg="${level}" style="height:100%;width:${pct}%;background:${rawColors[level]};border-radius:3px"></div>
      </div>
      <span style="font-size:0.62rem;color:var(--text-2);width:32px;text-align:right">${counts[level]}</span>
    </div>`;
    });
    html += `</div></div>`;

    // Top assignments
    if (top.length > 0) {
      html += `<div style="font-weight:700;font-size:0.56rem;color:var(--text-2);margin:6px 0 3px">Top Assignments</div>`;
      top.forEach(a => {
        html += `<div style="display:flex;align-items:center;gap:6px;font-size:0.72rem;line-height:1.6">
        <span data-prof="${a.r}" style="font-weight:600;color:${/** @type {Record<number, string>} */ (PROF_COLORS)[a.r]};font-size:0.64rem;width:14px;flex-shrink:0">${(PROF_LABELS[/** @type {ProfLevel} */ (a.r)] || '?')[0]}</span>
        <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(a.title)}</span>
      </div>`;
      });
    }
    // Bottom assignments
    if (bottom.length > 0) {
      html += `<div style="font-weight:700;font-size:0.56rem;color:var(--text-2);margin:6px 0 3px">Needs Improvement</div>`;
      bottom.forEach(a => {
        html += `<div style="display:flex;align-items:center;gap:6px;font-size:0.72rem;line-height:1.6">
        <span data-prof="${a.r}" style="font-weight:600;color:${/** @type {Record<number, string>} */ (PROF_COLORS)[a.r]};font-size:0.64rem;width:14px;flex-shrink:0">${(PROF_LABELS[/** @type {ProfLevel} */ (a.r)] || '?')[0]}</span>
        <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(a.title)}</span>
      </div>`;
      });
    }
    html += `</div>`;

    // RIGHT HALF: proficient gauge + missing assignments + late policy
    html += `<div style="flex:1;min-width:0;display:flex;flex-direction:column">`;
    // Top row: gauge left, late policy note right
    html += `<div style="display:flex;align-items:flex-start;gap:14px;margin-bottom:10px">`;
    // Gauge — left aligned
    html += `<div style="flex-shrink:0">
    <svg width="90" height="90" viewBox="0 0 100 100">
      <circle cx="50" cy="50" r="${gaugeR}" fill="none" stroke="var(--divider-subtle)" stroke-width="8"/>
      <circle cx="50" cy="50" r="${gaugeR}" fill="none" stroke="var(--text)" stroke-width="8"
        stroke-dasharray="${gaugeDash} ${gaugeCirc - gaugeDash}" stroke-dashoffset="${gaugeCirc * 0.25}"
        stroke-linecap="round"/>
      <text x="50" y="46" text-anchor="middle" style="font-size:22px;font-weight:800;fill:var(--text)">${profPct}%</text>
      <text x="50" y="60" text-anchor="middle" style="font-size:6px;fill:var(--text-3);">at or above</text>
      <text x="50" y="68" text-anchor="middle" style="font-size:6px;fill:var(--text-3);">proficient</text>
    </svg>
  </div>`;
    // Late policy note: the class's saved policy, the one value Copy grading
    // setup and the server keep.
    const latePolicy = (COURSES[cid] && COURSES[cid].lateWorkPolicy) || '';
    html += `<div style="flex:1;min-width:0;padding-top:6px">
    <div style="font-size:0.68rem;font-weight:700;color:var(--text-2);margin-bottom:4px">Late Work Policy</div>
    <div contenteditable="true" data-action="latePolicyEdit" style="font-size:0.68rem;color:${latePolicy ? 'var(--text-2)' : 'var(--text-3)'};line-height:1.45;font-style:${latePolicy ? 'normal' : 'italic'};outline:none;min-height:1.4em"
    >${latePolicy ? esc(latePolicy) : 'No late work policy set'}</div>
  </div>`;
    html += `</div>`;

    // Missing assignments — 2-column grid
    if (missing.length > 0) {
      html += `<div style="padding-top:8px;border-top:1px solid var(--border)">
      <div class="report-missing-title" style="font-weight:700;font-size:0.56rem;color:var(--score-1);margin-bottom:4px">Missing Assignments (${missing.length})</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:2px 16px">`;
      missing.forEach(a => {
        html += `<div style="font-size:0.68rem;color:var(--text);line-height:1.6;display:flex;align-items:baseline;gap:4px;min-width:0">
        <span style="color:var(--text-3);font-size:0.56rem;flex-shrink:0;font-weight:600">${esc(getAssessmentCategoryName(cid, a))}</span>
        <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(a.title)}</span>
      </div>`;
      });
      html += `</div></div>`;
    } else {
      html += `<div style="padding-top:8px;border-top:1px solid var(--border)">
      <div class="report-no-missing" style="font-size:0.72rem;color:var(--score-3);font-weight:600">✓ No missing assignments</div>
    </div>`;
    }
    html += `</div>`;

    html += `</div></div>`;
    return html;
  }

  /* Which marks a class shows by default: the percent outside a
     Proficiency class, the proficiency word outside a Letter class. */
  function showDefaults(/** @type {string} */ cid) {
    const mode = courseGradeMode(cid);
    return { percent: mode !== 'proficiency', word: mode !== 'letter' };
  }
  /* The marks for one row: { score, percent, word } as strings ('' when
     there is none). cv: calc.js assessmentCellValue. level: the mark on
     one competency instead of the whole assessment, for student sid;
     points work keeps its own % (_ownPercent). A whole piece prints the %
     its category counts it as (cv.percentText). As the Assessments list
     prints them (DECISIONS, "Student-facing levels are proficiencies",
     Assignment Grades, 2026-11-12): work with no mark yet is blank, no
     dash; points read "7 / 10"; and in a Proficiency or Both class points
     carry no proficiency word, which was only the band the points fall
     in. A Letter class keeps the word beside points when Word is on. */
  /**
   * @param {string} cid
   * @param {FvAssessment} a
   * @param {CalcCell} cv
   * @param {number | null} [level]
   * @param {string} [sid]
   */
  function _rowMarks(cid, a, cv, level, sid) {
    if (level != null) {
      if (!(level > 0)) return { score: '', percent: '', word: '' };
      const own = _ownPercent(cid, /** @type {string} */ (sid), a);
      if (courseGradeMode(cid) !== 'letter')
        return _levelMarks(cid, level, own || formatLevelAs(cid, level, 'percent'));
      return {
        score: levelFigure(level) + ' / 4',
        percent: own || formatLevelAs(cid, level, 'percent'),
        word: _profWord(level),
      };
    }
    if (cv.kind === 'status') return { score: cv.status === 'EXC' ? 'Excused' : 'Missing', percent: '', word: '' };
    if (cv.kind === 'complete') {
      return { score: cv.mark === 'complete' ? '✓ Complete' : '✗ Incomplete', percent: '', word: '' };
    }
    if (cv.kind === 'dibels') return { score: cv.text, percent: '', word: '' };
    if (cv.kind === 'points') {
      const max = cv.outOf || pieceTotal(a) || 100;
      return {
        score: formatPoints(cv.value) + ' / ' + formatPoints(max),
        percent: formatPointsPercent(cv.value, max),
        word: courseGradeMode(cid) === 'letter' ? _profWord(cv.level) : '',
      };
    }
    if (cv.kind === 'level' && cv.value > 0) {
      if (courseGradeMode(cid) !== 'letter') return _levelMarks(cid, cv.value, cv.percentText);
      return {
        score: levelFigure(cv.value) + ' / 4',
        percent: cv.percentText,
        word: _profWord(cv.value),
      };
    }
    return { score: '', percent: '', word: '' };
  }
  /* A mark on a level in a Proficiency or Both class, as a student reads
     it (DECISIONS, "Student-facing levels are proficiencies", 2026-11-12):
     the Score is the level with its + or − ("Proficient +", calc.js
     nearestScoreLevelName), never "3.3 / 4", so the Proficiency Word
     column leaves it alone rather than say it twice; the Percent is the
     piece's in a Both class and none in a Proficiency class, where a
     level's % would be its figure in other words. A saved form with Score
     on, Percent on or Word off prints the proficiency all the same. */
  function _levelMarks(
    /** @type {string} */ cid,
    /** @type {number} */ v,
    /** @type {string | null | undefined} */ pct,
  ) {
    return {
      score: nearestScoreLevelName(v),
      percent: courseGradeMode(cid) === 'both' ? pct : '',
      word: '',
    };
  }

  /* ── Core Competencies ── */
  function renderBlockCoreCompetenciesBare(
    /** @type {string} */ cid,
    /** @type {FvStudent} */ student,
    /** @type {ReportBlockOptions} */ options,
  ) {
    options = options || {};
    const assessments = /** @type {FvAssessment[]} */ (getAssignedAssessments(cid));
    // Count competency exposure: how many assessments touched each competency, and avg score
    const compData = /** @type {Record<string, { count: number, totalScore: number, scored: number }>} */ ({});
    /** @type {ReportCoreCompetency[]} */ (CORE_COMPETENCIES).forEach(c => {
      compData[c.id] = { count: 0, totalScore: 0, scored: 0 };
    });
    let hasAny = false;
    assessments.forEach(a => {
      const ccIds = a.coreCompetencyIds || [];
      if (ccIds.length === 0) return;
      if (!assessmentInYearToDate(cid, a)) return;
      if (ccIds.some(ccId => compData[ccId])) hasAny = true;
      // Work in a 0% category counts toward nothing, as for competencies.
      if (!countsTowardGrades(cid, a)) return;
      // The assessment's level as calc.js gives it: points as a share of 4
      // (18/20 is 3.6, not level 18), rubric criteria by weight, Excused left
      // out, Missing no evidence. Each counts its Factor times, and only
      // work with a level counts toward "Based on N assessments".
      const avg = getAssessmentOverallScore(cid, student.id, a.id) || 0;
      if (!(avg > 0)) return;
      const factor = getAssessmentWeight(a);
      ccIds.forEach(ccId => {
        if (compData[ccId]) {
          compData[ccId].count++;
          compData[ccId].totalScore += factor * avg;
          compData[ccId].scored += factor;
        }
      });
    });
    if (!hasAny) return '';
    // Group by competency group
    const groups = /** @type {Record<string, ReportCoreCompetency[]>} */ ({});
    /** @type {ReportCoreCompetency[]} */ (CORE_COMPETENCIES).forEach(c => {
      if (!groups[c.group]) groups[c.group] = [];
      groups[c.group].push(c);
    });
    let html = `<div class="report-block-box" style="page-break-inside:avoid">
    <div class="report-block-title">Core Competencies</div>
    ${options.intro !== false ? '<div style="font-size:0.7rem;color:var(--text-2);margin:-2px 0 8px;line-height:1.35">Core competencies are the skills, habits, and dispositions students develop across all areas of learning. Progress is based on observations from classroom assessments.</div>' : ''}
    <div style="display:flex;flex-wrap:wrap;gap:16px;padding:2px 0">`;
    Object.entries(groups).forEach(([groupName, comps]) => {
      html += `<div style="flex:1;min-width:180px">
      <div style="font-size:0.62rem;color:var(--text-3);font-weight:600;margin-bottom:6px">${esc(groupName)}</div>`;
      comps.forEach(c => {
        const d = compData[c.id];
        const avg = d.scored > 0 ? d.totalScore / d.scored : 0;
        if (!(avg > 0) && options.noEvidence === 'hide') return;
        const r = roundLevel(avg);
        // By whole proficiency in a Proficiency class (calc.js).
        const pct = studentLevelBarPercent(cid, avg);
        const color =
          avg > 0 ? /** @type {Record<number, string>} */ (PROF_COLORS)[r] || 'var(--text-3)' : 'var(--border)';
        const profLabel = d.count === 0 ? 'Not yet assessed' : avg > 0 ? esc(levelText(cid, avg)) : 'Not yet assessed';
        const labelColor = avg > 0 ? color : 'var(--text-3)';
        html += `<div style="margin-bottom:6px">
        <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin-bottom:2px">
          <span style="font-size:0.75rem;font-weight:500;color:var(--text)">${esc(c.label)}</span>
          <span data-prof="${r}" style="font-size:0.65rem;font-weight:600;color:${labelColor};white-space:nowrap">${avg > 0 ? levelDots(r) : ''}${profLabel}</span>
        </div>
        <div style="height:8px;background:var(--overlay-hover);border-radius:4px;overflow:hidden">
          <div data-prof-bg="${r}" style="height:100%;width:${pct}%;background:${color};border-radius:4px"></div>
        </div>
        <div style="font-size:0.58rem;color:var(--text-3);margin-top:1px">Based on ${d.count} assessment${d.count !== 1 ? 's' : ''}</div>
      </div>`;
      });
      html += `</div>`;
    });
    html += `</div></div>`;
    return html;
  }

  /* The assessments dated in the report's term (all when no term is
     active), each with its cell as the Scores view shows it. */
  function _termCells(/** @type {string} */ cid, /** @type {FvStudent} */ student) {
    return /** @type {FvAssessment[]} */ (getAssignedAssessments(cid))
      .filter(a => assessmentInTermWindow(cid, a))
      .map(a => ({ a: a, cell: assessmentCellValue(cid, student.id, a) }));
  }
  /* Work labelled Missing up to the report's end, whatever term it was
     assigned in, undated work included (Colin, 2026-11-03): the year to
     date the grade counts. */
  function _missingCells(/** @type {string} */ cid, /** @type {FvStudent} */ student) {
    return /** @type {FvAssessment[]} */ (getAssignedAssessments(cid))
      .filter(a => assessmentInYearToDate(cid, a))
      .map(a => ({ a: a, cell: assessmentCellValue(cid, student.id, a) }))
      .filter(c => c.cell.status === 'NS');
  }
  function _inActiveTerm(/** @type {string} */ cid, /** @type {string} */ day) {
    const t = getActiveTerm(cid);
    if (!t) return true;
    return !!day && day >= t.startsOn && day <= t.endsOn;
  }

  /* ── This Term at a Glance ── six figures in a row. */
  function renderBlockTermGlanceBare(/** @type {string} */ cid, /** @type {FvStudent} */ student) {
    const cells = _termCells(cid, student);
    if (!cells.length) return '';
    const assessed = cells.filter(c => ['level', 'points', 'complete'].includes(c.cell.kind)).length;
    const late = cells.filter(c => c.cell.late).length;
    // Missing is everything still Missing up to the report's end, as the
    // Missing Work block lists it; the rest are this term's.
    const missing = _missingCells(cid, student).length;
    const obs = getStudentQuickObs(cid, student.id).filter(o =>
      _inActiveTerm(cid, String(o.date || o.created || '').slice(0, 10)),
    ).length;
    // Strongest and Growing by the comment's evidence gates (CommentBank
    // strongestOf: 3+ pieces; nextStepOf: 2+ pieces; both counted in the
    // year to date), so the box, At a Glance and the comment name the same
    // competencies; a dash when none passes.
    const secs = _reportSections(cid);
    const bank = typeof CommentBank !== 'undefined' ? CommentBank : null;
    const comps = bank ? /** @type {any} */ (bank).compsOf(cid, student) : [];
    /**
     * @param {{ id: string } | null | undefined} c
     */
    const secOf = c => (c ? secs.find(s => s.id === c.id) || null : null);
    /**
     * @param {FvSection | null} sec
     */
    const name = sec => (sec ? esc(sec.shortName || sec.name) : '\u2014');
    const strongest = bank ? secOf(bank.strongestOf(comps)[0]) : null;
    const growing = bank ? secOf(bank.nextStepOf(comps)) : null;
    /**
     * @param {string | number} value
     * @param {string} label
     * @param {boolean} [word]
     */
    const fig = (value, label, word) =>
      `<div class="report-glance-fig${word ? ' word' : ''}"><div class="report-glance-value">${value}</div><div class="report-glance-label">${label}</div></div>`;
    return `<div class="report-block-box report-term-glance">
    <div class="report-block-title">This Term at a Glance</div>
    <div class="report-glance">${fig(assessed, 'Assessed')}${fig(late, 'Late')}${fig(missing, 'Missing')}${fig(obs, 'Observations')}${fig(name(strongest), 'Strongest', true)}${fig(name(growing), 'Growing', true)}</div>
  </div>`;
  }

  /* ── Growth Since Last Report ──
     Each competency's year-to-date level at the last report's end beside
     its year-to-date level at this report's end (Colin, 2026-11-03), headed
     by the reports ("Report 1", "Report 2"). calc.js reads the last report
     with its term in view and puts this one back (readAsOfTerm). Nothing
     when there is no previous term or no evidence by its end. */
  function renderBlockGrowthBare(/** @type {string} */ cid, /** @type {FvStudent} */ student) {
    const now = getActiveTerm(cid);
    if (!now) return '';
    const prev = previousReportTerm(cid);
    if (!prev) return '';
    const sections = _reportSections(cid);
    const current = sections.map(sec => getSectionProficiency(cid, student.id, sec.id));
    const before = /** @type {number[]} */ (
      readAsOfTerm(cid, prev.ordinal, () => sections.map(sec => getSectionProficiency(cid, student.id, sec.id)))
    );
    if (!before.some(v => v > 0)) return '';
    // The arrow follows the figures beside it: the proficiency word in a
    // Proficiency class, the % in a Letter or Both class (_levelHtml), so
    // 70% to 78% is up even when both are Proficient.
    /**
     * @param {number} v
     */
    const shown = v => (courseGradeMode(cid) === 'proficiency' ? roundLevel(v) : wholePercent(levelToPercent(cid, v)));
    const arrow = (/** @type {number} */ a, /** @type {number} */ b) => {
      if (!(a > 0) || !(b > 0)) return '';
      const d = shown(b) - shown(a);
      if (d > 0) return '<span class="report-growth-up" aria-label="Up">\u2191</span>';
      if (d < 0) return '<span class="report-growth-down" aria-label="Down">\u2193</span>';
      return '<span class="report-growth-same" aria-label="Same">\u2192</span>';
    };
    const rows = sections
      .map(
        (sec, i) =>
          `<tr><td class="report-ct-name">${esc(sec.shortName || sec.name)}</td><td class="report-ct-level col-before" data-prof="${roundLevel(before[i])}">${_levelHtml(cid, before[i])}</td><td class="report-ct-level" data-prof="${roundLevel(current[i])}">${_levelHtml(cid, current[i])}</td><td class="report-growth-arrow">${arrow(before[i], current[i])}</td></tr>`,
      )
      .join('');
    return `<div class="report-block-box report-growth">
    <div class="report-block-title">Growth Since Last Report</div>
    <table class="report-ct"><thead><tr><th>Competency</th><th class="col-before">${esc(reportName(prev))}</th><th>${esc(reportName(now))}</th><th></th></tr></thead><tbody>${rows}</tbody></table>
  </div>`;
  }

  /* ── Attendance ─────────────────────────────────────────────────
     The totals the teacher copied from MyEd into the Term Questionnaire:
     classes absent and times late, this term or the year to date. One
     line at Row width, two figures at Side by Side. Nothing to print when
     neither number is entered. When an earlier report's attendance is
     blank, this term's share is unknown, so the block prints the year to
     date (Colin, 2026-11-03). */
  function renderBlockAttendanceBare(
    /** @type {string} */ cid,
    /** @type {FvStudent} */ student,
    /** @type {ReportBlockCtx} */ ctx,
    /** @type {ReportBlockOptions} */ options,
  ) {
    options = options || {};
    const half = options.size === 'half';
    const att = /** @type {ReportAttendance} */ (getTermAttendance(cid, student.id, ctx.termId));
    if (att.absences == null && att.lates == null) return '';
    const year = options.period === 'year' || !!att.termUnknown;
    const absent = year ? att.absences : att.absencesThisTerm;
    const late = year ? att.lates : att.latesThisTerm;
    /**
     * @param {number | null | undefined} v
     */
    const n = v => (v == null ? '—' : String(v));
    const when = year ? 'Year to Date' : 'This Term';
    const cells = /** @type {[string, number | null | undefined][]} */ ([['Classes Absent', absent]]).concat(
      options.late !== false ? [['Times Late', late]] : [],
    );
    if (half) {
      return `<div class="report-block-box report-attendance report-strip-half">
    <div class="report-strip-head"><b>Attendance</b><span class="report-prof-meta">${when}</span></div>
    <div class="report-strip-figs">${cells.map(([k, v]) => `<div class="report-strip-fig"><b>${n(v)}</b><span>${k}</span></div>`).join('')}</div>
  </div>`;
    }
    return `<div class="report-block-box report-attendance report-strip">
    <b class="report-strip-title">Attendance</b>${cells.map(([k, v]) => `<span><span class="report-strip-k">${k}</span> <b>${n(v)}</b></span>`).join('')}<span class="report-strip-meta">${when}</span>
  </div>`;
  }

  /* ── Self-Assessment and Goal ──────────────────────────────────────
     The student's own words from Student Voice: what they are good at as
     a learner (About Me), their Core Competency reflections (the latest
     reflection's "why" for each competency), and their goal from the
     latest Goal Check-In with how it is going and what they will do next.
     Nothing when the student has answered none of it. */
  function _voiceText(/** @type {{ text?: string | null, json?: unknown } | null | undefined} */ v) {
    if (!v) return '';
    if (v.text != null && String(v.text).trim()) return String(v.text).trim();
    if (Array.isArray(v.json)) return v.json.filter(Boolean).join(', ');
    return '';
  }
  /* options.blank (One Report): a form the student fills in by hand, one
     write-in of two lines for each BC Core Competency and, unless
     options.goal is false, a line for next term's goal. The teacher never
     rates a Core Competency, in either form. options.title: the block's
     title in place of Self-Assessment and Goal. */
  const BLANK_CORE = ['Communication', 'Thinking', 'Personal and Social'];
  function _blankSelfAssessment(
    /** @type {FvStudent} */ student,
    /** @type {ReportBlockOptions} */ options,
    /** @type {string} */ title,
    /** @type {boolean} */ half,
  ) {
    /**
     * @param {string} label
     */
    const line = label =>
      `<div class="report-reflect-open-line">${label ? `<span class="report-reflect-open-label">${label}</span>` : ''}<span class="report-reflect-open-field"></span></div>`;
    const rows = BLANK_CORE.map(c => line(esc(c) + ':') + line(''));
    if (options.goal !== false) rows.push(line('My goal for next term:'));
    return `<div class="report-block-box report-self report-self-blank${half ? ' report-self-half' : ''}">
    <div class="report-prof-head report-self-head"><div class="report-block-title">${title}</div></div>
    <div style="font-size:0.76rem;color:var(--text-2);margin-bottom:12px">${esc(displayNameFirst(student))}, describe one example from this term for each Core Competency.</div>
    <div class="report-reflect-open">${rows.join('')}</div>
  </div>`;
  }
  function renderBlockSelfAssessmentBare(
    /** @type {string} */ cid,
    /** @type {FvStudent} */ student,
    /** @type {ReportBlockCtx} */ ctx,
    /** @type {ReportBlockOptions} */ options,
  ) {
    options = options || {};
    const half = options.size === 'half';
    const ownTitle = typeof options.title === 'string' && options.title.trim();
    const title = ownTitle ? esc(ownTitle) : 'Self-Assessment and Goal';
    if (options.blank === true) return _blankSelfAssessment(student, options, title, half);
    if (typeof StudentVoice === 'undefined') return '';
    const list = StudentVoice.entries(cid, student.id);
    if (!list.length) return '';
    const profile = StudentVoice.profile(list);
    const first = displayNameFirst(student);
    const sources = /** @type {string[]} */ ([]);
    const left = /** @type {string[]} */ ([]);
    const right = /** @type {string[]} */ ([]);
    /**
     * @param {string} k
     * @param {string} v
     * @param {boolean} [strong]
     */
    const item = (k, v, strong) =>
      `<div class="report-self-item"><div class="report-self-k">${k}</div><div${strong ? ' class="report-self-goal"' : ''}>${esc(v)}</div></div>`;
    /**
     * @param {string} t
     */
    const quote = t => '“' + t.replace(/^[“"]|[”"]$/g, '') + '”';
    if (
      options.strength !== false &&
      profile.about &&
      profile.about.goodAt &&
      /** @type {{ v?: any }} */ (profile.about.goodAt).v
    ) {
      left.push(
        item("What I'm good at as a learner", quote(_voiceText(/** @type {{ v?: any }} */ (profile.about.goodAt).v))),
      );
      sources.push('About Me');
    }
    if (options.core !== false) {
      const refl = /** @type {ReportReflection[]} */ (profile.reflections).find(e => e.kind === 'core_reflection');
      if (refl) {
        let any = false;
        refl.items.forEach(it => {
          if (it.q.kind !== 'scale4' || !it.v || !it.v.json || !it.v.json.why) return;
          (it.q.core_ids || []).forEach(id => {
            const why = String(
              /** @type {{ json: { why: Record<string, string> } }} */ (it.v).json.why[id] || '',
            ).trim();
            if (!why) return;
            const core = typeof getCoreCompetency === 'function' ? getCoreCompetency(id) : null;
            left.push(item(esc(core ? core.label.replace(/ & /g, ' and ') : id), quote(why)));
            any = true;
          });
        });
        if (any) sources.push(refl.title || 'Reflection');
      }
    }
    const c = profile.checkin;
    if (options.goal !== false && c) {
      const goal = c.coreGoal && _voiceText(c.coreGoal.v);
      const status = c.status && _voiceText(c.status.v);
      const next = (c.next && _voiceText(c.next.v)) || (c.coreStep && _voiceText(c.coreStep.v));
      if (goal) right.push(item('My goal', quote(goal), true));
      if (status) right.push(item("How it's going", status));
      if (next) right.push(item("What I'll do next", quote(next)));
      if (goal || status || next) {
        const entry = list.find(e => e.kind === 'goal_checkin');
        sources.push((entry && entry.title) || 'Goal Check-In');
      }
    }
    if (!left.length && !right.length) return '';
    const uniq = sources.filter((x, i) => sources.indexOf(x) === i);
    const sub = `In ${esc(first)}'s own words` + (uniq.length ? ', ' + esc(uniq.join(' and ')) : '');
    return `<div class="report-block-box report-self${half ? ' report-self-half' : ''}">
    <div class="report-prof-head report-self-head"><div class="report-block-title">${title}</div><div class="report-prof-meta">${sub}</div></div>
    <div class="report-self-body"><div class="report-self-col">${left.join('')}</div>${right.length ? `<div class="report-self-col report-self-right">${right.join('')}</div>` : ''}</div>
  </div>`;
  }

  /* ── Block dispatcher ── */
  /* ctx is { termId, termLabel }. Callers on the Reports page build it once
     with reportContext() and pass it for every student. */
  /* A block the teacher writes once for every student: a title and a few
     lines. Empty until the Studio's inspector gives it text (options.text). */
  function renderBlockText(/** @type {ReportBlockOptions} */ options) {
    const text = String((options && options.text) || '').trim();
    if (!text) return '';
    const title = String((options && options.title) || '').trim();
    const body = esc(text).replace(/\n/g, '<br>');
    return `<div class="report-block-box report-text-block">${title ? `<div class="report-block-title">${esc(title)}</div>` : ''}<div class="report-text-body">${body}</div></div>`;
  }

  /* The blocks drawn from the class and the student alone. */
  /** @type {Record<string, (cid: string, student: FvStudent) => string>} */
  const BY_STUDENT = {
    'section-chart': renderBlockSectionChart,
    'score-distribution': renderBlockScoreDistribution,
    'section-outcomes': renderBlockSectionOutcomes,
    observations: renderBlockObservations,
    'term-glance': renderBlockTermGlance,
    growth: renderBlockGrowth,
    'student-page': (/** @type {string} */ cid, /** @type {FvStudent} */ student) =>
      window.ReportStudentPage.box(cid, student),
  };
  /* options: the cell's options from the form (report-sheets.js), read by
     the renderers that offer choices; the rest ignore it. */
  function renderReportBlockBare(
    /** @type {string} */ blockId,
    /** @type {string} */ cid,
    /** @type {FvStudent} */ student,
    /** @type {ReportBlockCtx} */ ctx,
    /** @type {ReportBlockOptions} */ options,
  ) {
    if (BY_STUDENT[blockId]) return BY_STUDENT[blockId](cid, student);
    ctx = ctx || reportContext();
    options = options || {};
    switch (blockId) {
      case 'text-block':
        return renderBlockText(options);
      case 'header':
        return renderBlockHeader(cid, student, ctx, options);
      case 'academic-summary':
        return renderBlockAcademicSummary(cid, student, ctx);
      case 'core-competencies':
        return renderBlockCoreCompetencies(cid, student, options);
      case 'competency-table':
        return renderBlockCompetencyTable(cid, student, ctx, options);
      case 'learner-dimensions':
        return renderBlockLearnerDimensions(cid, student, ctx, options);
      case 'teacher-narrative':
        return renderBlockTeacherNarrative(cid, student, ctx);
      case 'next-steps':
        return renderBlockNextSteps(cid, student, ctx, options);
      case 'progress':
        return renderBlockProgress(cid, student, ctx, options);
      case 'proficiency':
        return renderBlockProficiency(cid, student, ctx, options);
      case 'legend':
        return renderBlockLegend(options, cid);
      case 'parent-response':
        return renderBlockParentResponse(cid, student, options);
      case 'student-reflection-learning':
        return renderBlockStudentReflectionLearning(cid, student, options);
      case 'student-reflection-habits':
        return renderBlockStudentReflectionHabits(cid, student, options);
      case 'self-assessment':
        return renderBlockSelfAssessment(cid, student, ctx, options);
      case 'term-attendance':
        return renderBlockAttendance(cid, student, ctx, options);
      default:
        return '';
    }
  }

  /* ── Namespace ──────────────────────────────────────────── */
  return {
    getTermId: getTermId,
    termIdFromPeriod: termIdFromPeriod,
    reportContext: reportContext,
    levelDots: levelDots,
    getPronouns: getPronouns,
    PRONOUN_SETS: PRONOUN_SETS,
    OBS_DESCRIPTORS: OBS_DESCRIPTORS,
    renderBlockHeader: renderBlockHeader,
    renderContinuedLine: renderContinuedLine,
    renderBlockAcademicSummary: renderBlockAcademicSummary,
    renderBlockLearnerDimensions: renderBlockLearnerDimensions,
    renderBlockTeacherNarrative: renderBlockTeacherNarrative,
    renderCommentBox: renderCommentBox,
    printableComment: printableComment,
    renderBlockCompetencyTable: renderBlockCompetencyTable,
    renderBlockObservations: renderBlockObservations,
    renderBlockSectionOutcomes: renderBlockSectionOutcomes,
    renderBlockNextSteps: renderBlockNextSteps,
    renderBlockLegend: renderBlockLegend,
    renderBlockProficiency: renderBlockProficiency,
    renderBlockProgress: renderBlockProgress,
    renderBlockSelfAssessment: renderBlockSelfAssessment,
    focusArea: focusArea,
    reportSections: _reportSections,
    competencyLabel: _competencyLabel,
    showDefaults: showDefaults,
    profWord: _profWord,
    renderBlockParentResponse: renderBlockParentResponse,
    renderBlockStudentReflectionLearning: renderBlockStudentReflectionLearning,
    renderBlockStudentReflectionHabits: renderBlockStudentReflectionHabits,
    renderBlockSectionChart: renderBlockSectionChart,
    renderBlockScoreDistribution: renderBlockScoreDistribution,
    renderBlockCoreCompetencies: renderBlockCoreCompetencies,
    renderBlockTermGlance: renderBlockTermGlance,
    renderBlockGrowth: renderBlockGrowth,
    renderBlockAttendance: renderBlockAttendance,
    attendanceSentence: attendanceSentence,
    wordingOf: wordingOf,
    renderReportBlock: renderReportBlock,
  };
})();

window.ReportBlocks = ReportBlocks; // bridge until the classic files that read it import it
