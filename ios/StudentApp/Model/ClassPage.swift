import Foundation
import StudentAPI

/// One class, as the server sent it. Results arrive worked out and worded: nothing here works out a grade.
struct ClassPage {
  let reply: PageReply
  let today: Day

  var enrollment: String { reply.student.enrollment_id }
  var name: String { reply.course.name }
  var block: String { Self.blockWords(reply.course.block) }
  var learning: Learning? { reply.results?.learning }
  /// Missing work counts as 0 in a class with a course %; a Proficiency class leaves it out of a level.
  var missingCountsAsZero: Bool { reply.course.grading_system != "proficiency" }

  /// Every piece the server worked out, newest first, as the web page lists them.
  let pieces: [Piece]

  init(reply: PageReply, today: Day) {
    self.reply = reply
    self.today = today
    pieces = reply.assessments
      .compactMap { a in reply.results?.pieces.additionalProperties[a.id].map { Piece(assessment: a, result: $0) } }
      .enumerated()
      .sorted { x, y in
        let (a, b) = (x.element.listedOn, y.element.listedOn)
        return a == b ? x.offset < y.offset : a > b
      }
      .map(\.element)
  }

  func piece(_ id: String) -> Piece? { pieces.first { $0.id == id } }

  /// Work due today or earlier, or with no due date, and Missing: the oldest due date first.
  var toDo: [Piece] { stillToDo.filter { !isLater($0) } }
  /// Work due after today, soonest first.
  var comingUp: [Piece] { stillToDo.filter(isLater) }
  /// My Learning's list: what came back, Excused and Missing.
  var work: [Piece] { pieces.filter { $0.isMissing || !$0.isToDo } }

  private func isLater(_ piece: Piece) -> Bool { !piece.isMissing && (piece.due ?? today) > today }
  private var stillToDo: [Piece] {
    pieces.filter(\.isToDo).enumerated()
      .sorted { x, y in
        let (a, b) = (x.element.soonness, y.element.soonness)
        return a == b ? x.offset < y.offset : a < b
      }
      .map(\.element)
  }

  static func blockWords(_ block: String?) -> String {
    guard let block, !block.isEmpty else { return "" }
    return block.localizedCaseInsensitiveContains("block") ? block : "Block " + block
  }
}

struct Piece: Identifiable {
  let assessment: Assessment
  let result: PieceResult

  var id: String { assessment.id }
  var title: String { assessment.title }
  var due: Day? { Day(assessment.due_date) }
  var isMissing: Bool { result.kind == .missing }
  var isLate: Bool { assessment.status == "LATE" }
  /// Still the student's to do: not back with a grade, and not Excused.
  var isToDo: Bool { result.kind == .due || result.kind == .missing }
  var level: Int { result.result.level ?? 0 }

  /// A comment, a result or a row with something said in it: Your Feedback has something to show.
  var hasFeedback: Bool {
    if isMissing { return false }
    if result.feedbackOnly { return true }
    return result.kind != .due && (!result.result.text.isEmpty || !result.comment.isEmpty || result.rubric != nil)
  }

  fileprivate var listedOn: String { String((assessment.due_date ?? assessment.date ?? "").prefix(10)) }
  fileprivate var soonness: String { listedOn.isEmpty ? "9999-12-31" : listedOn }

  /// The line under its title: "Returned Dec 8 · Late".
  func standing(countsAsZero: Bool) -> String {
    switch result.kind {
    case .missing:
      return [due.map { "Due " + $0.short }, countsAsZero ? "counts as 0 until it’s in" : nil].joinedByDots
    case .excused where result.result.text.isEmpty:
      return ""
    default:
      return [cameBack, result.updated ? result.result.was.map { "was " + $0 } : nil, isLate ? "Late" : nil, isExcused ? "Excused" : nil]
        .joinedByDots
    }
  }

  var isExcused: Bool { result.kind == .excused }

  /// The line under the title on Your Feedback.
  var feedbackLine: String { result.feedbackOnly ? "No Grade Yet" : [cameBack, isExcused ? "Excused" : nil].joinedByDots }

  private var cameBack: String? {
    if result.updated, let day = Day(result.updatedAt) ?? Day(assessment.returned_at) { return "Updated " + day.short }
    return Day(assessment.returned_at).map { "Returned " + $0.short }
  }
}

extension [String?] {
  fileprivate var joinedByDots: String { compactMap(\.self).filter { !$0.isEmpty }.joined(separator: " · ") }
}
