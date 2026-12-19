import Foundation

/// A save from a screen: the data layer's call, then the screens read again (`changed`).
extension Teacher {
  @discardableResult
  func saveObservation(_ draft: ObsDraft) async -> [String] {
    guard let classID else { return [] }
    let ids = await engine.add(draft, in: classID)
    changed()
    return ids
  }

  func editObservation(_ card: ObsCard, text: String, kind: String?, context: String?, tags: [String]) async {
    guard let classID else { return }
    await engine.update(card, text: text, kind: kind, context: context, tags: tags, in: classID)
    changed()
  }

  func deleteObservation(_ id: String, of sid: String) async {
    guard let classID else { return }
    await engine.delete(id, of: sid, in: classID)
    changed()
  }

  func flagStudent(_ sid: String) async {
    guard let classID else { return }
    await engine.flag(sid, in: classID)
    changed()
  }

  func saveStarter(_ id: String?, text: String, kind: String?, context: String?) async {
    await engine.saveStarter(id, text: text, kind: kind, context: context)
    changed()
  }

  func removeStarter(_ id: String) async {
    await engine.removeStarter(id)
    changed()
  }

  /// The words as a starter keeps them: the students' names and shorthand taken out.
  func starterText(_ draft: ObsDraft) async -> String {
    guard let classID else { return draft.text }
    return await engine.starterText(draft, in: classID) ?? draft.text
  }
}
