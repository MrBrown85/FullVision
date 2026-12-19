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
  @ObservationIgnored private var installed: ObjectIdentifier?

  func read(_ teacher: Teacher) async {
    guard let cid = teacher.classID, await install(teacher) else { return }
    list = try? await teacher.engine.value(StudentsList.self, StudentsReader.list(cid, sort: sort.rawValue))
  }

  func profile(_ teacher: Teacher, _ sid: String) async -> StudentProfile? {
    guard let cid = teacher.classID, await install(teacher) else { return nil }
    return try? await teacher.engine.value(
      StudentProfile.self, StudentsReader.profile(cid, sid, hidden: hidden))
  }

  private func install(_ teacher: Teacher) async -> Bool {
    let engine = ObjectIdentifier(teacher.engine)
    if installed == engine { return true }
    guard (try? await teacher.engine.call(StudentsReader.install)) != nil else { return false }
    installed = engine
    return true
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

  /// One tap hides the card; the delete reaches the data layer six seconds later unless Undo comes first.
  func deleteObservation(_ teacher: Teacher, sid: String, id: String) {
    guard let cid = teacher.classID, !hidden.contains(id) else { return }
    hidden.append(id)
    teacher.changed()
    waiting[id] = Task { [weak teacher] in
      try? await Task.sleep(for: .seconds(6))
      guard !Task.isCancelled, let teacher else { return }
      let call = "deleteQuickOb(\(Teacher.quote(cid)), \(Teacher.quote(sid)), \(Teacher.quote(id)))"
      _ = try? await teacher.engine.call(call)
      hidden.removeAll { $0 == id }
      waiting[id] = nil
      teacher.changed()
    }
  }

  func undoDelete(_ teacher: Teacher, id: String) {
    waiting[id]?.cancel()
    waiting[id] = nil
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
