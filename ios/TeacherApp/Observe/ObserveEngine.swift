import Foundation
import TeacherKit

/// What Observe and Sweep ask of the data layer: the calls the phone page makes (teacher-mobile/tab-observe.ts and
/// sweep.ts), and nothing worked out here. Each takes the class's id and answers with only what the screen draws.
extension Engine {
  func read<T: Decodable>(_ type: T.Type, _ js: String) async -> T? { try? await value(type, js) }

  func feed(_ cid: String, filter: String, looked: String = "", limit: Int) async -> ObsFeed? {
    await read(
      ObsFeed.self,
      """
      (() => {
        const cid = \(quote(cid)), filter = \(quote(filter)), ctx = ObsCard.context(cid);
        const kindLabel = k => (OBS_SENTIMENTS[k] ? OBS_SENTIMENTS[k].label : null);
        const plain = s => String(s || '').normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase();
        const looked = plain(\(quote(looked))).split(/\\s+/).filter(Boolean);
        const has = o => {
          const p = ObsCard.parts(o, ctx), tags = (o.dims || []).map(key => resolveTag(key).label);
          const all = plain([p.name, o.text, p.context, p.assessment, kindLabel(o.sentiment), ...tags].join(' '));
          return looked.every(word => all.includes(word));
        };
        const all = getAllQuickObs(cid).filter(o => filter === 'all'
          || (filter.startsWith('student:') ? o.studentId === filter.slice(8) : o.sentiment === filter.slice(10)))
          .filter(o => !looked.length || has(o));
        return { total: all.length, cards: all.slice(0, \(limit)).map(ob => {
          const p = ObsCard.parts(ob, ctx);
          return { id: ob.id, sid: ob.studentId, name: p.name, withText: p.withText, quoted: p.quoted,
            isPrivate: p.private, context: p.context, contextKey: ob.context || null, assessment: p.assessment,
            text: ob.text, sentiment: ob.sentiment || null, kindLabel: kindLabel(ob.sentiment),
            quotedNote: p.quoted && ((p.quoted === 'Quoted' ? 'Quoted in a report' : p.quoted)
              + '. Changes here show in ' + (/Reports /.test(p.quoted) ? 'those reports.' : 'that report.')),
            created: ob.created || '', day: ObsCard.obDay(ob),
            tags: (ob.dims || []).map(key => ({ key, label: resolveTag(key).label })),
            followUps: getObservationFollowUps(cid, ob.id).length };
        }) };
      })()
      """)
  }

  func students(_ cid: String) async -> [ObsStudent]? {
    await read(
      [ObsStudent].self,
      """
      (() => { const cid = \(quote(cid));
        // The phone page's avatar colour and initials (teacher-mobile/components.ts, avatarColor and avatarInitials).
        const color = id => { let h = 0; for (let i = 0; i < id.length; i++) h = (h << 5) - h + id.charCodeAt(i);
          return _AVATAR_COLORS[Math.abs(h) % _AVATAR_COLORS.length]; };
        return sortStudents(getStudents(cid).slice(), 'alpha').map(s => ({ id: s.id,
          first: displayNameFirst(s), name: displayName(s),
          color: color(s.id),
          initials: ((s.preferred || s.firstName || '').charAt(0) + (s.lastName || '').charAt(0)).toUpperCase(),
          flagged: isStudentFlagged(cid, s.id) }));
      })()
      """)
  }

  /// The four kinds, in the web's order (`OBS_SENTIMENTS`).
  func kinds() async -> [Choice]? {
    await read([Choice].self, "Object.entries(OBS_SENTIMENTS).map(([id, v]) => ({ id, title: v.label }))")
  }

  /// The students picked, as the phone page words them: two names, or a count.
  func who(_ ids: [String], in cid: String) async -> String? {
    await read(
      String.self,
      """
      (() => { const by = Object.fromEntries(getStudents(\(quote(cid))).map(s => [s.id, s]));
        const names = \(parsed(ids)).map(id => by[id]).filter(Boolean).map(s => {
          const first = displayNameFirst(s); return s.lastName ? first + ' ' + s.lastName.charAt(0) + '.' : first; });
        return names.length <= 2 ? names.join(', ') : names.length + ' students'; })()
      """)
  }

  func options(_ cid: String) async -> ObsOptions? {
    await read(
      ObsOptions.self,
      """
      (() => { const cid = \(quote(cid));
        const title = s => String(s).replace(/(^|\\s)(?!(?:and|of|to|the|a|in|for|on|with)\\b)([a-z])/g,
          (m, sp, ch) => sp + ch.toUpperCase());
        const group = (items, pick) => items.reduce((out, it) => {
          if (it.type === 'section') out.push({ label: title(it.label), items: [] });
          else (out[out.length - 1] ||= { label: '', items: [] }).items.push(pick(it));
          return out; }, []);
        return {
          tags: group(ObsCapture.tagMenuItems(cid), t => ({ id: t.key, title: t.label })),
          competencies: group(ObsCapture.competencyItems(cid), c => ({ id: c.id, title: c.label })),
          assessments: (getAssignedAssessments(cid) || []).map(a => (
            { id: a.id, title: a.title || 'Untitled', detail: a.date || null })),
          contexts: Object.entries(OBS_CONTEXTS).map(([k, v]) => ({ id: k, title: title(v.label) })) };
      })()
      """)
  }

  /// The teacher's starters, most used first; with the chosen kind's first when Sweep asks (`sortStarters`).
  func starters(kind: String? = nil) async -> Starters? {
    await read(
      Starters.self,
      """
      (() => {
        const own = getObservationTemplatesByUse().filter(t => t && t.text);
        const items = (own.length ? own : OBS_STARTER_SUGGESTIONS).map((t, i) => ({
          key: own.length ? t.id : 'suggested-' + i, text: t.text, sentiment: t.sentiment || null,
          kindLabel: OBS_SENTIMENTS[t.sentiment] ? OBS_SENTIMENTS[t.sentiment].label : null,
          context: t.context || null, dims: t.dims || [],
          tags: (t.dims || []).map(key => ({ key, label: resolveTag(key).label })) }));
        return { suggested: !own.length, items: MSweep._helpers.sortStarters(items, \(quote(kind))) };
      })()
      """)
  }

  func sweep(_ cid: String, after: String? = nil) async -> SweepState? {
    await read(
      SweepState.self,
      """
      (() => {
        const cid = \(quote(cid)), H = MSweep._helpers, day = getTodayStr(), obs = getAllQuickObs(cid);
        const students = sortStudents(getStudents(cid).slice(), 'alpha'), names = H.tileNames(students);
        const order = H.readOrder(), done = H.doneSet(obs, day), skipped = H.readSkipped(cid, day);
        const ids = H.orderIds(students, order, H.lastObserved(obs)), by = {};
        students.forEach(s => (by[s.id] = s));
        const count = ids.filter(id => done[id]).length;
        const left = ids.filter(id => !done[id] && skipped[id]).length;
        return { order, count, heading: count + ' of ' + ids.length + ' Observed Today',
          ending: count === ids.length ? 'Everyone has an observation today'
            : 'No one left. ' + left + (left === 1 ? ' student' : ' students') + ' skipped for today.',
          tiles: ids.map(id => ({ id, name: names[id], full: displayName(by[id]), first: displayNameFirst(by[id]),
            done: !!done[id], skipped: !!skipped[id] })),
          next: \(quote(after)) ? H.nextStudent(ids, done, skipped, \(quote(after))) : null };
      })()
      """)
  }

  /// @name, #tag and !type in the words, read as the phone page's sheet reads them.
  func shorthand(_ draft: ObsDraft, in cid: String) async -> ObsDraft {
    let parsed = await read(
      ObsDraft.self,
      """
      (() => { const cid = \(quote(cid)), d = \(parsed(draft));
        const p = ObsCapture._helpers.parseShorthand(d.text,
          { students: ObsCapture._helpers.studentList(cid), tags: ObsCapture.tagMenuItems(cid) });
        return { ...d, text: p.text.trim(), sentiment: p.sentiment || d.sentiment || null,
          students: [...new Set([...d.students, ...p.studentIds])], tags: [...new Set([...d.tags, ...p.dims])] };
      })()
      """)
    return parsed ?? draft
  }

  func starterText(_ draft: ObsDraft, in cid: String) async -> String? {
    await read(
      String.self,
      """
      ObsCapture._helpers.starterText(\(quote(draft.text)),
        { students: ObsCapture._helpers.studentList(\(quote(cid))), tags: ObsCapture.tagMenuItems(\(quote(cid))) },
        \(parsed(draft.students))).text
      """)
  }

  // MARK: Saves

  /// Saves one observation for each student, as the phone page's sheet does. `complete` is true only when each
  /// student got an id; if a save stops partway, `saved` names the students who did get theirs and `problem` says
  /// why, in the phone page's words (a full phone, or an error).
  func add(_ draft: ObsDraft, in cid: String) async -> ObsSaved {
    let saved = await read(
      ObsSaved.self,
      """
      (() => { const cid = \(quote(cid)), d = \(parsed(draft)), saved = [];
        let starter = d.starter || null, problem = null, thrown = false;
        try {
          if (d.saveStarter) {
            const made = addObservationTemplate(null,
              { text: d.text.trim(), sentiment: d.sentiment, context: d.context, dims: d.tags });
            if (made) starter = made.id;
          }
          const ac = d.assessment ? { assessmentId: d.assessment.id, assessmentTitle: d.assessment.title } : null;
          const link = d.competency ? { competencyId: d.competency, level: null } : null;
          for (const sid of d.students) {
            const before = new Set(getStudentQuickObs(cid, sid).map(o => o.id));
            const ok = addQuickOb(cid, sid, d.text, d.tags.slice(), d.sentiment, d.context, ac && { ...ac }, link,
              starter);
            const made = getStudentQuickObs(cid, sid).find(o => !before.has(o.id));
            if (ok === false) {
              problem = "Couldn't save — local storage full. Try again after freeing space.";
              break;
            }
            if (!made) { problem = 'Failed to save — try again'; thrown = true; break; }
            saved.push({ sid, id: made.id });
          }
        } catch (e) { problem = 'Failed to save — try again'; thrown = true; }
        return { saved, complete: saved.length === d.students.length, starter, problem, thrown };
      })()
      """)
    return saved ?? ObsSaved()
  }

  func update(_ card: ObsCard, _ changes: ObsChanges, in cid: String) async {
    _ = try? await call(
      """
      updateQuickOb(\(quote(cid)), \(quote(card.sid)), resolveObservationId(\(quote(cid)), \(quote(card.id))),
        \(parsed(changes)))
      """)
  }

  func delete(_ id: String, of sid: String, in cid: String) async {
    _ = try? await call(
      "deleteQuickOb(\(quote(cid)), \(quote(sid)), resolveObservationId(\(quote(cid)), \(quote(id))))")
  }

  /// A student flagged so a concern stays in view (toggleFlag saves it as `update_enrollment`).
  func flag(_ sid: String, in cid: String) async {
    _ = try? await call(
      "isStudentFlagged(\(quote(cid)), \(quote(sid))) || toggleFlag(\(quote(cid)), \(quote(sid)))")
  }

  func setSkipped(_ sid: String, _ on: Bool, in cid: String) async {
    _ = try? await call(
      """
      (() => { const H = MSweep._helpers, cid = \(quote(cid)), day = getTodayStr(), skipped = H.readSkipped(cid, day);
        if (\(on)) skipped[\(quote(sid))] = true; else delete skipped[\(quote(sid))];
        H.writeSkipped(cid, day, skipped); })()
      """)
  }

  func setOrder(_ order: String) async {
    _ = try? await call("localStorage.setItem('gb-sweep-order', \(quote(order)))")
  }

  // MARK: Starters

  func saveStarter(_ id: String?, text: String, kind: String?, context: String?) async {
    let row = ["text": text, "sentiment": kind, "context": context] as [String: String?]
    _ = try? await call(
      id.map { "updateObservationTemplate(null, \(quote($0)), \(parsed(row)))" }
        ?? "addObservationTemplate(null, \(parsed(row)))")
  }

  func removeStarter(_ id: String) async {
    _ = try? await call("removeObservationTemplate(null, \(quote(id)))")
  }
}
