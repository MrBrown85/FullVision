import Foundation
import Observation

/// How the cards and the All Students list are ordered: the data layer's own `sortStudents` modes.
enum StudentSort: String, CaseIterable, Identifiable {
  case name = "alpha"
  case proficiency, missing, lastObserved

  var id: String { rawValue }
  var title: String {
    switch self {
    case .name: "Name"
    case .proficiency: "Proficiency"
    case .missing: "Missing Work"
    case .lastObserved: "Last Observed"
    }
  }
}

/// What the Students tab reads and does. A read gives only what a screen draws; a write calls the function the phone
/// page calls, then tells the screens.
@MainActor @Observable
final class StudentsModel {
  var sort = StudentSort.name
  private(set) var list: StudentsList?
  /// Observations deleted and waiting out their Undo: left off the Profile until the delete reaches the data layer.
  private(set) var hidden: [String] = []
  private var waiting: [String: Task<Void, Never>] = [:]
  private var held: [String: (cid: String, sid: String)] = [:]

  func read(_ teacher: Teacher) async {
    guard let cid = teacher.classID else { return }
    list = try? await teacher.engine.value(StudentsList.self, StudentsReader.list(cid, sort: sort.rawValue))
  }

  func profile(_ teacher: Teacher, _ sid: String) async -> StudentProfile? {
    guard let cid = teacher.classID else { return nil }
    return try? await teacher.engine.value(
      StudentProfile.self, StudentsReader.profile(cid, sid, hidden: hidden + hidden.map(teacher.current)))
  }

  // MARK: Return

  /// The question a Return asks when it returns more than the one grade on the card, or nil when it asks nothing.
  func returnQuestion(_ teacher: Teacher, aid: String, sid: String) async -> ReturnQuestion? {
    guard let cid = teacher.classID else { return nil }
    let ask = try? await teacher.engine.value(ReturnQuestion.self, StudentsReader.returnAsk(cid, aid, sid))
    return ask.flatMap { $0.count > 1 ? $0 : nil }
  }

  func returnGrades(_ teacher: Teacher, aid: String, sid: String) async {
    guard let cid = teacher.classID else { return }
    _ = try? await teacher.engine.call(StudentsReader.returnNow(cid, aid, sid))
    teacher.changed()
  }

  // MARK: Observations

  /// One tap hides the card; the delete reaches the data layer six seconds later unless Undo comes first, or as soon
  /// as the app leaves the screen, so closing the app loses none. It keeps the class it was made in.
  func deleteObservation(_ teacher: Teacher, sid: String, id: String) {
    guard let cid = teacher.classID, !hidden.contains(id) else { return }
    hidden.append(id)
    held[id] = (cid, sid)
    teacher.changed()
    waiting[id] = Task { [weak teacher] in
      try? await Task.sleep(for: .seconds(6))
      guard !Task.isCancelled, let teacher else { return }
      await carryOut(id, teacher)
    }
  }

  func undoDelete(_ teacher: Teacher, id: String) {
    waiting[id]?.cancel()
    waiting[id] = nil
    held[id] = nil
    hidden.removeAll { $0 == id }
    teacher.changed()
  }

  /// Sends every delete still waiting its Undo.
  func flush(_ teacher: Teacher) async {
    for id in Array(held.keys) {
      waiting[id]?.cancel()
      await carryOut(id, teacher)
    }
  }

  /// The id is looked up when the delete is sent: a new observation's local id may have become the server's since.
  private func carryOut(_ id: String, _ teacher: Teacher) async {
    guard let (cid, sid) = held.removeValue(forKey: id) else { return }
    waiting[id] = nil
    let (c, s, o) = (Teacher.quote(cid), Teacher.quote(sid), Teacher.quote(id))
    _ = try? await teacher.engine.call("deleteQuickOb(\(c), \(s), resolveObservationId(\(c), \(o)))")
    hidden.removeAll { $0 == id }
    teacher.changed()
  }

  /// A follow-up added (`followUp` nil) or changed, in the data layer's own functions.
  func saveFollowUp(_ teacher: Teacher, obID: String, followUp: String?, kind: String?, text: String) async {
    guard let cid = teacher.classID else { return }
    let (ids, kindText) = (Teacher.quote(cid) + ", " + Teacher.quote(obID), kind.map(Teacher.quote) ?? "null")
    let call =
      followUp.map { "updateObservationFollowUp(\(ids), \(Teacher.quote($0)), \(kindText), \(Teacher.quote(text)))" }
      ?? "addObservationFollowUp(\(ids), \(kindText), \(Teacher.quote(text)))"
    _ = try? await teacher.engine.call(call)
    teacher.changed()
  }

  func deleteFollowUp(_ teacher: Teacher, obID: String, followUp: String) async {
    guard let cid = teacher.classID else { return }
    let call = "deleteObservationFollowUp(\(Teacher.quote(cid)), \(Teacher.quote(obID)), \(Teacher.quote(followUp)))"
    _ = try? await teacher.engine.call(call)
    teacher.changed()
  }
}
