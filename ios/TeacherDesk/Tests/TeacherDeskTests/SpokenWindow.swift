import AppKit
import SwiftUI
import Testing

@testable import TeacherDesk

/// A window off the screen, read and pressed as VoiceOver does: SwiftUI's words and buttons are in no view of their own.
@MainActor
final class SpokenWindow {
  let window: NSWindow

  init(_ view: some View, look: NSAppearance.Name = .aqua) {
    window = TestWindow(
      contentRect: .zero, styleMask: [.titled, .resizable, .fullSizeContentView], backing: .buffered, defer: false)
    window.isReleasedWhenClosed = false
    window.appearance = NSAppearance(named: look)
    window.toolbarStyle = .unified
    let screen = NSHostingController(rootView: view)
    screen.sizingOptions = []
    window.contentViewController = screen
    window.setContentSize(NSSize(width: 1440, height: 800))
    window.orderBack(nil)
    // What VoiceOver tells an app as it starts. SwiftUI keeps no words for it until then.
    NSApplication.shared.accessibilitySetValue(true, forAttribute: .init(rawValue: "AXEnhancedUserInterface"))
  }

  /// Reads a window that is open already.
  init(reading window: NSWindow) {
    self.window = window
    NSApplication.shared.accessibilitySetValue(true, forAttribute: .init(rawValue: "AXEnhancedUserInterface"))
  }

  func close() { window.close() }

  /// The last box, sheet or question over it, or itself: a question can be over a box.
  var front: NSWindow {
    var front = window
    while let over = front.over { front = over }
    return front
  }

  /// Every word in front, a button's and a link's included.
  var words: [String] {
    parts(of: front).flatMap { [Self.asked($0, "accessibilityLabel"), Self.asked($0, "accessibilityValue")] }
      .compactMap { $0 as? String }.filter { !$0.isEmpty }
  }

  /// Whether what folds with this name is open. Nil when nothing does.
  func isOpen(_ name: String) -> Bool? {
    parts(of: front).first {
      Self.asked($0, "accessibilityRole") as? String == "AXDisclosureTriangle"
        && Self.asked($0, "accessibilityLabel") as? String == name
    }?.isOn("accessibilityDisclosed")
  }

  func canPress(_ name: String) -> Bool { button(name)?.value(forKey: "accessibilityEnabled") as? Bool == true }

  func press(_ name: String) throws {
    let found = try #require(button(name))
    // An alert's button is AppKit's own, and a press goes through `performClick`: it waits in a loop of its own, and can end
    // the whole test run, which then looks passed.
    if let button = found as? NSButton ?? (found as? NSButtonCell)?.controlView as? NSButton {
      button.sendAction(button.action, to: button.target)
      return
    }
    _ = found.perform(NSSelectorFromString("accessibilityPerformPress"))
  }

  /// The middle of the button with this name, for `NSWindow.click`.
  func middle(of name: String) throws -> NSPoint {
    let box = try #require((button(name)?.value(forKey: "accessibilityFrame") as? NSValue)?.rectValue)
    return front.convertPoint(fromScreen: NSPoint(x: box.midX, y: box.midY))
  }

  /// A key, as the app hands it to the window in front: to its buttons first, when it is held with ⌘.
  func key(_ characters: String, _ code: UInt16, _ held: NSEvent.ModifierFlags = []) throws {
    let event = try #require(
      NSEvent.keyEvent(
        with: .keyDown, location: .zero, modifierFlags: held, timestamp: ProcessInfo.processInfo.systemUptime,
        windowNumber: front.windowNumber, context: nil, characters: characters,
        charactersIgnoringModifiers: characters, isARepeat: false, keyCode: code))
    if held.isEmpty { front.sendEvent(event) } else { _ = front.performKeyEquivalent(with: event) }
  }

  /// Keys through the app itself, as a keyboard's come, with this many milliseconds between them. An app that isn't in
  /// front sends them to the window it last made key, whatever window they name.
  func typeFast(_ words: String, every gap: Int) async throws {
    front.makeKey()
    for key in words.map(String.init) {
      let event = NSEvent.keyEvent(
        with: .keyDown, location: .zero, modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime,
        windowNumber: front.windowNumber, context: nil, characters: key, charactersIgnoringModifiers: key,
        isARepeat: false, keyCode: key == "\r" ? 36 : key == "\t" ? 48 : 0)
      NSApplication.shared.sendEvent(try #require(event))
      if gap > 0 { try await Task.sleep(for: .milliseconds(gap)) }
    }
  }

  /// The account menu, at the end of the toolbar. SwiftUI writes its lines as it opens.
  func accountMenu() async throws -> NSMenu {
    var button: NSPopUpButton?
    try await until {
      button = window.toolbar?.items.last?.view?.all(NSPopUpButton.self).first
      return button != nil
    }
    let menu = try #require(button?.menu)
    let willShow = NSSelectorFromString("popUpButtonCell:willShowMenu:")
    _ = menu.delegate?.perform(willShow, with: button?.cell, with: menu)
    try await until { menu.items.count > 1 }
    return menu
  }

  /// A tab is a radio button to VoiceOver.
  private func button(_ name: String) -> NSObject? {
    parts(of: front).first {
      let names = [Self.asked($0, "accessibilityLabel"), Self.asked($0, "accessibilityTitle")]
      return ["AXButton", "AXLink", "AXCheckBox", "AXRadioButton", "AXDisclosureTriangle"].contains(
        Self.asked($0, "accessibilityRole") as? String)
        && names.contains { $0 as? String == name }
    }
  }

  /// Where everything with words is, on the screen.
  var places: [String: NSRect] { places(in: front) }

  /// The same in one window, whatever is over it.
  func places(in one: NSWindow) -> [String: NSRect] {
    // Plain words can be a value with no name. What has the name itself comes first.
    let parts = parts(of: one)
    let named = ["accessibilityLabel", "accessibilityValue"].flatMap { kind in
      parts.compactMap { part -> (String, NSRect)? in
        if kind == "accessibilityValue", Self.asked(part, "accessibilityRole") as? String != "AXStaticText" {
          return nil
        }
        guard let name = Self.asked(part, kind) as? String, !name.isEmpty else { return nil }
        return (name, (part.value(forKey: "accessibilityFrame") as? NSValue)?.rectValue ?? .zero)
      }
    }
    return Dictionary(named) { first, _ in first }
  }

  /// Every place with this name, from the top of the screen down.
  func places(of name: String) -> [NSRect] {
    parts(of: front).filter { Self.asked($0, "accessibilityLabel") as? String == name }
      .compactMap { ($0.value(forKey: "accessibilityFrame") as? NSValue)?.rectValue }
      .sorted { $0.maxY > $1.maxY }
  }

  func parts(of one: NSObject) -> [NSObject] {
    let inside = Self.asked(one, "accessibilityChildren") as? [NSObject] ?? []
    return [one] + inside.flatMap(parts)
  }

  /// SwiftUI's parts answer these, but don't say they are `NSAccessibilityProtocol`.
  static func asked(_ part: NSObject, _ what: String) -> Any? {
    let what = NSSelectorFromString(what)
    return part.responds(to: what) ? part.perform(what)?.takeUnretainedValue() : nil
  }
}

extension NSObject {
  fileprivate func isOn(_ what: String) -> Bool {
    responds(to: NSSelectorFromString("isA" + what.dropFirst())) && value(forKey: what) as? Bool == true
  }
}

extension NSWindow {
  func mouse(_ type: NSEvent.EventType, at: NSPoint, _ count: Int, ago: TimeInterval = 0) throws -> NSEvent {
    try #require(
      NSEvent.mouseEvent(
        with: type, location: at, modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime - ago,
        windowNumber: windowNumber, context: nil, eventNumber: 0, clickCount: count, pressure: 1))
  }

  func click(at: NSPoint, _ count: Int) throws {
    for type in [NSEvent.EventType.leftMouseDown, .leftMouseUp] {
      NSApplication.shared.sendEvent(try mouse(type, at: at, count))
    }
    // Every test's window is in this one app, and another test's press can be waiting to come next.
    RepeatPress.isOver()
  }
}

extension NSMenu {
  /// Its lines, and the headings over them.
  var lines: [String] { items.map(\.title).filter { !$0.isEmpty } }

  func choose(_ line: String) { performActionForItem(at: indexOfItem(withTitle: line)) }
}

extension NSWindow {
  /// The box over this window, or the system's own sheet.
  var over: NSWindow? { box ?? attachedSheet }

  /// The Grader over this window, or over the box on it.
  var grader: NSWindow? { box is GraderWindow ? box : (box ?? attachedSheet)?.box as? GraderWindow }
}

extension NSTextField {
  /// The words in it while it is empty, whether they have a colour of their own (HintInk) or not.
  var hint: String? { placeholderAttributedString?.string ?? placeholderString }
}
