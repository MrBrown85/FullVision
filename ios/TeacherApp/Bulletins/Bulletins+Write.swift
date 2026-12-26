import Foundation

/// Post and Save, as the phone page's Write a Bulletin does them (tab-bulletins.ts, postWritten; bulletins-edit.ts,
/// save). Each gives true when the composer can let go of it.
extension Bulletins {
  private struct Posted: Decodable {
    let ok: Bool
    let message: String?
  }

  private func says(_ script: String) async -> String? {
    (try? await teacher.engine.value(String.self, script)) ?? nil
  }

  func post(_ draft: BulletinDraft) async -> Bool {
    guard !draft.busy else { return false }
    draft.busy = true
    defer { draft.busy = false }
    let cid = cid
    if let problem = await says(draft.problem()), !problem.isEmpty {
      draft.message = problem
      return false
    }
    let script =
      "postBulletin(\(Teacher.quote(cid)), \(draft.script), \(draft.filesScript(teacher.engine)), { queue: true })"
    // Words only: it waits in the outbox as Not Sent Yet, and the box empties at once. One refused comes back.
    let posted = {
      if self.written[cid] === draft { self.written[cid] = nil }
      self.letGo(cid)
      self.boxTurn += 1
    }
    guard !draft.files.isEmpty else {
      posted()
      Task {
        do {
          _ = try await teacher.engine.call(script)
        } catch {
          // It never reached the outbox: the words come back into the box, unless new ones are in it.
          if written[cid]?.isEmpty ?? true {
            written[cid] = draft
            boxTurn += 1
          }
          draft.message = "Your bulletin was not posted. Try again."
        }
        teacher.changed()
      }
      return true
    }
    let out = try? await teacher.engine.value(Posted.self, script)
    teacher.changed()
    guard out?.ok == true else {
      draft.message = out?.message ?? "This was not posted. Try again."
      return false
    }
    posted()
    return true
  }

  /// Save sends only what changed. With no file added or taken off, the sheet closes at once and the change waits in
  /// the outbox; one refused puts its sentence on the bubble and the edit back in the box.
  func save(_ draft: BulletinDraft) async -> Bool {
    guard !draft.busy, let item = draft.editing else { return false }
    let cid = cid
    let patch: String?
    do {
      patch = try await teacher.engine.call(draft.patch(cid))
    } catch {
      draft.message = "Your edit could not be read. Try again."
      return false
    }
    guard let patch else {
      // The data layer no longer has it: deleted from another device while Edit was open.
      edits[item.id] = nil
      return true
    }
    let hasFiles = !draft.files.isEmpty || !draft.removed.isEmpty
    guard patch != "{}" || hasFiles else {
      edits[item.id] = nil
      return true
    }
    let kept = item.files.filter { !draft.removed.contains($0.id) }.map(\.pages)
    if let problem = await says(draft.problem(kept)), !problem.isEmpty {
      draft.message = problem
      return false
    }
    notes[item.id] = nil
    let (course, id) = (Teacher.quote(cid), Teacher.quote(item.id))
    guard hasFiles else {
      edits[item.id] = nil
      Task {
        let out = await send("editBulletin(\(course), \(id), \(patch)).then(\(BulletinScript.outcome))")
        guard !out.ok, out.gone != true else { return }
        draft.message = out.message.isEmpty ? "Your edit was not saved." : "Your edit was not saved. " + out.message
        (edits[item.id], notes[item.id]) = (draft, draft.message)
      }
      return true
    }
    // A file needs a connection, so the sheet stays until the server has it all.
    draft.busy = true
    defer { draft.busy = false }
    let adds = draft.filesScript(teacher.engine)
    let removes = BulletinDraft.json(draft.removed)
    let out = await send(
      "saveBulletinChanges(\(course), \(id), \(patch), \(adds), \(removes)).then(\(BulletinScript.outcome))")
    guard out.ok else {
      draft.message = out.message.isEmpty ? "Your edit was not saved. Try again." : out.message
      edits[item.id] = draft
      return false
    }
    edits[item.id] = nil
    return true
  }

  // MARK: The box

  /// The new bulletin's box for this class, as it was left.
  func box() -> BulletinDraft {
    if let draft = written[cid] { return draft }
    let draft = kept(cid)
    written[cid] = draft
    return draft
  }

  /// What the composer holds: a sent bulletin being edited, else this class's new one. Read again when the box turns.
  var composing: BulletinDraft {
    _ = boxTurn
    return editing ?? box()
  }

  /// The box for Edit: an edit that was not saved comes back into it.
  func box(editing item: BulletinItem) -> BulletinDraft { edits[item.id] ?? BulletinDraft(editing: item) }

  func returned() async -> [ReturnedBulletin] {
    (try? await teacher.engine.value([ReturnedBulletin].self, BulletinScript.returned(cid))) ?? []
  }

  func dropReturned(_ key: String) async {
    _ = try? await teacher.engine.call(BulletinScript.dropReturned(cid, key))
  }
}
