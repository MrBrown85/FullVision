import Foundation
import Observation
import TeacherKit

/// One class's Observations as they are on screen. Every word is the page rules' (features/observations/model), read in
/// one answer. Another visit or another class has a model of its own: it starts at the newest, every private note covered.
@MainActor @Observable
final class ObservationsModel {
  /// What a read is asked for. A change in any of it reads again.
  struct Asked: Hashable {
    let version: Int
    let limit: Double
    let uncovered: Set<String>
  }

  /// How many show at first, and how many more each time (model/feed.ts, STEP).
  static let step = 50.0

  let desk: Desk
  let classId: Door.ClassId
  private(set) var shown: Rules.ObservationsPage?
  private(set) var typeNames: [Rules.ObservationType: String] = [:]
  private(set) var limit = ObservationsModel.step
  /// The private notes the teacher is showing, by card.
  private(set) var uncovered: Set<String> = []
  /// Add Observation, while it is open.
  var observing: Observing?
  /// Who was flagged from it, said once it has closed.
  private(set) var flagged: (students: [Door.Student], words: String)?
  @ObservationIgnored private var isOpening = false
  @ObservationIgnored private var hasAskedForOlder = false

  init(_ desk: Desk, _ classId: Door.ClassId) { (self.desk, self.classId) = (desk, classId) }

  var asked: Asked { Asked(version: desk.version, limit: limit, uncovered: uncovered) }
  /// This page in today's FullVision.
  var today: URL { Today.at("/observations", [URLQueryItem(name: "course", value: classId.rawValue)]) }
  var cards: [Rules.NoteCard] { shown?.feed.days.flatMap(\.cards) ?? [] }

  /// Throws when it can't be read, which the page says (Parts/PageReads.swift). What was on screen stays under that.
  func read() async throws {
    let rules = desk.door.rules
    if typeNames.isEmpty { try await readTypes(rules) }
    try await askForOlder()
    let none = Rules.NoteFilters(
      search: "", openConcerns: false, students: [], tags: [], types: [], contexts: [], date: nil, from: "", to: "")
    let asked = Rules.FeedAsked(limit: limit, uncovered: Array(uncovered), filters: none)
    let now = try await rules.readObservations(classId, asked: asked)
    if !Task.isCancelled, shown != now { shown = now }
  }

  /// Asks for the older notes this Mac may lack, once each visit, when the class is here (web/useFeed.ts, useOlder).
  private func askForOlder() async throws {
    guard !hasAskedForOlder, try await desk.door.readClassState(classId) == .here, !Task.isCancelled else { return }
    hasAskedForOlder = true
    do { try await desk.door.askForOlder(classId) } catch {
      hasAskedForOlder = false
      throw error
    }
  }

  /// A card has its type's id. The names are Add Observation's.
  private func readTypes(_ rules: Rules) async throws {
    let box = try await rules.noteShown(try await rules.openDraft(about, kept: nil))
    typeNames = Dictionary(uniqueKeysWithValues: box.types.map { ($0.id, $0.name) })
  }

  /// Covered until the teacher asks, and from the moment they press Hide, whatever the last answer held.
  func isCovered(_ card: Rules.NoteCard) -> Bool {
    card.isCovered || !card.privacy.isEmpty && !uncovered.contains(card.key)
  }

  func toggle(_ card: Rules.NoteCard) { uncovered.formSymmetricDifference([card.key]) }

  func showMore() { limit += Self.step }

  /// Asks again for a class, or its older notes, that didn't load: the door's own Try Again asks for both.
  func tryAgain() async { try? await desk.door.trySavingAgain() }

  // MARK: Add Observation

  private var about: Rules.Subject { Rules.Subject(classId: classId, studentIds: [], workId: nil, canChange: true) }

  /// The second click of a double can come before the box is up.
  func add() async {
    guard !isOpening, observing == nil else { return }
    isOpening = true
    defer { isOpening = false }
    flagged = nil
    observing = await Observing.open(about, desk)
  }

  func added(_ note: Observing) async {
    guard !note.flagged.isEmpty, let words = try? await desk.door.rules.flaggedWords(note.flagged) else { return }
    flagged = (note.flagged, words)
  }

  /// Who to take the flag off is known at the press: the message can go before anything else runs.
  func unflag() {
    guard let students = flagged?.students else { return }
    flagged = nil
    Task { for student in students { try? await desk.door.setFlagged(classId, studentId: student.id, flagged: false) } }
  }

  func forgetFlagged() { flagged = nil }
}
