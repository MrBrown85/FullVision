import Foundation

// The JavaScript below is the phone page's own wording, laid out as it is there, so it is not wrapped to 120.
// swiftlint:disable line_length

extension StudentsReader {
  /// The class's cards: each student's level, work and To Grade, as teacher-mobile/student-card.ts and grade-photos.ts word them.
  static let cards = #"""
    (() => {
      const short = d => {
        const t = new Date(String(d).slice(0, 10) + 'T00:00:00');
        return d && !isNaN(t) ? t.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' }) : '';
      };
      const cellText = (cell, a) =>
        cell.kind === 'points'
          ? formatPoints(cell.value) + '/' + formatPoints(cell.outOf || pieceTotal(a) || 100) + ' · ' +
            formatPointsPercent(cell.value, cell.outOf || pieceTotal(a) || 100)
          : cell.text;
      const result = (cid, sid, a) => {
        const cell = assessmentCellValue(cid, sid, a);
        if (cell.status === 'NS') return { text: 'Missing', level: 0 };
        if (cell.status === 'EXC') return { text: 'Excused', level: 0 };
        if (cell.kind === 'complete')
          return { text: cell.mark === 'complete' ? 'Complete' : 'Incomplete', level: cell.mark === 'complete' ? 3 : 1 };
        if (cell.kind === 'points')
          return { text: formatPoints(cell.value) + ' / ' + formatPoints(cell.outOf || pieceTotal(a) || 100), level: cell.level || 0 };
        if (cell.kind === 'level' || (cell.kind === 'dibels' && cell.text !== '—')) return { text: cell.text, level: cell.level || 0 };
        return null;
      };
      const newest = (cid, list) =>
        list.slice().sort((a, b) => (b.date || '').localeCompare(a.date || '') || samePieceDateOrder(cid, b.id, a.id));
      const inYear = (cid, a) => typeof assessmentInYearToDate !== 'function' || assessmentInYearToDate(cid, a);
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
      /* The work shown for a student: on a One per Group piece the group's, whoever sent it (grade-photos.ts, work). */
      const workIn = (cid, sid, aid) => {
        if (!getStudentWorkGroup(cid, sid, aid)) return getStudentSubmission(cid, sid, aid);
        const subs = getGroupSubmissions(cid, sid, aid);
        if (!subs.length) return null;
        const first = subs.slice().sort((x, y) => (String(x.sent_at || x.created_at) < String(y.sent_at || y.created_at) ? -1 : 1))[0];
        return {
          group: true, sender: first.enrollment_id, sent_by: first.sent_by, sent_at: first.sent_at, created_at: first.created_at,
          on_paper: subs.every(x => x.on_paper), files: getGroupWorkFiles(cid, sid, aid),
        };
      };
      const photoWords = (cid, sub) => {
        const n = (sub.files || []).length;
        const words = WritingWork.words(sub, n + (n === 1 ? ' photo' : ' photos'), 0);
        const rec = BuildFlags.on('recordings') && RecordingData.of(cid, String(sub.assessment_id), String(sub.enrollment_id));
        if (!rec || !rec.parts || !rec.parts.length || rec.status === 'none' || rec.status === 'draft') return words;
        const head = 'Recording · ' + RecordingOver.length(cid, String(sub.assessment_id), rec);
        return n > 0 || sub.writing ? head + ' · ' + words : head;
      };
      const sentLine = (cid, sub) => {
        if (!sub) return '';
        if (sub.on_paper) return 'Handed in on paper';
        const when = sub.sent_at || sub.created_at;
        const day = when ? formatShortDate(String(when).slice(0, 10)) : '';
        if (!sub.group) return 'Sent' + (day ? ' ' + day : '') + ' · ' + photoWords(cid, sub);
        const by = sub.sent_by === 'teacher' ? null : getStudents(cid).find(s => s.id === sub.sender);
        const last = by ? String(by.lastName || '').trim() : '';
        return (by ? 'Sent by ' + displayNameFirst(by) + (last ? ' ' + last.charAt(0) + '.' : '') : 'Added by you') +
          ' for the group' + (day ? ', ' + day : '') + ' · ' + photoWords(cid, sub);
      };
      const toGrade = (cid, st) => {
        if (!GraderWork.workOnInClass(cid)) return [];
        const rows = [];
        getAssignedAssessments(cid).forEach(a => {
          if (!GraderWork.workOn(cid, a)) return;
          const state = GraderWork.workStateOf(cid, a.id, st.id);
          if (state === 'tograde') {
            rows.push({ aid: a.id, title: a.title, grade: true, missing: false, date: a.date || '', line: sentLine(cid, workIn(cid, st.id, a.id)) });
          } else if (state === 'notin') {
            const due = a.dueDate || a.due_date || a.date;
            const missing = getAssignmentStatus(cid, st.id, a.id) === 'NS';
            rows.push({ aid: a.id, title: a.title, grade: false, missing, date: a.date || '', line: (missing ? 'Missing' : 'Not In') + (due ? ' · Due ' + formatShortDate(String(due).slice(0, 10)) : '') });
          }
        });
        return rows.sort((x, y) => (x.grade !== y.grade ? (x.grade ? -1 : 1) : String(y.date).localeCompare(String(x.date))));
      };
      const drafts = (cid, st) => {
        if (!holdsGrades(cid)) return [];
        return getAssignedAssessments(cid)
          .filter(a => GraderWork.draftsIn(cid, a.id, [st.id]).length > 0)
          .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
          .map(a => {
            const cell = assessmentCellValue(cid, st.id, a);
            const grade = cell.kind === 'complete' ? (cell.mark === 'complete' ? 'Complete' : 'Incomplete')
              : cell.kind === 'points' || cell.kind === 'level' ? cellText(cell, a) : '';
            return { aid: a.id, title: a.title, grade };
          });
      };

      const card = (cid, st, pieces, letter) => {
        const grade = studentGradeSummary(cid, st.id);
        const overall = getOverallProficiency(cid, st.id);
        const lv = letter ? 0 : roundLevel(overall);
        const word = letter ? grade.text || '' : levelWord(cid, overall);
        const rows = pieces.map(a => ({ a, r: result(cid, st.id, a) })).filter(p => p.r);
        const statuses = getAssignmentStatuses(cid);
        const grades = studentGradeBadges(cid, st.id);
        return {
          id: st.id, name: displayName(st), first: displayNameFirst(st) || displayName(st), initials: initials(st),
          pronouns: st.pronouns || '', badges: badges(st),
          search: [st.firstName, st.lastName, st.preferred, fullName(st), displayNameWithLast(st)].filter(Boolean).join(' ').toLowerCase(),
          missing: getAssignedAssessments(cid).filter(a => statuses[st.id + ':' + a.id] === 'NS').length,
          gradePills: [grades.prof, grades.letter].filter(Boolean).map(g => ({ text: g.text, level: g.level || 0 })),
          level: word ? { word, bars: lv, level: grade.level || lv } : null,
          pieceCount: rows.length,
          pieces: rows.slice(0, 5).map(p => ({ aid: p.a.id, title: p.a.title, text: p.r.text, level: p.r.level })),
          toGrade: toGrade(cid, st),
          drafts: drafts(cid, st),
        };
      };

      const list = (cid, mode) => {
        const pieces = newest(cid, getAssignedAssessments(cid).filter(a => inYear(cid, a)));
        const letter = courseGradeMode(cid) === 'letter';
        const students = sortStudents(getStudents(cid), mode, cid).map(st => card(cid, st, pieces, letter));
        PhotoExpiry.load();
        const quiet = PhotoExpiry.lines(Date.now()).map(l => ({ cid: l.cid, text: l.text }));
        return { students, photoLines: quiet.slice(0, 3), photoMore: Math.max(0, quiet.length - 3) };
      };

      /* A Return on a card (teacher-mobile/tab-grade.ts, returnFromCard): the drafts it returns, with the question it asks
         when that is more than the one grade on the card. */
      const returnAsk = (cid, aid, sid) => {
        const waiting = holdsGrades(cid) ? GraderWork.draftsReturned(cid, aid, [sid]) : [];
        return {
          count: waiting.length, question: GradeState.returnQuestion(waiting.length),
          message: GradeState.draftsSentence(cid, waiting) + QuizPiece.leftOut(cid, aid, [sid]),
          button: GradeState.returnNGraded(waiting.length),
        };
      };
      const returnNow = (cid, aid, sid) => {
        if (!holdsGrades(cid)) return false;
        const waiting = GraderWork.draftsIn(cid, aid, [sid]);
        if (!waiting.length) return false;
        Grader.returnGrades(cid, aid, GradeState.returnTogether(cid, aid, waiting));
        return true;
      };

      return { list, short, cellText, result, newest, inYear, badges, initials, holdsGrades, returnAsk, returnNow };
    })()
    """#
}
// swiftlint:enable line_length
