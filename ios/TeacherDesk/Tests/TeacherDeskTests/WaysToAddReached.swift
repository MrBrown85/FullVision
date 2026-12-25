import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Whether the menu beside + New Assessment can be reached without the pointer. Run by hand, with the pictures.
extension GradebookPictures {
  /// As VoiceOver presses it: the system's own menu opens, with the lines in it.
  @Test(.enabled(if: folder != nil)) func reachesTheWaysToAdd() async throws {
    UserDefaults.standard.setVolatileDomain(["AppleKeyboardUIMode": 2], forName: UserDefaults.argumentDomain)
    let page = PageInWindow(try await PageInWindow.demoDesk(try OneMac()), at: .page(.assignments))
    defer { page.close() }
    let window = page.spoken.window
    let name = Rules.AssignmentsLabels.waysToAdd
    func found() -> NSObject? {
      page.spoken.parts(of: window).first { SpokenWindow.asked($0, "accessibilityLabel") as? String == name }
    }
    try await until { found() != nil }
    try await Task.sleep(for: .seconds(1))
    let part = try #require(found())
    let role = SpokenWindow.asked(part, "accessibilityRole") as? String ?? "-"
    var spoken: [String]?
    let watch = NotificationCenter.default.addObserver(
      forName: NSMenu.didBeginTrackingNotification, object: nil, queue: nil
    ) { note in
      MainActor.assumeIsolated {
        guard let menu = note.object as? NSMenu else { return }
        spoken = menu.lines
        menu.cancelTrackingWithoutAnimation()
      }
    }
    defer { NotificationCenter.default.removeObserver(watch) }
    for way in ["accessibilityPerformPress", "accessibilityPerformShowMenu"] where spoken == nil {
      let way = NSSelectorFromString(way)
      if part.responds(to: way) { _ = part.perform(way) }
      try await Task.sleep(for: .milliseconds(500))
    }
    print("REACHED by VoiceOver: \(role), \(type(of: part)), opens \(spoken ?? [])")
    #expect(spoken?.isEmpty == false)

    let box = try #require((part.value(forKey: "accessibilityFrame") as? NSValue)?.rectValue)
    let middle = window.convertPoint(fromScreen: NSPoint(x: box.midX, y: box.midY))
    try await TypingTurn.take(window)
    var (steps, isThere) = (0, false)
    while steps < 80, !isThere {
      window.selectNextKeyView(nil)
      steps += 1
      try await Task.sleep(for: .milliseconds(30))
      if let view = window.firstResponder as? NSView {
        let at = view.convert(view.bounds, to: nil)
        isThere = at.width < 80 && at.insetBy(dx: -4, dy: -4).contains(middle)
      }
    }
    print(
      "REACHED by Tab: \(isThere), after \(steps), full keyboard \(NSApplication.shared.isFullKeyboardAccessEnabled)")
    try page.spoken.key(" ", 49)
    try await Task.sleep(for: .milliseconds(300))
    let panel = window.childWindows?.first { $0 is MenuPanel } as? MenuPanel
    print("REACHED by Space: \(panel?.board.lines.map(\.title) ?? [])")
    #expect(panel != nil)
  }
}
