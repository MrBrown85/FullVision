import AppKit
import Security
import SwiftUI
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The rebuild's speed bar on the Mac (Mac-Build-Plan.md): 1 s to open a page and 0.1 s a click, held on the Gradebook's
/// own page in a window. Each time is the middle of 10 tries on Demo Mode's class: 27 students, about 50 assessments.
/// The web's is e2e/new-app-speed.spec.js.
@MainActor @Suite(.inTime, .serialized)
struct GradebookSpeedTests {
  private static let tries = 10
  private let clock = ContinuousClock()
  private let window = NSWindow(
    contentRect: NSRect(x: 0, y: 0, width: 1200, height: 800), styleMask: [.titled], backing: .buffered, defer: false)

  init() { window.isReleasedWhenClosed = false }

  @Test func opensInUnderASecond() async throws {
    defer { window.close() }
    var times: [Duration] = []
    for _ in 0..<Self.tries {
      // A fresh engine each time: one that has shown the page before has its grades worked out already.
      let desk = try await demo()
      let start = clock.now
      _ = try await gradebook(desk)
      times.append(clock.now - start)
    }
    #expect(middle(times, "Gradebook opened") < .milliseconds(1000))
  }

  /// The plan's bar, 100 ms, for both kinds of JavaScript: fast (the Mac app's, where the runner is signed to allow it)
  /// and slow (the iPad's, and Apple's own test runner's). On Dec 22 fast took 62–67 ms and slow 80–85 ms on a quiet
  /// Mac. These run by themselves, after the other tests (ios/test-mac.sh): beside them a mark took over 100 ms twice
  /// in five runs. GitHub's jobs share their Mac with four other runners, and on a busy one a mark took 103–135 ms by
  /// itself, so there a run fails only past twice the bar and the script puts the times in the run's summary.
  @Test func showsATypedMarkSoonAfterReturn() async throws {
    defer { window.close() }
    let isFast = allowsFastJavaScript()
    let desk = try await demo()
    var rounds: [Duration] = []
    for _ in 0..<3 {
      let times = try await typeDown(gradebook(desk))
      rounds.append(middle(times, "Typed mark shown, \(isFast ? "fast" : "slow") JavaScript,"))
    }
    // The best round: other work on a shared Mac only ever adds time.
    let bar = ProcessInfo.processInfo.environment["CI"] == nil ? 100 : 200
    #expect(try #require(rounds.min()) < .milliseconds(bar))
  }

  /// A level typed for each of the first students, down one column, and how long each took to show.
  private func typeDown(_ grid: GridScroll) async throws -> [Duration] {
    let column = try #require(
      grid.shown.layout.columns.firstIndex {
        let work = grid.shown.sheet.pieces[$0.piece].assessment
        return work.scoring == .levels && !work.onRubric
      })
    func level(_ row: Int) -> Int { Int(grid.shown.sheet.rows[row].marks[column].shown.level) }
    grid.choose(Rules.Place(row: 0, column: Double(column)))
    var times: [Duration] = []
    for row in 0..<Self.tries {
      let mark = level(row) == 3 ? 2 : 3
      try press("\(mark)", mark == 2 ? 19 : 20)
      try await soon {
        grid.field != nil && grid.marks.typing?.row == Double(row) && grid.field?.text.stringValue == "\(mark)"
      }
      // From Return, as on the web. It goes on to open the next student's box.
      let start = clock.now
      try press("\r", 36)
      try await soon { level(row) == mark && grid.marks.typing?.row != Double(row) }
      try draw(grid)
      times.append(clock.now - start)
      try await soon { grid.field != nil && grid.marks.typing?.row == Double(row + 1) && !grid.isBusy }
    }
    return times
  }

  /// JavaScriptCore compiles what it runs only in a process signed to let it.
  private func allowsFastJavaScript() -> Bool {
    guard let task = SecTaskCreateFromSelf(nil) else { return false }
    return SecTaskCopyValueForEntitlement(task, "com.apple.security.cs.allow-jit" as CFString, nil) as? Bool == true
  }

  private func demo() async throws -> Desk {
    let desk = try OneMac().desk()
    await desk.open()
    await desk.startDemo()
    return desk
  }

  /// The page put in the window, once its grid is drawn.
  private func gradebook(_ desk: Desk) async throws -> GridScroll {
    let page = NSHostingView(rootView: GradebookPage(desk: desk).environment(desk))
    window.contentView = page
    window.orderBack(nil)
    try await soon { firstGrid(in: page) != nil }
    let grid = try #require(firstGrid(in: page))
    try draw(grid)
    return grid
  }

  private func firstGrid(in view: NSView) -> GridScroll? {
    view as? GridScroll ?? view.subviews.lazy.compactMap(firstGrid).first
  }

  /// Draws all of the grid that is in view, whether or not the window is on a screen.
  private func draw(_ grid: GridScroll) throws {
    grid.layoutSubtreeIfNeeded()
    grid.cacheDisplay(in: grid.bounds, to: try #require(grid.bitmapImageRepForCachingDisplay(in: grid.bounds)))
  }

  private func press(_ typed: String, _ code: UInt16) throws {
    window.sendEvent(
      try #require(
        NSEvent.keyEvent(
          with: .keyDown, location: .zero, modifierFlags: [], timestamp: 0, windowNumber: window.windowNumber,
          context: nil, characters: typed, charactersIgnoringModifiers: typed, isARepeat: false, keyCode: code)))
  }

  /// `until` looks every 20 ms, which is a fifth of the bar.
  private func soon(_ isSo: () -> Bool) async throws {
    let start = clock.now
    while !isSo(), clock.now - start < .seconds(5) { try await Task.sleep(for: .milliseconds(1)) }
    try #require(isSo())
  }

  private func middle(_ times: [Duration], _ what: String) -> Duration {
    let sorted = times.sorted()
    let middle = (sorted[Self.tries / 2 - 1] + sorted[Self.tries / 2]) / 2
    print("\(what) in \(Int(middle / .milliseconds(1))) ms")
    return middle
  }
}
