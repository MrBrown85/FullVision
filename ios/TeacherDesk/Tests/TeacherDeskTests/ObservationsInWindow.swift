import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

extension PageInWindow {
  /// What the keyboard is on, by its name.
  var keyboardOn: String? {
    let part = spoken.window.accessibilityFocusedUIElement as? NSObject
    let name = NSSelectorFromString("accessibilityLabel")
    guard let part, part.responds(to: name) else { return nil }
    return part.perform(name)?.takeUnretainedValue() as? String
  }

  func putKeyboard(on name: String) throws {
    func named(_ part: NSObject) -> NSObject? {
      func has(_ what: String) -> Bool { part.responds(to: NSSelectorFromString(what)) }
      if has("accessibilityLabel"), part.value(forKey: "accessibilityLabel") as? String == name { return part }
      let inside = has("accessibilityChildren") ? part.value(forKey: "accessibilityChildren") as? [NSObject] : nil
      return inside?.lazy.compactMap(named).first
    }
    try #require(named(spoken.window)).setValue(true, forKey: "accessibilityFocused")
  }

  /// What the rules say of the open class now, with nothing uncovered.
  func rules(limit: Double = 50) async throws -> Rules.ObservationsPage {
    let none = Rules.NoteFilters(
      search: "", openConcerns: false, students: [], tags: [], types: [], contexts: [], date: nil, from: "", to: "")
    return try await desk.door.rules.readObservations(
      try #require(desk.classId), asked: Rules.FeedAsked(limit: limit, uncovered: [], filters: none))
  }
}
