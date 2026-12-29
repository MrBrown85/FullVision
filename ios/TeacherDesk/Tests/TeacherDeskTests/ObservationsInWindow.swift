import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

extension PageInWindow {
  /// Leaves the sample class its newest three notes of each type: a window of fifty takes a while to read out.
  static let fewNotes = """
    (() => {
      const all = getQuickObs('sci8');
      const newest = Object.values(all).flat().sort((a, b) => b.created.localeCompare(a.created));
      const kept = new Set(['strength', 'growth', 'concern', 'note']
        .flatMap(type => newest.filter(note => note.sentiment === type).slice(0, 3)));
      saveQuickObs('sci8', Object.fromEntries(
        Object.entries(all).map(([student, notes]) => [student, notes.filter(note => kept.has(note))])));
    })()
    """

  /// Observations by itself, once its first notes are up, on a model the test holds.
  static func filtering(_ mac: OneMac) async throws -> (PageInWindow, ObservationsModel) {
    let desk = try await demoDesk(mac, setUp: fewNotes)
    let model = ObservationsModel(desk, try #require(desk.classId))
    let page = PageInWindow(desk, showing: ObservationsFeed(model: model))
    try await until { model.cards.count == 12 }
    try await page.shows(Shared.hidden)
    return (page, model)
  }

  /// What the rules say of the open class now, with nothing uncovered.
  func rules(limit: Double = 50) async throws -> Rules.ObservationsPage {
    let none = Rules.NoteFilters(
      search: "", openConcerns: false, students: [], tags: [], types: [], contexts: [], date: nil, from: "", to: "")
    return try await desk.door.rules.readObservations(
      try #require(desk.classId), asked: Rules.FeedAsked(limit: limit, uncovered: [], filters: none, staying: []))
  }
}
