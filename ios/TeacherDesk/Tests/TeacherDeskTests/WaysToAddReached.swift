import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Whether the menu beside + New Assessment can be reached without the pointer. Run by hand, with the pictures.
extension GradebookPictures {
  /// As VoiceOver presses it: the system's own menu opens, with the lines in it.
  @Test(.enabled(if: folder != nil)) func reachesTheWaysToAdd() async throws {
    // As with Keyboard Navigation on in System Settings, which is not this test's to change.
    let (own, on) = (
      #selector(getter: NSApplication.isFullKeyboardAccessEnabled), #selector(getter: NSApplication.hasKeys)
    )
    let ways = [own, on].compactMap { class_getInstanceMethod(NSApplication.self, $0) }
    method_exchangeImplementations(ways[0], ways[1])
    defer { method_exchangeImplementations(ways[0], ways[1]) }
    let page = PageInWindow(try await PageInWindow.demoDesk(try OneMac()), at: .page(.assignments))
    defer { page.close() }
    let window = page.spoken.window
    let name = Rules.AssignmentsLabels.waysToAdd
    func found() -> [NSObject] {
      page.spoken.parts(of: window).filter { SpokenWindow.asked($0, "accessibilityLabel") as? String == name }
    }
    try await until { !found().isEmpty }
    try await Task.sleep(for: .seconds(1))
    let all = found()
    print("REACHED parts: \(all.map { "\(type(of: $0)) \(SpokenWindow.asked($0, "accessibilityRole") ?? "-")" })")
    let part = try #require(all.last)
    var spoken: [String]?
    let watch = NotificationCenter.default.addObserver(
      forName: NSMenu.didBeginTrackingNotification, object: nil, queue: nil
    ) { note in
      nonisolated(unsafe) let opened = note.object as? NSMenu
      MainActor.assumeIsolated {
        guard let menu = opened else { return }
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
    print("REACHED by VoiceOver: \(type(of: part)), opens \(spoken ?? [])")
    #expect(spoken?.isEmpty == false)

    try await TypingTurn.take(window)
    try await tab(to: name, in: page)
    try page.spoken.key(" ", 49)
    try await Task.sleep(for: .milliseconds(300))
    let panel = window.childWindows?.first { $0 is MenuPanel } as? MenuPanel
    print("REACHED by Space: \(panel?.board.lines.map(\.title) ?? [])")
    #expect(panel != nil)
  }

  private func tab(to name: String, in page: PageInWindow) async throws {
    var (steps, stops, isThere) = (0, [String](), false)
    while steps < 60, !isThere {
      try page.spoken.key("\t", 48)
      steps += 1
      try await Task.sleep(for: .milliseconds(40))
      let focused = SpokenWindow.asked(NSApplication.shared, "accessibilityFocusedUIElement") as? NSObject
      let label = focused.flatMap { SpokenWindow.asked($0, "accessibilityLabel") as? String } ?? "-"
      stops.append(label)
      isThere = label == name
    }
    print("REACHED by Tab: \(isThere), after \(steps): \(stops)")
  }
}

extension NSApplication {
  @objc fileprivate var hasKeys: Bool { true }
}
