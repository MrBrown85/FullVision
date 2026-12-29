import Foundation
import TeacherKit

/// Post and Save. Each gives true when the composer can let go of the draft.
extension Bulletins {
  private var door: Door { teacher.door }

  /// A sentence when it cannot go as it is, else ''.
  private func problem(with draft: BulletinDraft, in classId: Door.ClassId) async -> String {
    (try? await door.problemWith(classId, words: draft.asWords, pages: draft.pageCounts)) ?? ""
  }

  func post(_ draft: BulletinDraft) async -> Bool {
    guard !draft.busy, let classId else { return false }
    draft.busy = true
    defer { draft.busy = false }
    let problem = await problem(with: draft, in: classId)
    guard problem.isEmpty else {
      draft.message = problem
      return false
    }
    let words = draft.asWords
    guard !draft.files.isEmpty else {
      // Words only: it shows as Not Sent Yet, and the box empties at once. One refused comes back.
      posted(draft, in: classId)
      Task {
        let answer = try? await door.rules.phoneBulletinPosted(classId, words: words, files: [])
        guard answer?.isDone != true else { return }
        // Refused, it is kept as not posted, and the composer looks for it. Never kept at all, its words come back into
        // the box, unless new ones are in it.
        let isKept = (try? await door.rules.readNotPosted(classId).isEmpty) == false
        if !isKept, written[classId]?.isEmpty ?? true {
          draft.message = answer.map(\.why) ?? "Your bulletin was not posted. Try again."
          written[classId] = draft
        }
        boxTurn += 1
      }
      return true
    }
    guard let files = try? await draft.handOver(to: door),
      let answer = try? await door.rules.phoneBulletinPosted(classId, words: words, files: files)
    else {
      draft.message = "This was not posted. Try again."
      return false
    }
    guard answer.isDone else {
      draft.message = answer.why
      return false
    }
    // The phone keeps their pages with the post until they have gone.
    try? await door.letGoOfFiles(files)
    posted(draft, in: classId)
    return true
  }

  private func posted(_ draft: BulletinDraft, in classId: Door.ClassId) {
    if written[classId] === draft { written[classId] = nil }
    letGo(classId)
    boxTurn += 1
  }

  /// Save sends only what changed. With no file added or taken off, the composer closes at once and the change waits to
  /// go; one refused puts its sentence on the bubble and the edit back in the box.
  func save(_ draft: BulletinDraft) async -> Bool {
    guard !draft.busy, let id = draft.editing?.id, let classId else { return false }
    let problem = await problem(with: draft, in: classId)
    guard problem.isEmpty else {
      draft.message = problem
      return false
    }
    notes[id] = nil
    edits[id] = nil
    guard !draft.files.isEmpty || !draft.removed.isEmpty else {
      Task {
        let answer = try? await door.rules.phoneBulletinChanged(
          classId, id: id, words: draft.asWords, added: [], removed: [])
        guard answer?.isDone != true else { return }
        draft.message = ["Your edit was not saved.", answer?.why ?? ""].filter { !$0.isEmpty }.joined(separator: " ")
        (edits[id], notes[id]) = (draft, draft.message)
      }
      return true
    }
    // With today's server a file needs a connection, so the composer stays until it has it all.
    draft.busy = true
    defer { draft.busy = false }
    guard let files = try? await draft.handOver(to: door),
      let answer = try? await door.rules.phoneBulletinChanged(
        classId, id: id, words: draft.asWords, added: files, removed: draft.removed)
    else {
      draft.message = "Your edit was not saved. Try again."
      edits[id] = draft
      return false
    }
    try? await door.letGoOfFiles(files.filter { !answer.added.contains($0) })
    guard answer.isDone else {
      // What has gone is not sent again.
      draft.files.removeAll { file in file.held.map { !answer.added.contains($0) } ?? false }
      draft.message = answer.why.isEmpty ? "Your edit was not saved. Try again." : answer.why
      edits[id] = draft
      return false
    }
    return true
  }

  // MARK: The box

  /// The new bulletin's box for this class, as it was left.
  func box() -> BulletinDraft {
    guard let classId else { return BulletinDraft() }
    if let draft = written[classId] { return draft }
    let draft = kept(classId)
    written[classId] = draft
    return draft
  }

  /// What the composer holds: a sent bulletin being edited, else this class's new one. Read again when the box turns.
  var composing: BulletinDraft {
    _ = boxTurn
    return editing ?? box()
  }

  /// Puts a sent bulletin in the composer. An edit that was not saved comes back into it.
  func edit(_ id: Door.BulletinId) async {
    if let draft = edits[id] {
      editing = draft
    } else if let classId, let was = (try? await door.rules.readBulletinToEdit(classId, id: id)) ?? nil {
      editing = BulletinDraft(editing: .init(id: id, was: was))
    }
  }

  func notPosted() async -> [Rules.BulletinNotPosted] {
    guard let classId else { return [] }
    return (try? await door.rules.readNotPosted(classId)) ?? []
  }

  func dropNotPosted(_ key: String) async {
    guard let classId else { return }
    try? await door.dropReturned(classId, key: key)
  }
}
