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
    var chosen = "Missing"
  }

  struct Page: View {
    let shown: Shown
    var body: some View {
      VStack {
        HouseMenu("Set To") {
          ForEach(shown.names, id: \.self) { name in
            Button(name) { shown.pressed.append(name) }.disabled(shown.off.contains(name))
          }
          Menu("Move To") {
            Button("Ava") { shown.pressed.append("Ava") }
            Button("Ben") { shown.pressed.append("Ben") }
          }
        }
        .accessibilityLabel("Status for Ava")
        HousePicker("Status", selection: Bindable(shown).chosen) {
          ForEach(shown.names, id: \.self) { Text($0).tag($0) }
        }
        .labelsHidden()
      }
      .padding(40).deskLook()
    }
  }

  let shown = Shown()
  let spoken: SpokenWindow
  init() { spoken = SpokenWindow(Page(shown: shown)) }

  @Test("each key moves what is lit, and Return presses the line that is lit") func keys() async throws {
    defer { spoken.close() }
    let menu = try await open(0)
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
    let again = try await open(0)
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
      let menu = try await open(0)
      try click(name, in: menu)
      #expect(shown.pressed == pressed)
      key("\u{1B}", 53)
    }
  }

  @Test("a menu inside it presses its own line") func inside() async throws {
    defer { spoken.close() }
    _ = try await open(0)
    key("m", 46)
    key("o", 31)
    key("\u{F703}", 124)
    key("\u{F701}", 125)
    key("\r", 36)
    #expect(shown.pressed == ["Ben"])
  }

  @Test("lines that change while it is open press nothing as something else") func changes() async throws {
    defer { spoken.close() }
    let menu = try await open(0)
    key("\u{F701}", 125)
    let source = try #require(popUps[0].menu)
    let was = lit(menu)
    #expect(was == "Collected")
    source.removeItem(at: try #require(source.items.firstIndex { $0.title == was }))
    key("\r", 36)
    #expect(shown.pressed.isEmpty)
    let again = try await open(0)
    key("\u{F701}", 125)
    let name = try #require(lit(again))
    try #require(source.items.first { $0.title == name }).title = "Withdrawn"
    key("\r", 36)
    #expect(shown.pressed.isEmpty)
    shown.names = ["Missing", "Collected"]
    try await until { popUps[1].menu?.items.count == 2 }
    let third = try await open(0)
    key("c", 8)
    #expect(lit(third) == "Collected")
    key("\r", 36)
    #expect(shown.pressed == ["Collected"])
  }

  @Test("a drop-down shows what is chosen, and chooses what is lit") func picker() async throws {
    defer { spoken.close() }
    let menu = try await open(1)
    #expect(menu.lines.filter(\.isOn).map(\.title) == ["Missing"])
    key("e", 14)
    #expect(lit(menu) == "Exempt")
    key("\r", 36)
    #expect(shown.chosen == "Exempt")
  }

  @Test("VoiceOver has the system's own menu, by its name") func voiceOver() async throws {
    defer { spoken.close() }
    try await until { popUps.count == 2 }
    let buttons = spoken.parts(of: spoken.window).filter {
      ["AXPopUpButton", "AXMenuButton"].contains(SpokenWindow.asked($0, "accessibilityRole") as? String)
    }
    #expect(buttons.map { SpokenWindow.asked($0, "accessibilityLabel") as? String } == ["Status for Ava", "Status"])
  }

  private var popUps: [NSPopUpButton] {
    (spoken.window.contentView?.all(NSPopUpButton.self) ?? []).sorted {
      $0.convert($0.bounds, to: nil).midY > $1.convert($1.bounds, to: nil).midY
    }
  }

  /// Presses it as the pointer does, and gives what is drawn.
  private func open(_ at: Int) async throws -> MenuBoard {
    try await until { popUps.count == 2 && popUps[at].isTransparent }
    let box = popUps[at].convert(popUps[at].bounds, to: nil)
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
