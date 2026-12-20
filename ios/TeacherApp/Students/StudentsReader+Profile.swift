import Foundation

// The JavaScript below is the phone page's own wording, laid out as it is there, so it is not wrapped to 120.
// swiftlint:disable line_length

extension StudentsReader {
  /// One student's Profile, as teacher-mobile/student-detail.ts and shared/obs-card.ts word it.
  static let profile = #"""
    (() => {
      const voiceDay = iso => {
        if (!iso) return '';
        const t = new Date(String(iso).length === 10 ? iso + 'T12:00:00' : iso);
        return isNaN(t) ? '' : t.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });
      };
      const coreLabel = id => (getCoreCompetency(id) || { label: id }).label;
      const answer = (q, v) => {
        if (!v) return '';
        if (q.kind === 'scale4') {
          const j = v.json || {};
          const levels = j.levels || {};
          const why = j.why && typeof j.why === 'object' ? j.why : {};
          const ids = (q.core_ids || []).length ? q.core_ids : Object.keys(levels);
          return ids.filter(k => levels[k] || why[k])
            .map(k => coreLabel(k) + ': ' + (CONFIDENCE_LABELS[levels[k]] || 'No step') + (why[k] ? '. ' + why[k] : '')).join('\n');
        }
        if (q.kind === 'core_pick' && v.text) return coreLabel(String(v.text).trim());
        if (/^(rating|date|ranking|likert|section)$/.test(q.kind)) return StudentVoice.answerText(q, v);
        if (Array.isArray(v.json)) return v.json.filter(x => String(x || '').trim()).join(', ');
        if (v.text != null && String(v.text).trim()) return String(v.text);
        return v.num != null ? String(v.num) : '';
      };
      const ans = it => (it && it.v ? answer(it.q, it.v) : '');
      const titleCase = text =>
        String(text).replace(/[A-Za-z']+/g, (w, at) =>
          at > 0 && /^(a|an|the|of|in|on|to|and|or|at|by|for)$/i.test(w) ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1));
      const day = ob => ob.date || (ob.created || '').slice(0, 10);

      const voiceOf = (cid, sid) => {
        const loaded = StudentVoice.loaded(cid);
        const entries = loaded ? StudentVoice.entries(cid, sid) : [];
        return { entries, voice: loaded ? StudentVoice.profile(entries) : null, loaded };
      };

      const reflections = (cid, entries) => {
        const answered = [];
        const rows = [];
        entries.forEach(e => {
          const qa = e.items.map(it => ({ label: it.q.prompt || '', text: it.q.teacher_only ? '' : ans(it) })).filter(x => x.text);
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
        const list = getObservationFollowUps(cid, ob.id);
        const year = new Date().getFullYear();
        return {
          items: list.map(f => {
            const ymd = f.date || (f.created || '').slice(0, 10);
            const d = new Date(ymd + 'T12:00:00');
            const opt = { month: 'short', day: 'numeric' };
            if (d.getFullYear() !== year) opt.year = 'numeric';
            return { id: f.id, kind: f.kind || '', kindLabel: f.kind ? OBS_FOLLOW_UP_KINDS[f.kind].label : '', text: f.text || '',
              date: isNaN(d) ? '' : d.toLocaleDateString('en-CA', opt) };
          }),
          resolved: isObservationResolved(ob) && ob.sentiment === 'concern',
          kinds: kinds.map(k => ({ key: k, label: OBS_FOLLOW_UP_KINDS[k].label })),
        };
      };

      const observation = (cid, ob, sid, ctx) => {
        const when = (() => {
          const d = new Date(ob.created || day(ob) + 'T12:00:00');
          const o = { weekday: 'short', month: 'short', day: 'numeric' };
          if (d.getFullYear() !== new Date().getFullYear()) o.year = 'numeric';
          const date = new Intl.DateTimeFormat('en-CA', o).format(d);
          const time = ob.created ? new Intl.DateTimeFormat('en-CA', { hour: 'numeric', minute: '2-digit' }).format(d) : '';
          return isNaN(d) ? 'Invalid Date' : time ? date + ' · ' + time : date;
        })();
        const others = (ctx.same[(ob.text || '').trim() + '|' + (ob.created || '').slice(0, 16)] || [])
          .filter(x => x !== sid).map(x => ctx.names[x]).filter(Boolean);
        const withText = !others.length ? '' : others.length === 1 ? 'with ' + others[0]
          : others.length === 2 ? 'with ' + others[0] + ' and ' + others[1]
          : others.length === 3 ? 'with ' + others[0] + ', ' + others[1] + ' and ' + others[2]
          : 'with ' + others[0] + ', ' + others[1] + ' and ' + (others.length - 2) + ' others';
        const ac = ob.assignmentContext;
        const linked = !!(ac && (ac.assessmentId || ac.assessmentTitle));
        const title = !ac ? '' : ac.assessmentTitle || ((getAssignedAssessments(cid).find(a => a.id === ac.assessmentId) || {}).title || '');
        const quotedTerms = ctx.quoted[sid + '|' + ob.id];
        const quoted = !quotedTerms ? '' : !ctx.hasTerms || !quotedTerms.length ? 'Quoted'
          : quotedTerms.length === 1 ? 'Quoted in Report ' + quotedTerms[0]
          : 'Quoted in Reports ' + quotedTerms.slice(0, -1).join(', ') + ' and ' + quotedTerms[quotedTerms.length - 1];
        const tag = ob.competencyId && getTagById(cid, ob.competencyId);
        const sentiment = OBS_SENTIMENTS[ob.sentiment];
        return {
          id: ob.id, sid, kind: ob.sentiment || '', kindLabel: sentiment ? sentiment.label : '', text: ob.text || '', when, withText,
          private: isReflectionObservation(ob) ? 'From a reflection. Not used in reports.' : isPrivateObservation(ob) ? 'Private' : '',
          context: ob.context && OBS_CONTEXTS[ob.context] ? OBS_CONTEXTS[ob.context].label : '',
          assessment: linked ? title || 'Assessment' : '',
          competency: ob.competencyId ? (tag ? tag.label || tag.text || tag.code || '' : '') || 'Competency' : '',
          tags: (ob.dims || []).map(t => resolveTag(t).label), quoted,
          follow: followUps(cid, ob), open: isOpenConcern(ob),
        };
      };

      const obsContext = cid => {
        const same = {};
        const all = getAllQuickObs(cid);
        all.forEach(o => {
          const k = (o.text || '').trim() + '|' + (o.created || '').slice(0, 16);
          same[k] = same[k] || [];
          if (same[k].indexOf(o.studentId) < 0) same[k].push(o.studentId);
        });
        const names = {};
        getStudents(cid).forEach(s => (names[s.id] = displayName(s)));
        const quoted = {};
        const ratings = getTermRatings(cid) || {};
        Object.keys(ratings).forEach(sid => {
          const byTerm = ratings[sid] || {};
          Object.keys(byTerm).forEach(termId => {
            const m = String(termId).match(/(\d+)$/);
            (byTerm[termId] && byTerm[termId].mentionObs || []).forEach(id => {
              const k = sid + '|' + id;
              quoted[k] = quoted[k] || [];
              if (m && quoted[k].indexOf(Number(m[1])) < 0) quoted[k].push(Number(m[1]));
            });
          });
        });
        return { same, names, quoted, hasTerms: getReportingTerms(cid).length > 0 };
      };

      const sectionOf = (cid, sid, sec) => {
        const prof = getSectionProficiency(cid, sid, sec.id);
        const change = evidenceChange(sectionCountedEvidence(cid, sid, sec.id));
        const assessments = getAssignedAssessments(cid);
        const scores = [];
        sec.tags.forEach(tag => getTagScores(cid, sid, tag.id).forEach(s => { if (s.score > 0) scores.push(s); }));
        scores.sort((a, b) => (a.date || '').localeCompare(b.date || '') || samePieceDateOrder(cid, a.assessmentId, b.assessmentId));
        const recent = scores.slice(-5).map(s => {
          const a = assessments.find(x => x.id === s.assessmentId);
          return { title: a ? a.title : '', date: s.date, shortDate: FVSCards.short(s.date), score: s.score, level: roundLevel(s.score),
            word: PROF_LABELS[roundLevel(s.score)], dot: s.level ? formatScoreLevel(s.level, s.mod) : String(s.score) };
        });
        let insight = null;
        if (change) {
          const w = PROF_LABELS;
          insight = change.same ? { kind: 'same', text: 'Consistently **' + w[change.first] + '** across ' + change.count + ' assessments' }
            : change.dir > 0 ? { kind: 'up', text: 'Improving from **' + w[change.first] + '** → **' + w[change.last] + '**' }
            : change.dir < 0 ? { kind: 'down', text: 'Dropped from **' + w[change.first] + '** → **' + w[change.last] + '**' } : null;
        } else if (!scores.length) {
          const ids = new Set(sec.tags.map(t => t.id));
          const statuses = getAssignmentStatuses(cid);
          const by = { NS: 0, EXC: 0, open: 0 };
          assessments.filter(a => (a.tagIds || []).some(t => ids.has(t))).forEach(a => {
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
        const l = prof > 0 && sec.tags[0] ? CompetencyWording.lines(sec.tags[0], Math.max(1, Math.min(4, roundLevel(prof)))) : null;
        const word = l ? levelWord(cid, prof) : '';
        return { id: sec.id, name: sec.shortName || sec.name, level: roundLevel(prof), text: formatLevel(cid, prof), recent, insight,
          nowLabel: 'Now' + (word ? ' · ' + word : ''), now: l ? l.descriptor : '', next: l ? l.next : '' };
      };

      const competencies = (cid, sid) => {
        const grouped = getGroupedSections(cid);
        const groups = [];
        if (grouped.groups.length) {
          grouped.groups.forEach(gi => {
            if (!gi.sections.length) return;
            const prof = getGroupProficiency(cid, sid, gi.group.id);
            groups.push({ name: gi.group.label || gi.group.name, note: folderAverageNote(cid, gi.group) || '', level: roundLevel(prof),
              text: formatLevel(cid, prof), sections: gi.sections.map(s => sectionOf(cid, sid, s)) });
          });
          if (grouped.ungrouped.length) groups.push({ name: '', note: '', level: 0, text: '', sections: grouped.ungrouped.map(s => sectionOf(cid, sid, s)) });
        } else groups.push({ name: '', note: '', level: 0, text: '', sections: getSections(cid).map(s => sectionOf(cid, sid, s)) });
        return groups;
      };

      const work = (cid, sid) => {
        const statuses = getAssignmentStatuses(cid);
        return FVSCards.newest(cid, getAssignedAssessments(cid).filter(a => FVSCards.inYear(cid, a))).map(a => {
          const cell = assessmentCellValue(cid, sid, a);
          return { aid: a.id, title: a.title, status: statuses[sid + ':' + a.id] || '', text: FVSCards.cellText(cell, a), level: cell.level > 0 ? cell.level : 0,
            date: FVSCards.short(a.date), category: showsCategoryBadge(cid, a) ? getAssessmentCategoryName(cid, a) : '' };
        });
      };

      const profile = (cid, sid, hidden = []) => {
        const st = getStudents(cid).find(s => s.id === sid);
        if (!st) return null;
        const term = typeof getActiveTerm === 'function' ? getActiveTerm(cid) : null;
        const rows = work(cid, sid);
        const inTerm = ob => !term || !term.startsOn || !term.endsOn || (day(ob).slice(0, 10) >= term.startsOn && day(ob).slice(0, 10) <= term.endsOn);
        const allObs = getStudentQuickObs(cid, sid);
        const ctx = obsContext(cid);
        const { entries, voice, loaded } = voiceOf(cid, sid);
        const a = voice && voice.about;
        const c = voice && voice.checkin;
        const first = displayNameFirst(st) || displayName(st);
        const say = a ? ans(a.say) : '';
        const langs = a ? ans(a.languages) : '';
        const learns = a ? ans(a.learns) : '';
        const body = [];
        if (a) [['Good At', ans(a.goodAt)], ['Hard Right Now', ans(a.hard)], ['Outside School', ans(a.outside)]]
          .concat((a.rest || []).map(it => [it.q.prompt || '', ans(it)])).forEach(p => { if (p[1]) body.push({ label: p[0], text: p[1] }); });
        const goal = [];
        if (a && ans(a.goal)) goal.push({ label: '', text: ans(a.goal) });
        if (c && ans(c.status)) goal.push({ label: '', text: ans(c.status), chip: true });
        if (c && ans(c.next)) goal.push({ label: '', text: ans(c.next) });
        if (c && ans(c.core)) goal.push({ label: 'Core Competency: ' + ans(c.core), text: ans(c.coreGoal) });
        return {
          id: st.id, name: displayName(st), first, initials: FVSCards.initials(st), pronouns: st.pronouns || '', say,
          designations: (st.designations || []).filter(code => BC_DESIGNATIONS[code]).map(code => code + ' ' + BC_DESIGNATIONS[code].name),
          badges: FVSCards.badges(st),
          flagged: !!isStudentFlagged(cid, sid),
          concerns: allObs.filter(o => isOpenConcern(o)).length,
          languages: langs ? langs.split(/,\s*/).filter(Boolean) : [],
          learnsBest: learns ? 'Learns Best ' + titleCase(learns) : '',
          note: a ? ans(a.note) : '',
          goalWhen: voiceDay((c && c.at) || (a && a.at)), goal,
          aboutWhen: voiceDay(a && a.at), about: body,
          observations: allObs.filter(o => inTerm(o) && hidden.indexOf(o.id) < 0).map(o => observation(cid, o, sid, ctx)),
          reflections: loaded ? reflections(cid, entries) : null,
          work: rows, missing: rows.filter(w => w.status === 'NS').length,
          competencies: competencies(cid, sid),
        };
      };
      return { profile };
    })()
    """#
}
// swiftlint:enable line_length
