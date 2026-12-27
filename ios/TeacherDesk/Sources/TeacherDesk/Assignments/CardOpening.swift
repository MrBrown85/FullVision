import Foundation
import Observation
import TeacherKit

/// A folder or card between the press and its opening: its arrow turns at the press, and so does a folder
/// open. What a card needs is read while the pointer is still coming down on it, so it opens with everyone in it.
@MainActor @Observable
final class CardOpening {
  /// What was pressed and is not drawn yet, by its key, and whether it is to be open.
  private(set) var turned: [String: Bool] = [:]
  /// The same for a folder's cards, which follow its arrow: drawn with it, they hold it up.
  private(set) var followed: [String: Bool] = [:]
  /// How wide the last open card was: the next is drawn to fit from the start.
  @ObservationIgnored var width: CGFloat = 0
  @ObservationIgnored private var early: [Door.AssessmentId: (Asked, Rules.OpenCard)] = [:]

  /// All a card's grading depends on.
  struct Asked: Equatable {
    let version: Int
    let student: Door.StudentId?
    let byCompetency: [Door.AssessmentId]
    let students: [Door.StudentId]?

    init(_ version: Int, _ asked: Rules.WorkAsked, _ card: Rules.WorkCard) {
      (self.version, student, byCompetency, students) = (version, asked.student, asked.byCompetency, card.students)
    }
  }

  func press(_ key: String, isOpen: Bool) {
    turned[key] = !(turned[key] ?? isOpen)
    Task {
      try? await Task.sleep(for: .milliseconds(8))
      if let isOpen = turned[key] { followed[key] = isOpen }
    }
  }
  func isDrawn() { if !turned.isEmpty { (turned, followed) = ([:], [:]) } }

  func keep(_ card: Rules.OpenCard, of id: Door.AssessmentId, for asked: Asked) { early = [id: (asked, card)] }
  func early(_ id: Door.AssessmentId, for asked: Asked) -> Rules.OpenCard? {
    early[id].flatMap { $0.0 == asked ? $0.1 : nil }
  }
}

extension AssignmentsModel {
  /// The pointer rests on a closed card.
  func readEarly(_ card: Rules.WorkCard) async {
    try? await Task.sleep(for: .milliseconds(60))
    guard !Task.isCancelled, !card.isOpen, !card.isDraft, let ask else { return }
    let asked = CardOpening.Asked(desk.version, ask, card)
    guard opening.early(card.id, for: asked) == nil else { return }
    let now = try? await rules.readOpenCard(classId, assessmentId: card.id, asked: ask, shown: card.students)
    if let now { opening.keep(now, of: card.id, for: asked) }
  }
}
