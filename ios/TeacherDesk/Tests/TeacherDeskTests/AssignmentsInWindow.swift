import AppKit
import SwiftUI
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The app's window on Assignments, read and pressed as VoiceOver does.
@MainActor
final class AssignmentsInWindow {
  let desk: Desk
  private(set) var spoken: SpokenWindow!
  /// The addresses its links opened.
  private(set) var opened: [String] = []

  init(_ desk: Desk, look: NSAppearance.Name = .aqua, size: NSSize = NSSize(width: 1440, height: 900)) {
    self.desk = desk
    desk.place = .page(.assignments)
    let opens = OpenURLAction { [weak self] url in
      self?.opened.append(url.absoluteString)
      return .handled
    }
    let view = DeskWindow(desk: desk).environment(\.openURL, opens).environment(\.controlActiveState, .key)
    spoken = SpokenWindow(view, look: look)
    spoken.window.setContentSize(size)
  }

  static func demo(_ mac: OneMac, look: NSAppearance.Name = .aqua, width: CGFloat = 1440) async throws
    -> AssignmentsInWindow
  {
    let desk = try mac.desk()
    await desk.open()
    if desk.phase == .signIn { await desk.startDemo() }
    return AssignmentsInWindow(desk, look: look, size: NSSize(width: width, height: 900))
  }

  func close() { spoken.close() }

  /// What the rules say of the open class now, with these cards open.
  func rules(open: [Door.AssessmentId] = []) async throws -> Rules.WorkList {
    try await desk.door.rules.readWorkList(
      try #require(desk.classId), asked: Rules.WorkAsked(open: open, isUngroupedShown: false))
  }

  func shows(_ words: String, _ at: SourceLocation = #_sourceLocation) async throws {
    for _ in 0..<1000 where !has(words) { try await Task.sleep(for: .milliseconds(20)) }
    #expect(has(words), "\(words) is not in \(spoken.words)", sourceLocation: at)
  }
  func has(_ words: String) -> Bool { spoken.words.contains { $0.contains(words) } }

  /// Presses a folder's or a card's heading, and waits for it to be open or closed.
  func fold(_ name: String, open: Bool) async throws {
    try spoken.press(name)
    try await until { spoken.isOpen(name) == open }
  }
}
