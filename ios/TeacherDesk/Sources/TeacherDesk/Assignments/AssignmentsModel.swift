import Foundation
import Observation
import TeacherKit

/// One class's Assignments as they are on screen. Every word is the page rules' (features/assignments/model), read in
/// one answer. Another visit or another class has a model of its own, with every card closed.
@MainActor @Observable
final class AssignmentsModel {
  /// What the page is read for. A change in it reads again.
  struct Asked: Hashable {
    let version: Int
    let presses: Int
  }
  private enum Press { case card(String), folder(String) }

  let desk: Desk
  let classId: Door.ClassId
  private(set) var shown: Rules.WorkList?
  private var presses = 0
  /// The headings pressed and not yet folded, by key.
  @ObservationIgnored private var waiting: [Press] = []
  /// What the teacher has opened on this visit.
  @ObservationIgnored private var open = Rules.WorkAsked(open: [], isUngroupedShown: false)
  @ObservationIgnored private var last: Task<Void, any Error>?

  init(_ desk: Desk, _ classId: Door.ClassId) { (self.desk, self.classId) = (desk, classId) }

  var asked: Asked { Asked(version: desk.version, presses: presses) }

  /// The class's work is on its way.
  var isComing: Bool {
    guard let shown else { return true }
    return shown.empty == nil && shown.folders.isEmpty && shown.loose.isEmpty
  }

  func press(_ card: Rules.WorkCard) { press(.card(card.key)) }
  func press(_ folder: Rules.WorkFolder) { press(.folder(folder.key)) }
  private func press(_ press: Press) {
    waiting.append(press)
    presses += 1
  }

  /// One read at a time, and each press on what the last one left, so two quick ones both count.
  func read() async throws {
    let read = Task { [last] in
      _ = await last?.result
      repeat {
        if !waiting.isEmpty { try await fold(waiting.removeFirst()) }
        let now = try await desk.door.rules.readWorkList(classId, asked: open)
        if shown != now { shown = now }
      } while !waiting.isEmpty
    }
    last = read
    try await read.value
  }

  private func fold(_ press: Press) async throws {
    guard let shown else { return }
    let rules = desk.door.rules
    switch press {
    case .card(let key):
      let cards = shown.folders.flatMap(\.cards) + shown.loose
      guard let card = cards.first(where: { $0.key == key }) else { return }
      open = try await rules.pressCard(open, id: card.id)
    case .folder(let key):
      guard let folder = shown.folders.first(where: { $0.key == key }) else { return }
      open = try await rules.pressFolder(open, folder: folder)
      try await desk.door.keepFolderClosed(classId, key: key, isClosed: folder.isOpen)
    }
  }

  /// Asks again for a class that didn't load.
  func tryAgain() { Task { try? await desk.door.trySavingAgain() } }

  // MARK: Today's FullVision, where work is made, graded and changed

  func today(open card: Rules.WorkCard) -> URL { today(URLQueryItem(name: "open", value: card.id.rawValue)) }
  /// None while the class may not make one: the page and the Class menu both go by this.
  var newAssessment: URL? { shown?.mayMake == true ? today(URLQueryItem(name: "new", value: "1")) : nil }
  var newQuiz: URL { today() }

  private func today(_ more: URLQueryItem...) -> URL {
    Today.at("/assignments", [URLQueryItem(name: "course", value: classId.rawValue)] + more)
  }
}
