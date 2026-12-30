import TeacherKit

/// The boxes that are typed in.
extension Grader {
  enum Box: Hashable {
    case score, comment
    /// The line for one student of a group alone, beside the group's Overall Comment.
    case only(Door.StudentId)
    /// A comment on one criterion or competency, or one student's own there.
    case row(Door.RowId, Door.RowComment, Door.StudentId? = nil)
    case number(Door.WindowKey, Door.ReadingField)
    case reportNote
    /// The answer to a student's reflection. It goes only when it is sent.
    case answer(String)

    var isComment: Bool {
      switch self {
      case .comment, .only, .row, .reportNote, .answer: true
      case .score, .number: false
      }
    }
  }

  func line(for student: Door.StudentId) -> Rules.OwnLine? {
    shown.group?.members.first { $0.studentId == student }?.line
  }

  /// How long after the last key it saves. Nil for a box that saves only when it is left.
  func savesAfter(in box: Box) -> Double? {
    switch box {
    case .comment: shown.comment?.savesAfter
    case .only(let student): line(for: student)?.savesAfter
    default: nil
    }
  }
}
