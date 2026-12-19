import Foundation
import Observation

/// What the student has open. Demo Mode only, until the app signs in with a card.
@MainActor @Observable
final class Session {
  enum Section: Hashable { case bulletins, assignments, learning, reflect }

  var section: Section = .assignments
  var grading: DemoClass.Grading { didSet { load() } }
  /// A piece Assignments should bring into view.
  var bringUp: String?
  private(set) var pages: [ClassPage] = []
  private var enrollment: String?
  private var opened: Set<String> = []

  init(grading: DemoClass.Grading = .proficiency) {
    self.grading = grading
    load()
  }

  var page: ClassPage? { pages.first { $0.enrollment == enrollment } ?? pages.first }
  var firstName: String { page?.reply.student.first_name ?? "" }

  func switchClass(to enrollment: String) {
    self.enrollment = enrollment
    bringUp = nil
  }

  /// A blue dot: it came back and the student has not opened it.
  func isNew(_ piece: Piece) -> Bool {
    piece.result.kind == .back && piece.result.unseen && !piece.result.result.text.isEmpty && !opened.contains(piece.id)
  }
  var newCount: Int { page?.work.filter(isNew).count ?? 0 }
  func open(_ piece: Piece) { opened.insert(piece.id) }

  /// Missing work on My Learning opens its card on Assignments.
  func showOnAssignments(_ piece: Piece) {
    section = .assignments
    bringUp = piece.id
  }

  private func load() { pages = (try? DemoClass.pages(grading)) ?? [] }
}
