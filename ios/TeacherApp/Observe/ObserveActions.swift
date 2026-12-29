import Foundation
import TeacherKit

extension Teacher {
  /// Posts one observation for one student as it stands. Its `id` is for Undo.
  func post(_ words: Door.NewStarter, for student: Door.StudentId) async -> Rules.PhonePosted? {
    guard let openClass else { return nil }
    return try? await door.rules.phonePosted(openClass, studentId: student, words: words)
  }

  /// Takes back an observation just posted, for good.
  func takeBack(_ id: Door.ObservationId, from student: Door.StudentId) async {
    guard let openClass else { return }
    try? await door.deleteObservation(Door.Copy(classId: openClass, studentId: student, id: id, isForAll: nil))
    try? await door.deleteForGood()
  }

  func starters(first: Door.ObservationType? = nil) async -> Rules.PhoneStarters? {
    try? await door.rules.readPhoneStarters(first)
  }
}

extension Door.Starter {
  /// What an observation made of it says.
  var words: Door.NewStarter { Door.NewStarter(text: text, type: type, context: context, tagIds: tags.map(\.id)) }
}

extension Rules.Draft {
  static func blank(in classId: Door.ClassId) -> Self {
    Self(
      about: Rules.Subject(classId: classId, studentIds: [], workId: nil, canChange: true), text: "",
      note: Rules.Note(type: nil, context: nil, tagIds: [], assessmentId: nil, mapLineId: nil, sentence: nil),
      studentIds: [])
  }

  var isBlank: Bool { self == .blank(in: about.classId) }
}
