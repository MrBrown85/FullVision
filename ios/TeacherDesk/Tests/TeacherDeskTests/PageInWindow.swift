import AppKit
import SwiftUI
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The app's window on one page, read and pressed as VoiceOver does. What only one page needs is an extension in that
/// page's own tests.
@MainActor
final class PageInWindow {
  let desk: Desk
  private(set) var spoken: SpokenWindow!
  /// The addresses its links opened.
  private(set) var opened: [String] = []

  /// `view` is what the window shows, for a page read by itself.
  init(
    _ desk: Desk, showing view: some View, look: NSAppearance.Name = .aqua,
    size: NSSize = NSSize(width: 1440, height: 900)
  ) {
    self.desk = desk
    let opens = OpenURLAction { [weak self] url in
      self?.opened.append(url.absoluteString)
      return .handled
    }
    // Drawn as it is with the teacher in it, though no window of a test's ever is in front: blue buttons are blue.
    let drawn = view.environment(desk).environment(\.openURL, opens).environment(\.controlActiveState, .key)
    spoken = SpokenWindow(drawn, look: look)
    spoken.window.setContentSize(size)
  }

  /// The whole app at `place`, or where it already is.
  convenience init(
    _ desk: Desk, at place: Place? = nil, look: NSAppearance.Name = .aqua,
    size: NSSize = NSSize(width: 1440, height: 900)
  ) {
    if let place { desk.place = place }
    self.init(desk, showing: DeskWindow(desk: desk), look: look, size: size)
  }

  /// The app open in Demo Mode. `setUp` is run in the data layer first, to give the sample class what it lacks.
  static func demoDesk(_ mac: OneMac, setUp: String? = nil) async throws -> Desk {
    let desk = try mac.desk()
    await desk.open()
    if desk.phase == .signIn { await desk.startDemo() }
    if let setUp { _ = try await desk.door.engine.call(setUp) }
    return desk
  }

  static func demo(_ mac: OneMac, at place: Place, setUp: String? = nil) async throws -> PageInWindow {
    PageInWindow(try await demoDesk(mac, setUp: setUp), at: place)
  }

  func close() {
    TypingTurn.end(spoken.window)
    spoken.close()
  }

  /// Waits for words on the page, or a button or link of that name.
  func shows(_ words: String, _ at: SourceLocation = #_sourceLocation) async throws {
    for _ in 0..<1000 where !has(words) { try await Task.sleep(for: .milliseconds(20)) }
    #expect(has(words), "\(words) is not in \(spoken.words)", sourceLocation: at)
  }
  func has(_ words: String) -> Bool { spoken.words.contains { $0.contains(words) } }
}
