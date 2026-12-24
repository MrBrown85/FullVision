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

  /// Observations by itself, once its first notes are up, on a model the test holds. `all` is every sample note.
  static func filtering(_ mac: OneMac, all: Bool = false) async throws -> (PageInWindow, ObservationsModel) {
    let desk = try await demoDesk(mac, setUp: all ? nil : fewNotes)
    let model = ObservationsModel(desk, try #require(desk.classId))
    let page = PageInWindow(desk, showing: ObservationsFeed(model: model))
    try await until { model.cards.count == (all ? 50 : 12) }
    try await page.shows(all ? Rules.ObservationsLabels.showMore : Shared.hidden)
    return (page, model)
  }

  var keyboardOn: String? { spoken.window.keyboardOn }

  var searchBox: NSTextField? { spoken.window.contentView?.all(NSTextField.self).first { $0.isEditable } }
  var isTyping: Bool { searchBox?.currentEditor().map { $0 === spoken.window.firstResponder } == true }

  /// Types at the end of Search, giving it the keyboard first if it hasn't got it. No other test types until this page
  /// is closed.
  func type(_ text: String) async throws {
    try await TypingTurn.take(spoken.window)
    let box = try #require(searchBox)
    if !isTyping { spoken.window.makeFirstResponder(box) }
    let editor = try #require(box.currentEditor() as? NSTextView)
    editor.insertText(text, replacementRange: NSRange(location: editor.string.utf16.count, length: 0))
  }

  /// What the rules say of the open class now, with nothing uncovered.
  func rules(limit: Double = 50) async throws -> Rules.ObservationsPage {
    let none = Rules.NoteFilters(
      search: "", openConcerns: false, students: [], tags: [], types: [], contexts: [], date: nil, from: "", to: "")
    return try await desk.door.rules.readObservations(
      try #require(desk.classId), asked: Rules.FeedAsked(limit: limit, uncovered: [], filters: none, staying: []))
  }
}

extension NSWindow {
  /// What the keyboard is on, by its name.
  var keyboardOn: String? {
    let part = accessibilityFocusedUIElement as? NSObject
    let name = NSSelectorFromString("accessibilityLabel")
    guard let part, part.responds(to: name) else { return nil }
    return part.perform(name)?.takeUnretainedValue() as? String
  }
}
