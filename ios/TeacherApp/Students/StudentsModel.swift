import Foundation
import Observation
import TeacherKit

extension Rules.PhoneOrder {
  var title: String {
    switch self {
    case .name: "Name"
    case .proficiency: "Proficiency"
    case .missing: "Missing Work"
    case .lastObserved: "Last Observed"
    }
  }
}

/// A student's Profile, and what the teacher has noticed about them.
struct Profile: Equatable {
  let student: Rules.PhoneProfile
  let seen: Rules.PhoneNotes
}

/// What the Students tab reads and does, all of it through the door. The door tells the screens of a change.
@MainActor @Observable
final class StudentsModel {
  var sort = Rules.PhoneOrder.name
  private(set) var list: Rules.PhoneCards?
  /// The observation deleted a moment ago.
  let undo = ObservationUndo()
  /// The private notes showing on a Profile, by key.
  var uncovered: Set<String> = []

  func toggleWords(_ key: String) { uncovered.formSymmetricDifference([key]) }

  func read(_ teacher: Teacher) async {
    guard let classId = teacher.openClass else { return }
    list = try? await teacher.door.rules.readPhoneCards(classId, order: sort)
  }

  func profile(_ teacher: Teacher, _ id: Door.StudentId) async -> Profile? {
    guard let classId = teacher.openClass,
      let student = (try? await teacher.door.rules.readPhoneProfile(classId, studentId: id)) ?? nil,
      let seen = try? await teacher.door.rules.readPhoneNotes(
        classId, studentId: id, uncovered: uncovered.sorted())
    else { return nil }
    return Profile(student: student, seen: seen)
  }

  /// Asks the server for what students sent since, which the screens read as it comes.
  func look(_ teacher: Teacher) async {
    guard let classId = teacher.openClass else { return }
    try? await teacher.door.lookForSent(classId)
  }

  // MARK: Return

  /// What a Return asks when it returns more than the one grade on the card, or nil when it asks nothing.
  func asks(_ teacher: Teacher, _ id: Door.AssessmentId, for student: Door.StudentId) async -> Rules.PhoneReturn? {
    guard let classId = teacher.openClass else { return nil }
    return (try? await teacher.door.rules.askPhoneReturn(classId, studentId: student, id: id)) ?? nil
  }

  func returnGrades(_ teacher: Teacher, _ id: Door.AssessmentId, for student: Door.StudentId) async {
    guard let classId = teacher.openClass else { return }
    _ = try? await teacher.door.returnGrades(classId, assessmentId: id, studentIds: [student])
  }

  // MARK: Observations

  /// A follow-up added (`id` nil) or changed.
  func saveFollowUp(
    _ teacher: Teacher, on note: Rules.NoteCard, id: Door.FollowUpId?, kind: Door.FollowUpKind?, text: String
  ) async {
    guard let classId = teacher.openClass else { return }
    _ = try? await teacher.door.saveFollowUp(
      classId, observationId: note.id, id: id, words: Door.FollowUpWords(kind: kind, text: text))
  }

  func deleteFollowUp(_ teacher: Teacher, on note: Rules.NoteCard, id: Door.FollowUpId) async {
    guard let classId = teacher.openClass else { return }
    _ = try? await teacher.door.deleteFollowUp(classId, observationId: note.id, id: id)
  }
}
