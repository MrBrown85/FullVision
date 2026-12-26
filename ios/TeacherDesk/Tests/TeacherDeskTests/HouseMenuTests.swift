import AppKit
import SwiftUI
import Testing

@testable import TeacherDesk

/// The menu drawn over the system's own. A menu sets a status and moves a student's work, so what is pressed must be the
/// line that is lit, and never another.
@MainActor @Suite(.inTime)
struct HouseMenuTests {
  @Observable final class Shown {
    var names = ["Collected", "Missing", "Late", "Exempt"]
    var off: Set<String> = ["Late"]
    var pressed: [String] = []
  }

  struct Page: View {
    let shown: Shown
    var body: some View {
      VStack {
        HouseMenu("Set To") {
          ForEach(shown.names, id: \.self) { name in
            Button(name) { shown.pressed.append(name) }.disabled(shown.off.contains(name))
          }
        }
      }
      .frame(width: 500, height: 400).deskLook()
    }
  }

  let shown = Shown()
  let spoken: SpokenWindow
  init() { spoken = SpokenWindow(Page(shown: shown)) }

  @Test("each key moves what is lit, and Return presses the line that is lit") func keys() async throws {
    defer { spoken.close() }
    let menu = try await open()
    key("\u{F701}", 125)
    #expect(lit(menu) == "Collected")
    key("\u{F701}", 125)
    key("\u{F701}", 125)
    #expect(lit(menu) == "Exempt", "Late is off, so the arrows pass it")
    key("\u{F700}", 126)
    #expect(lit(menu) == "Missing")
    key("e", 14)
    #expect(lit(menu) == "Exempt")
    key("\r", 36)
    #expect(shown.pressed == ["Exempt"])
    #expect(spoken.window.childWindows?.isEmpty ?? true)
    let again = try await open()
    key("l", 37)
    #expect(lit(again) == nil, "a line that is off is not gone to")
    key("\u{F729}", 115)
    key("\u{1B}", 53)
    #expect(spoken.window.childWindows?.isEmpty ?? true)
    #expect(shown.pressed == ["Exempt"], "Escape presses nothing")
  }

  @Test("the pointer presses the line it is on, and nothing when that is off") func pointer() async throws {
    defer { spoken.close() }
    for (name, pressed) in [("Late", []), ("Missing", ["Missing"]), ("Collected", ["Missing", "Collected"])] {
      let menu = try await open()
      try click(name, in: menu)
      #expect(shown.pressed == pressed)
      key("\u{1B}", 53)
    }
  }

  @Test("lines that change while it is open press nothing as something else") func changes() async throws {
    defer { spoken.close() }
    let menu = try await open()
    key("\u{F701}", 125)
    let source = try #require(popUps[0].menu)
    let was = lit(menu)
    #expect(was == "Collected")
    source.removeItem(at: try #require(source.items.firstIndex { $0.title == was }))
    key("\r", 36)
    #expect(shown.pressed.isEmpty)
    let again = try await open()
    key("\u{F701}", 125)
    let name = try #require(lit(again))
    try #require(source.items.first { $0.title == name }).title = "Withdrawn"
    key("\r", 36)
    #expect(shown.pressed.isEmpty)
    shown.names = ["Missing", "Collected"]
    try await Task.sleep(for: .milliseconds(100))
    let third = try await open()
    key("c", 8)
    #expect(lit(third) == "Collected")
    key("\r", 36)
    #expect(shown.pressed == ["Collected"])
  }

  private var popUps: [NSPopUpButton] { spoken.window.contentView?.all(NSPopUpButton.self) ?? [] }

  /// Presses it as the pointer does, and gives what is drawn.
  private func open() async throws -> MenuBoard {
    // Before the page is laid out it is at the window's corner. A press there starts a resize, which waits for the mouse to
    // be let go, and here that never comes.
    let page = spoken.window.contentLayoutRect.insetBy(dx: 100, dy: 100)
    try await until {
      popUps.count == 1 && popUps[0].isTransparent && page.contains(popUps[0].convert(popUps[0].bounds, to: nil))
    }
    let box = popUps[0].convert(popUps[0].bounds, to: nil)
    let place = NSPoint(x: box.midX, y: box.midY)
    spoken.window.sendEvent(try spoken.window.mouse(.leftMouseDown, at: place, 1))
    spoken.window.sendEvent(try spoken.window.mouse(.leftMouseUp, at: place, 1))
    let panel = try #require(spoken.window.childWindows?.first as? MenuPanel)
    try await until { panel.board.places.count >= 2 }
    return panel.board
  }

  private func lit(_ menu: MenuBoard) -> String? { menu.lines.first { $0.id == menu.lit }?.title }

  private func click(_ name: String, in menu: MenuBoard) throws {
    let panel = try #require(spoken.window.childWindows?.first)
    let view = try #require(panel.contentView)
    let line = try #require(menu.lines.first { $0.title == name })
    let box = try #require(menu.places[line.id])
    let at = view.convert(NSPoint(x: box.midX, y: box.midY), to: nil)
    for kind in [NSEvent.EventType.leftMouseDown, .leftMouseUp] { panel.sendEvent(try panel.mouse(kind, at: at, 1)) }
  }

  private func key(_ typed: String, _ code: UInt16) {
    let event = NSEvent.keyEvent(
      with: .keyDown, location: .zero, modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime,
      windowNumber: spoken.window.windowNumber, context: nil, characters: typed, charactersIgnoringModifiers: typed,
      isARepeat: false, keyCode: code)
    if let event { NSApplication.shared.sendEvent(event) }
  }
}
