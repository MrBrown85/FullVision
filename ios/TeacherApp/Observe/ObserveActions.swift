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
}
