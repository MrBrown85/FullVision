import Foundation
import Observation
import TeacherKit

/// One class's Assignments as they are on screen. Every word is the page rules' (features/assignments/model), read in
/// one answer. Another visit or another class has a model of its own, with every card closed.
@MainActor @Observable
final class AssignmentsModel {
  let desk: Desk
  let classId: Door.ClassId
  private(set) var shown: Rules.WorkList?
  /// What the teacher has opened on this visit.
  @ObservationIgnored private var asked = Rules.WorkAsked(open: [], isUngroupedShown: false)
  @ObservationIgnored private var reads = ReadOrder()
  /// The last press, until what it does is on screen.
  @ObservationIgnored private var last: Task<Void, Never>?

  init(_ desk: Desk, _ classId: Door.ClassId) { (self.desk, self.classId) = (desk, classId) }

  /// The class's work is on its way.
  var isComing: Bool {
    guard let shown else { return true }
    return shown.empty == nil && shown.folders.isEmpty && shown.loose.isEmpty
  }

  func read() async {
    let read = reads.start()
    guard let now = try? await desk.door.rules.readWorkList(classId, asked: asked), reads.take(read) else { return }
    if shown != now { shown = now }
  }

  func press(_ card: Rules.WorkCard) {
    inTurn { [self] in
      // As it is now: the server may have named it, or the press before closed it.
      let cards = (shown?.folders.flatMap(\.cards) ?? []) + (shown?.loose ?? [])
      guard let card = cards.first(where: { $0.key == card.key }) else { return }
      asked = try await desk.door.rules.pressCard(asked, id: card.id)
    }
  }

  func press(_ folder: Rules.WorkFolder) {
    inTurn { [self] in
      guard let folder = shown?.folders.first(where: { $0.key == folder.key }) else { return }
      asked = try await desk.door.rules.pressFolder(asked, folder: folder)
      try await desk.door.keepFolderClosed(classId, key: folder.key, isClosed: folder.isOpen)
    }
  }

  /// One press at a time, each on what the last one left, so two quick ones both count.
  private func inTurn(_ act: @escaping @MainActor () async throws -> Void) {
    last = Task { [last] in
      await last?.value
      try? await act()
      await read()
    }
  }

  /// Asks again for a class that didn't load.
  func tryAgain() { Task { try? await desk.door.trySavingAgain() } }

  // MARK: Today's FullVision, where work is made, graded and changed

  func today(open card: Rules.WorkCard) -> URL { today(URLQueryItem(name: "open", value: card.id.rawValue)) }
  var newAssessment: URL { today(URLQueryItem(name: "new", value: "1")) }
  var newQuiz: URL { today() }

  private func today(_ more: URLQueryItem...) -> URL {
    Today.at("/assignments", [URLQueryItem(name: "course", value: classId.rawValue)] + more)
  }
}
