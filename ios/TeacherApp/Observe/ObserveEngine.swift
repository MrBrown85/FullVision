import Foundation

/// What Observe and Sweep ask of the data layer: the calls the phone page makes (teacher-mobile/tab-observe.ts and
/// sweep.ts), and nothing worked out here. Each takes the class's id and answers with only what the screen draws.
extension Engine {
  func read<T: Decodable>(_ type: T.Type, _ js: String) async -> T? { try? await value(type, js) }

  func feed(_ cid: String, filter: String, limit: Int) async -> ObsFeed? {
    await read(
      ObsFeed.self,
      """
      (() => {
        const cid = \(literal(cid)), filter = \(literal(filter)), ctx = ObsCard.context(cid);
        const all = getAllQuickObs(cid).filter(o => filter === 'all' || o.sentiment === filter.slice(10));
        return { total: all.length, cards: all.slice(0, \(limit)).map(ob => {
          const p = ObsCard.parts(ob, ctx);
          return { id: ob.id, sid: ob.studentId, name: p.name, withText: p.withText, quoted: p.quoted,
            isPrivate: p.private, context: p.context, contextKey: ob.context || null, assessment: p.assessment,
            text: ob.text, sentiment: ob.sentiment || null, created: ob.created || '', day: ObsCard.obDay(ob),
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
      (() => { const cid = \(literal(cid));
        return sortStudents(getStudents(cid).slice(), 'alpha').map(s => ({ id: s.id,
          first: s.preferred || s.firstName || displayName(s), name: displayName(s), flagged: isStudentFlagged(cid, s.id) }));
      })()
      """)
  }

  func options(_ cid: String) async -> ObsOptions? {
    await read(
      ObsOptions.self,
      """
      (() => { const cid = \(literal(cid));
        const title = s => String(s).replace(/(^|\\s)(?!(?:and|of|to|the|a|in|for|on|with)\\b)([a-z])/g,
          (m, sp, ch) => sp + ch.toUpperCase());
        const group = (items, pick) => items.reduce((out, it) => {
          if (it.type === 'section') out.push({ label: title(it.label), items: [] });
          else (out[out.length - 1] ||= { label: '', items: [] }).items.push(pick(it));
          return out; }, []);
        return {
          tags: group(ObsCapture.tagMenuItems(cid), t => ({ id: t.key, title: t.label })),
          competencies: group(ObsCapture.competencyItems(cid), c => ({ id: c.id, title: c.label })),
          assessments: (getAssignedAssessments(cid) || []).map(a => ({ id: a.id, title: a.title || 'Untitled', detail: a.date || null })),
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
          context: t.context || null, dims: t.dims || [],
          tags: (t.dims || []).map(key => ({ key, label: resolveTag(key).label })) }));
        return { suggested: !own.length, items: MSweep._helpers.sortStarters(items, \(literal(kind))) };
      })()
      """)
  }

  func sweep(_ cid: String, after: String? = nil) async -> SweepState? {
    await read(
      SweepState.self,
      """
      (() => {
        const cid = \(literal(cid)), H = MSweep._helpers, day = getTodayStr(), obs = getAllQuickObs(cid);
        const students = sortStudents(getStudents(cid).slice(), 'alpha'), names = H.tileNames(students);
        const order = H.readOrder(), done = H.doneSet(obs, day), skipped = H.readSkipped(cid, day);
        const ids = H.orderIds(students, order, H.lastObserved(obs)), by = {};
        students.forEach(s => (by[s.id] = s));
        return { order, count: ids.filter(id => done[id]).length,
          tiles: ids.map(id => ({ id, name: names[id], full: displayName(by[id]), done: !!done[id], skipped: !!skipped[id] })),
          next: \(literal(after)) ? H.nextStudent(ids, done, skipped, \(literal(after))) : null };
      })()
      """)
  }

  /// @name, #tag and !type in the words, read as the phone page's sheet reads them.
  func shorthand(_ draft: ObsDraft, in cid: String) async -> ObsDraft {
    let parsed = await read(
      ObsDraft.self,
      """
      (() => { const cid = \(literal(cid)), d = \(literal(draft));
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
      ObsCapture._helpers.starterText(\(literal(draft.text)), { students: ObsCapture._helpers.studentList(\(literal(cid))),
        tags: ObsCapture.tagMenuItems(\(literal(cid))) }, \(literal(draft.students))).text
      """)
  }

  // MARK: Saves

  /// Saves one observation for each student, as the phone page's sheet does, and gives back the new ids.
  func add(_ draft: ObsDraft, in cid: String) async -> [String] {
    let ids = await read(
      [String].self,
      """
      (() => { const cid = \(literal(cid)), d = \(literal(draft));
        let starter = d.starter || null;
        if (d.saveStarter) {
          const made = addObservationTemplate(null, { text: d.text.trim(), sentiment: d.sentiment, context: d.context, dims: d.tags });
          if (made) starter = made.id;
        }
        const ac = d.assessment ? { assessmentId: d.assessment.id, assessmentTitle: d.assessment.title } : null;
        const link = d.competency ? { competencyId: d.competency, level: null } : null;
        return d.students.map(sid => {
          const before = new Set(getStudentQuickObs(cid, sid).map(o => o.id));
          addQuickOb(cid, sid, d.text, d.tags.slice(), d.sentiment, d.context, ac && { ...ac }, link, starter);
          const made = getStudentQuickObs(cid, sid).find(o => !before.has(o.id));
          return made ? made.id : '';
        });
      })()
      """)
    return ids ?? []
  }

  func update(_ card: ObsCard, text: String, kind: String?, context: String?, tags: [String], in cid: String) async {
    let changes = ["text": text, "sentiment": kind, "context": context] as [String: String?]
    _ = try? await call(
      """
      updateQuickOb(\(literal(cid)), \(literal(card.sid)), resolveObservationId(\(literal(cid)), \(literal(card.id))),
        { ...\(literal(changes)), dims: \(literal(tags)) })
      """)
  }

  func delete(_ id: String, of sid: String, in cid: String) async {
    _ = try? await call(
      "deleteQuickOb(\(literal(cid)), \(literal(sid)), resolveObservationId(\(literal(cid)), \(literal(id))))")
  }

  /// A student flagged so a concern stays in view (toggleFlag saves it as `update_enrollment`).
  func flag(_ sid: String, in cid: String) async {
    _ = try? await call(
      "isStudentFlagged(\(literal(cid)), \(literal(sid))) || toggleFlag(\(literal(cid)), \(literal(sid)))")
  }

  func setSkipped(_ sid: String, _ on: Bool, in cid: String) async {
    _ = try? await call(
      """
      (() => { const H = MSweep._helpers, cid = \(literal(cid)), day = getTodayStr(), skipped = H.readSkipped(cid, day);
        if (\(on)) skipped[\(literal(sid))] = true; else delete skipped[\(literal(sid))];
        H.writeSkipped(cid, day, skipped); })()
      """)
  }

  func setOrder(_ order: String) async {
    _ = try? await call("localStorage.setItem('gb-sweep-order', \(literal(order)))")
  }

  // MARK: Starters

  func saveStarter(_ id: String?, text: String, kind: String?, context: String?) async {
    let row = ["text": text, "sentiment": kind, "context": context] as [String: String?]
    _ = try? await call(
      id.map { "updateObservationTemplate(null, \(literal($0)), \(literal(row)))" }
        ?? "addObservationTemplate(null, \(literal(row)))")
  }

  func removeStarter(_ id: String) async {
    _ = try? await call("removeObservationTemplate(null, \(literal(id)))")
  }
}
