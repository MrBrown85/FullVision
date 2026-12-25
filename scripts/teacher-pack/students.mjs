// The Students tab's questions (ios/TeacherApp/Students/): what a card and a Profile hold, for the screens to draw.
// Every level, score and word that has a function in the phone page's files is that function's answer: work and its
// lines (teacher-mobile/grade-photos.ts), a score as All Work shows it (student-detail.ts, cellText), an observation's
// parts (shared/obs-card.ts) and its follow-ups' words (shared/obs-follow-ups.ts), levels and wording from
// shared/calc.ts and shared/competency-wording.ts. What is written out here is what those files keep private inside
// their HTML (teacher-mobile/student-card.ts, student-detail.ts, tab-grade.ts), laid out the same way.
/* global
BC_DESIGNATIONS, CONFIDENCE_LABELS, CompetencyWording, GradeState, Grader, GraderWork, MGradePhotos,
MStudentDetail, OBS_FOLLOW_UP_KINDS, OBS_SENTIMENTS, ObsCard, ObsFollowUps, PROF_LABELS, PhotoExpiry,
Questionnaires, QuizPiece, StudentVoice, assessmentCellValue, assessmentInYearToDate, courseGradeMode,
displayName, displayNameFirst, displayNameWithLast, evidenceChange, folderAverageNote, formatLevel,
formatPoints, formatScoreLevel, fullName, getActiveTerm, getAssessmentCategoryName, getAssignedAssessments,
getAssignmentStatus, getAssignmentStatuses, getCoreCompetency, getGroupProficiency, getGroupedSections,
getObservationFollowUps, getOverallProficiency, getReturnSettings, getSectionProficiency, getSections,
getStudentQuickObs, getStudents, getTagById, getTagScores, isObservationResolved, isOpenConcern,
isPrivateObservation, isReflectionObservation, isStudentFlagged, levelWord, pieceTotal, resolveTag, roundLevel,
samePieceDateOrder, sectionCountedEvidence, showsCategoryBadge, sortStudents, studentGradeBadges,
studentGradeSummary
*/
const g = globalThis;

/* A date as the Profile and the cards show it: "Jun 14", whatever the year. */
const voiceDay = iso => {
  if (!iso) return '';
  const t = new Date(String(iso).length === 10 ? iso + 'T12:00:00' : iso);
  return isNaN(t) ? '' : t.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });
};
const first = st => displayNameFirst(st) || displayName(st);

// ── The card ────────────────────────────────────────────────────

/* A piece's result as a short pill, and its colour (student-card.ts, _result: the pill's tone): calc.ts's level, and
   level 3 and 1 for Complete and Incomplete, which have none. null when there is none. */
function result(cid, sid, a) {
  const cell = assessmentCellValue(cid, sid, a);
  if (cell.status === 'NS') return { text: 'Missing', level: 0 };
  if (cell.status === 'EXC') return { text: 'Excused', level: 0 };
  if (cell.kind === 'complete') {
    return cell.mark === 'complete' ? { text: 'Complete', level: 3 } : { text: 'Incomplete', level: 1 };
  }
  if (cell.kind === 'points') {
    const out = formatPoints(cell.outOf || pieceTotal(a) || 100);
    return { text: formatPoints(cell.value) + ' / ' + out, level: cell.level || 0 };
  }
  if (cell.kind === 'level' || (cell.kind === 'dibels' && cell.text !== '—')) {
    return { text: cell.text, level: cell.level || 0 };
  }
  return null;
}

const inYear = (cid, a) => typeof assessmentInYearToDate !== 'function' || assessmentInYearToDate(cid, a);
const newest = (cid, list) =>
  list.slice().sort((a, b) => (b.date || '').localeCompare(a.date || '') || samePieceDateOrder(cid, b.id, a.id));

const badges = st =>
  (st.designations || []).flatMap(code => {
    const d = BC_DESIGNATIONS[code];
    return [d && d.iep ? 'IEP' : null, d && d.modified ? 'MOD' : null, code === 'ELL' ? 'ELL' : null].filter(Boolean);
  });
const initials = st => ((st.preferred || st.firstName || '').charAt(0) + (st.lastName || '').charAt(0)).toUpperCase();

const holdsGrades = cid => {
  if (typeof getReturnSettings !== 'function') return false;
  const k = getReturnSettings(cid);
  return !!k.student_page && GradeState.holds(k);
};

/* To Grade, then Not In (grade-photos.ts, studentList): the work waiting with its line, then the pieces not in. */
const toGrade = (cid, st) =>
  MGradePhotos.studentList(cid, st.id).map(({ a, kind, sub }) => {
    const grade = kind === 'grade';
    return {
      aid: a.id,
      title: a.title,
      grade,
      missing: !grade && getAssignmentStatus(cid, st.id, a.id) === 'NS',
      line: grade ? MGradePhotos.sentLine(sub, null, cid) : MGradePhotos.notInLine(cid, a, st.id),
    };
  });

/* The card's To Return list (tab-grade.ts, studentDrafts): the pieces with a draft grade, newest first. */
const drafts = (cid, st) => {
  if (!holdsGrades(cid)) return [];
  return getAssignedAssessments(cid)
    .filter(a => GraderWork.draftsIn(cid, a.id, [st.id]).length > 0)
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
    .map(a => {
      const cell = assessmentCellValue(cid, st.id, a);
      const mark = cell.mark === 'complete' ? 'Complete' : 'Incomplete';
      const grade =
        cell.kind === 'complete'
          ? mark
          : cell.kind === 'points' || cell.kind === 'level'
            ? MStudentDetail.cellText(cell, a)
            : '';
      return { aid: a.id, title: a.title, grade };
    });
};

const card = (cid, st, pieces, letter) => {
  const grade = studentGradeSummary(cid, st.id);
  const overall = getOverallProficiency(cid, st.id);
  const bars = letter ? 0 : roundLevel(overall);
  const word = letter ? grade.text || '' : levelWord(cid, overall);
  const rows = pieces.map(a => ({ a, r: result(cid, st.id, a) })).filter(p => p.r);
  const statuses = getAssignmentStatuses(cid);
  const pills = studentGradeBadges(cid, st.id);
  return {
    id: st.id,
    name: displayName(st),
    first: first(st),
    initials: initials(st),
    pronouns: st.pronouns || '',
    badges: badges(st),
    search: [st.firstName, st.lastName, st.preferred, fullName(st), displayNameWithLast(st)]
      .filter(Boolean)
      .join(' ')
      .toLowerCase(),
    missing: getAssignedAssessments(cid).filter(a => statuses[st.id + ':' + a.id] === 'NS').length,
    gradePills: [pills.prof, pills.letter].filter(Boolean).map(p => ({ text: p.text, level: p.level || 0 })),
    level: word ? { word, bars, level: grade.level || bars } : null,
    pieceCount: rows.length,
    pieces: rows.slice(0, 5).map(p => ({ aid: p.a.id, title: p.a.title, ...p.r })),
    toGrade: toGrade(cid, st),
    drafts: drafts(cid, st),
  };
};

/* The class in the chosen order, with the photo-expiry lines the list sheet shows. */
function list(cid, mode) {
  const pieces = newest(
    cid,
    getAssignedAssessments(cid).filter(a => inYear(cid, a)),
  );
  const letter = courseGradeMode(cid) === 'letter';
  const students = sortStudents(getStudents(cid), mode, cid).map(st => card(cid, st, pieces, letter));
  PhotoExpiry.load();
  const quiet = PhotoExpiry.lines(Date.now()).map(l => ({ cid: l.cid, text: l.text }));
  return { students, photoLines: quiet.slice(0, 3), photoMore: Math.max(0, quiet.length - 3) };
}

/* A Return on a card (tab-grade.ts, returnFromCard): how many drafts it returns, and what it asks when that is more
   than the one grade on the card. */
function returnAsk(cid, aid, sid) {
  const waiting = holdsGrades(cid) ? GraderWork.draftsReturned(cid, aid, [sid]) : [];
  return {
    count: waiting.length,
    question: GradeState.returnQuestion(waiting.length),
    message: GradeState.draftsSentence(cid, waiting) + QuizPiece.leftOut(cid, aid, [sid]),
    button: GradeState.returnNGraded(waiting.length),
  };
}

function returnNow(cid, aid, sid) {
  if (!holdsGrades(cid)) return false;
  const waiting = GraderWork.draftsIn(cid, aid, [sid]);
  if (!waiting.length) return false;
  Grader.returnGrades(cid, aid, GradeState.returnTogether(cid, aid, waiting));
  return true;
}

// ── The Profile ─────────────────────────────────────────────────

const coreLabel = id => (getCoreCompetency(id) || { label: id }).label;

/* What the student answered to one question, as the Profile words it (student-detail.ts). */
function answer(q, v) {
  if (!v) return '';
  if (q.kind === 'scale4') {
    const j = v.json || {};
    const levels = j.levels || {};
    const why = j.why && typeof j.why === 'object' ? j.why : {};
    const ids = (q.core_ids || []).length ? q.core_ids : Object.keys(levels);
    return ids
      .filter(k => levels[k] || why[k])
      .map(k => coreLabel(k) + ': ' + (CONFIDENCE_LABELS[levels[k]] || 'No step') + (why[k] ? '. ' + why[k] : ''))
      .join('\n');
  }
  if (q.kind === 'core_pick' && v.text) return coreLabel(String(v.text).trim());
  if (/^(rating|date|ranking|likert|section)$/.test(q.kind)) return StudentVoice.answerText(q, v);
  if (Array.isArray(v.json)) {
    return v.json.filter(x => String(x || '').trim()).join(', ');
  }
  if (v.text != null && String(v.text).trim()) return String(v.text);
  return v.num != null ? String(v.num) : '';
}
const ans = it => (it && it.v ? answer(it.q, it.v) : '');
const titleCase = text =>
  String(text).replace(/[A-Za-z']+/g, (w, at) =>
    at > 0 && /^(a|an|the|of|in|on|to|and|or|at|by|for)$/i.test(w)
      ? w.toLowerCase()
      : w.charAt(0).toUpperCase() + w.slice(1),
  );
const obDay = ob => ob.date || (ob.created || '').slice(0, 10);

/* How old the class's answers may be before a Profile opened again asks for newer ones, as the Mac's does. */
const FRESH = 15_000;

/* What the student has said. The class's answers are asked for here, as the phone page's Profile does, and the screens
   read again when they arrive. With no internet nothing is asked: a failed read would empty the answers already here. */
const voiceOf = (cid, sid) => {
  const again = () => g.FullVisionHost && g.FullVisionHost.changed('', '');
  if (g.navigator.onLine !== false) {
    if (StudentVoice.loaded(cid)) StudentVoice.refreshIfStale(cid, FRESH, again);
    else StudentVoice.load(cid, again).catch(() => {});
  }
  const loaded = StudentVoice.loaded(cid);
  const entries = loaded ? StudentVoice.entries(cid, sid) : [];
  return { entries, voice: loaded ? StudentVoice.profile(entries) : null, loaded };
};

const reflections = (cid, entries) => {
  const answered = [];
  const rows = [];
  entries.forEach(e => {
    const qa = e.items
      .map(it => ({ label: it.q.prompt || '', text: it.q.teacher_only ? '' : ans(it) }))
      .filter(x => x.text);
    if (!qa.length) return;
    answered.push(e.qid);
    rows.push({ title: e.title || 'Reflection', when: voiceDay(e.at), qa });
  });
  const waiting = Questionnaires.list(cid)
    .filter(q => Questionnaires.status(q).state !== 'off' && answered.indexOf(q.id) < 0)
    .map(q => q.title || 'Reflection');
  return { answered: rows, notAnswered: waiting };
};

const followUps = (cid, ob) => {
  const kinds = Object.keys(OBS_FOLLOW_UP_KINDS);
  const items = getObservationFollowUps(cid, ob.id);
  return {
    items: items.map(f => ({
      id: f.id,
      kind: f.kind || '',
      kindLabel: ObsFollowUps.kindLabel(f.kind),
      text: f.text || '',
      date: ObsFollowUps.shortDate(f),
    })),
    summary: ObsFollowUps.summaryText(items),
    resolved: isObservationResolved(ob) && ob.sentiment === 'concern',
    kinds: kinds.map(k => ({ key: k, label: OBS_FOLLOW_UP_KINDS[k].label })),
  };
};

const observation = (cid, ob, sid, ctx) => {
  // A student's observations do not carry the student's id; the card's "with …" and "Quoted" read it.
  const p = ObsCard.parts({ ...ob, studentId: sid }, ctx);
  const tag = ob.competencyId && getTagById(cid, ob.competencyId);
  const sentiment = OBS_SENTIMENTS[ob.sentiment];
  return {
    id: ob.id,
    sid,
    kind: ob.sentiment || '',
    kindLabel: sentiment ? sentiment.label : '',
    text: ob.text || '',
    when: ObsCard.cardWhen(ob),
    withText: p.withText,
    private: isReflectionObservation(ob)
      ? 'From a reflection. Not used in reports.'
      : isPrivateObservation(ob)
        ? 'Private'
        : '',
    context: p.context,
    assessment: p.assessment,
    competency: ob.competencyId ? (tag ? tag.label || tag.text || tag.code || '' : '') || 'Competency' : '',
    tags: (ob.dims || []).map(t => resolveTag(t).label),
    quoted: p.quoted || '',
    follow: followUps(cid, ob),
    open: isOpenConcern(ob),
  };
};

/* One competency (student-detail.ts, the section card): its level and the scores behind it, newest five, and what
   the change in them says. */
const sectionOf = (cid, sid, sec) => {
  const prof = getSectionProficiency(cid, sid, sec.id);
  const change = evidenceChange(sectionCountedEvidence(cid, sid, sec.id));
  const assessments = getAssignedAssessments(cid);
  const scores = [];
  sec.tags.forEach(tag =>
    getTagScores(cid, sid, tag.id).forEach(s => {
      if (s.score > 0) scores.push(s);
    }),
  );
  scores.sort(
    (a, b) => (a.date || '').localeCompare(b.date || '') || samePieceDateOrder(cid, a.assessmentId, b.assessmentId),
  );
  const recent = scores.slice(-5).map(s => {
    const a = assessments.find(x => x.id === s.assessmentId);
    return {
      title: a ? a.title : '',
      date: s.date,
      shortDate: voiceDay(s.date),
      score: s.score,
      level: roundLevel(s.score),
      word: PROF_LABELS[roundLevel(s.score)],
      dot: s.level ? formatScoreLevel(s.level, s.mod) : String(s.score),
    };
  });
  let insight = null;
  if (change) {
    const w = PROF_LABELS;
    insight = change.same
      ? { kind: 'same', text: 'Consistently **' + w[change.first] + '** across ' + change.count + ' assessments' }
      : change.dir > 0
        ? { kind: 'up', text: 'Improving from **' + w[change.first] + '** → **' + w[change.last] + '**' }
        : change.dir < 0
          ? { kind: 'down', text: 'Dropped from **' + w[change.first] + '** → **' + w[change.last] + '**' }
          : null;
  } else if (!scores.length) {
    const ids = new Set(sec.tags.map(t => t.id));
    const statuses = getAssignmentStatuses(cid);
    const by = { NS: 0, EXC: 0, open: 0 };
    assessments
      .filter(a => (a.tagIds || []).some(t => ids.has(t)))
      .forEach(a => {
        const st = statuses[sid + ':' + a.id];
        by[st === 'NS' || st === 'EXC' ? st : 'open']++;
      });
    const n = k => by[k] + (by[k] === 1 ? ' assessment' : ' assessments');
    const lines = [];
    if (by.NS) lines.push(n('NS') + ' marked Missing');
    if (by.EXC) lines.push(n('EXC') + ' marked Excused');
    if (by.open) lines.push(n('open') + ' assigned but not yet scored');
    if (lines.length) insight = { kind: 'alert', text: lines.join('\n') };
  }
  // Where the student is now and the next step, as the phone page words them at the top of an opened competency.
  const lines =
    prof > 0 && sec.tags[0] ? CompetencyWording.lines(sec.tags[0], Math.max(1, Math.min(4, roundLevel(prof)))) : null;
  const word = lines ? levelWord(cid, prof) : '';
  return {
    id: sec.id,
    name: sec.shortName || sec.name,
    level: roundLevel(prof),
    text: formatLevel(cid, prof),
    recent,
    insight,
    nowLabel: 'Now' + (word ? ' · ' + word : ''),
    now: lines ? lines.descriptor : '',
    next: lines ? lines.next : '',
  };
};

const competencies = (cid, sid) => {
  const grouped = getGroupedSections(cid);
  const plain = sections => ({
    name: '',
    note: '',
    level: 0,
    text: '',
    sections: sections.map(s => sectionOf(cid, sid, s)),
  });
  if (!grouped.groups.length) return [plain(getSections(cid))];
  const groups = grouped.groups
    .filter(gi => gi.sections.length)
    .map(gi => {
      const prof = getGroupProficiency(cid, sid, gi.group.id);
      return {
        name: gi.group.label || gi.group.name,
        note: folderAverageNote(cid, gi.group) || '',
        level: roundLevel(prof),
        text: formatLevel(cid, prof),
        sections: gi.sections.map(s => sectionOf(cid, sid, s)),
      };
    });
  return grouped.ungrouped.length ? [...groups, plain(grouped.ungrouped)] : groups;
};

/* All Work: every piece with its score as the Profile shows it. */
const work = (cid, sid) => {
  const statuses = getAssignmentStatuses(cid);
  return newest(
    cid,
    getAssignedAssessments(cid).filter(a => inYear(cid, a)),
  ).map(a => {
    const cell = assessmentCellValue(cid, sid, a);
    return {
      aid: a.id,
      title: a.title,
      status: statuses[sid + ':' + a.id] || '',
      text: MStudentDetail.cellText(cell, a),
      level: cell.level > 0 ? cell.level : 0,
      date: voiceDay(a.date),
      category: showsCategoryBadge(cid, a) ? getAssessmentCategoryName(cid, a) : '',
    };
  });
};

function profile(cid, sid, hidden = []) {
  const st = getStudents(cid).find(s => s.id === sid);
  if (!st) return null;
  const term = typeof getActiveTerm === 'function' ? getActiveTerm(cid) : null;
  const rows = work(cid, sid);
  const inTerm = ob =>
    !term ||
    !term.startsOn ||
    !term.endsOn ||
    (obDay(ob).slice(0, 10) >= term.startsOn && obDay(ob).slice(0, 10) <= term.endsOn);
  const allObs = getStudentQuickObs(cid, sid);
  const ctx = ObsCard.context(cid, { hidden: Object.fromEntries(hidden.map(id => [id, true])) });
  const { entries, voice, loaded } = voiceOf(cid, sid);
  const a = voice && voice.about;
  const c = voice && voice.checkin;
  const langs = a ? ans(a.languages) : '';
  const learns = a ? ans(a.learns) : '';
  const about = [];
  if (a) {
    [
      ['Good At', ans(a.goodAt)],
      ['Hard Right Now', ans(a.hard)],
      ['Outside School', ans(a.outside)],
    ]
      .concat((a.rest || []).map(it => [it.q.prompt || '', ans(it)]))
      .forEach(p => p[1] && about.push({ label: p[0], text: p[1] }));
  }
  const goal = [];
  if (a && ans(a.goal)) goal.push({ label: '', text: ans(a.goal) });
  if (c && ans(c.status)) goal.push({ label: '', text: ans(c.status), chip: true });
  if (c && ans(c.next)) goal.push({ label: '', text: ans(c.next) });
  if (c && ans(c.core)) goal.push({ label: 'Core Competency: ' + ans(c.core), text: ans(c.coreGoal) });
  return {
    id: st.id,
    name: displayName(st),
    first: first(st),
    initials: initials(st),
    pronouns: st.pronouns || '',
    say: a ? ans(a.say) : '',
    designations: (st.designations || [])
      .filter(code => BC_DESIGNATIONS[code])
      .map(code => code + ' ' + BC_DESIGNATIONS[code].name),
    badges: badges(st),
    flagged: !!isStudentFlagged(cid, sid),
    concerns: allObs.filter(o => isOpenConcern(o)).length,
    languages: langs ? langs.split(/,\s*/).filter(Boolean) : [],
    learnsBest: learns ? 'Learns Best ' + titleCase(learns) : '',
    note: a ? ans(a.note) : '',
    goalWhen: voiceDay((c && c.at) || (a && a.at)),
    goal,
    aboutWhen: voiceDay(a && a.at),
    about,
    observations: allObs.filter(o => inTerm(o) && hidden.indexOf(o.id) < 0).map(o => observation(cid, o, sid, ctx)),
    reflections: loaded ? reflections(cid, entries) : null,
    work: rows,
    missing: rows.filter(w => w.status === 'NS').length,
    competencies: competencies(cid, sid),
  };
}

g.Students = { list, profile, returnAsk, returnNow };
