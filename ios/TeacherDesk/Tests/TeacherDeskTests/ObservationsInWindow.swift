import AppKit
import SwiftUI
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The Observations page in a window, read and pressed as VoiceOver does.
@MainActor
final class ObservationsInWindow {
  let desk: Desk
  private(set) var spoken: SpokenWindow!
  /// The addresses its links opened.
  private(set) var opened: [String] = []
  /// The page on screen.
  private(set) var model: ObservationsModel?

  init(_ desk: Desk, look: NSAppearance.Name = .aqua, size: NSSize = NSSize(width: 1440, height: 900)) {
    self.desk = desk
    desk.place = .page(.observations)
    let opens = OpenURLAction { [weak self] url in
      self?.opened.append(url.absoluteString)
      return .handled
    }
    let view = Place { [weak self] in self?.model = $0 }
      .environment(desk).environment(\.openURL, opens).environment(\.controlActiveState, .key)
    spoken = SpokenWindow(view, look: look)
    spoken.window.setContentSize(size)
  }

  static func demo(_ mac: OneMac) async throws -> ObservationsInWindow {
    let desk = try mac.desk()
    await desk.open()
    if desk.phase == .signIn { await desk.startDemo() }
    return ObservationsInWindow(desk)
  }

  static func signedIn(_ mac: OneMac) async throws -> ObservationsInWindow {
    ObservationsInWindow(try await mac.signedIn())
  }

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

  func close() { spoken.close() }

  /// What the rules say of the open class now, with nothing uncovered.
  func rules(limit: Double = 50) async throws -> Rules.ObservationsPage {
    let none = Rules.NoteFilters(
      search: "", openConcerns: false, students: [], tags: [], types: [], contexts: [], date: nil, from: "", to: "")
    return try await desk.door.rules.readObservations(
      try #require(desk.classId), asked: Rules.FeedAsked(limit: limit, uncovered: [], filters: none))
  }

  func shows(_ words: String, _ at: SourceLocation = #_sourceLocation) async throws {
    for _ in 0..<1000 where !has(words) { try await Task.sleep(for: .milliseconds(20)) }
    #expect(has(words), "\(words) is not in \(spoken.words)", sourceLocation: at)
  }
  func has(_ words: String) -> Bool { spoken.words.contains { $0.contains(words) } }
}

/// Where the page goes in the frame, until Frame/DeskWindow.swift has its place.
private struct Place: View {
  let opened: (ObservationsModel) -> Void
  @Environment(Desk.self) private var desk

  var body: some View {
    if desk.place == .page(.observations), let classId = desk.classId {
      Visit(model: ObservationsModel(desk, classId), opened: opened).id(classId)
    }
  }

  private struct Visit: View {
    @State var model: ObservationsModel
    let opened: (ObservationsModel) -> Void

    var body: some View { ObservationsFeed(model: model).onAppear { opened(model) } }
  }
}
