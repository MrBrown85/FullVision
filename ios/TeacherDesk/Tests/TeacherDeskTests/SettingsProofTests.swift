import AppKit
import SwiftUI
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The account menu and Settings on the Mac: lines A1 to A3, D3 to D5, D7 and D8 of docs/plans/settings-parity.md, against
/// the stand-in server.
@MainActor
struct SettingsProofTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  private func change(_ what: Rules.Changing, _ desk: Desk, _ typed: Rules.Typed) async throws -> AccountChange {
    let change = AccountChange(what, for: try await desk.door.readAccount())
    change.typed = typed
    return change
  }

  // A1 A3: the account menu is headed by the teacher's name, over what it holds, in the web's order.
  // A2: with no name, by the part of the email before the @.
  // D3: Settings is in it. Demo Mode's has Reset Demo Data as well.
  @Test func theAccountMenuIsHeadedByTheTeachersName() async throws {
    let desk = try await mac.signedIn()
    let all = ["Settings…", "Report a Problem", "Download All My Data", "Sign Out"]
    #expect(try await lines(desk) == ["Ms. Test"] + all)

    mac.server.teacher(["user_metadata": [String: String]()])
    _ = await desk.account.refresh()
    try await until { desk.teacherName == "t" }

    let demo = try OneMac().desk()
    await demo.open()
    await demo.startDemo()
    #expect(try await lines(demo) == ["Demo Mode"] + all.dropLast() + ["Reset Demo Data…", "Sign Out"])
  }

  /// The lines of the menu at the right of the toolbar. SwiftUI writes them as it opens.
  private func lines(_ desk: Desk) async throws -> [String] {
    let window = NSWindow(
      contentRect: .zero, styleMask: [.titled, .resizable, .fullSizeContentView], backing: .buffered, defer: false)
    window.isReleasedWhenClosed = false
    window.toolbarStyle = .unified
    let screen = NSHostingController(rootView: DeskWindow(desk: desk))
    screen.sizingOptions = []
    window.contentViewController = screen
    window.setContentSize(NSSize(width: 1440, height: 800))
    window.orderBack(nil)
    defer { window.close() }
    var button: NSPopUpButton?
    try await until {
      button = window.toolbar?.items.last?.view?.all(NSPopUpButton.self).first
      return button != nil
    }
    let menu = try #require(button?.menu)
    let willShow = NSSelectorFromString("popUpButtonCell:willShowMenu:")
    _ = menu.delegate?.perform(willShow, with: button?.cell, with: menu)
    try await until { menu.items.count > 1 }
    return menu.items.map(\.title).filter { !$0.isEmpty }
  }

  // D3: in Demo Mode there is no account to change.
  // D4: a changed name shows in the account menu at once, and is kept for when the app is opened again.
  @Test func aChangedNameShowsAtOnceAndIsKept() async throws {
    let demo = try OneMac().desk()
    await demo.open()
    await demo.startDemo()
    #expect(try await demo.door.readAccount() == nil)

    let desk = try await mac.signedIn()
    let change = try await change(.name, desk, Rules.Typed(name: "  "))
    #expect(await !change.make(desk))
    #expect(change.said?.at == .name && change.said?.problem == "Type a name.")
    #expect(mac.server.count("user") == 0)
    change.typed.name = " Ms. Chen "
    #expect(await change.make(desk))
    #expect(change.said?.news == "Your name is changed.")
    try await until { desk.teacherName == "Ms. Chen" }

    mac.goOffline()
    let again = try mac.desk()
    await again.open()
    #expect(again.teacherName == "Ms. Chen")
  }

  // D5: a changed email needs the current password and waits for its link, over a restart too. The one they have now
  // still signs them in. Once the link is opened, in a browser, Settings finds the new one as it comes to the front.
  @Test func aChangedEmailWaitsForItsLink() async throws {
    let desk = try await mac.signedIn()
    let typed = Rules.Typed(email: "new@school.ca", current: "wrong")
    let change = try await change(.email, desk, typed)
    #expect(await !change.make(desk))
    #expect(change.said?.at == .current && mac.server.count("user") == 0)

    change.typed.current = StandInServer.password
    mac.server.refuse("user", 422, #"{"error_code":"email_exists","msg":"Taken"}"#)
    #expect(await !change.make(desk))
    #expect(change.said?.at == .email)
    mac.server.allow("user")
    #expect(await change.make(desk))
    #expect(change.said?.news == "We sent a link to new@school.ca.")
    let asked = try #require(mac.server.requests.last { $0.name == "user" })
    #expect(asked.query["redirect_to"] == "https://fullvision.ca/login.html?confirmed=1")
    #expect(asked.token == "Bearer " + (mac.keeper.read()?.accessToken ?? ""))

    let again = try mac.desk()
    await again.open()
    let waiting = try await again.door.readAccount()
    #expect(waiting?.email == "t@example.ca" && waiting?.newEmail == "new@school.ca")
    mac.server.teacher(["email": "new@school.ca", "new_email": nil, "email_change_sent_at": nil])
    await again.lookForNewEmail()
    try await until { try await again.door.readAccount()?.email == "new@school.ca" }
    #expect(try await again.door.readAccount()?.newEmail == "")
    #expect(mac.keeper.read()?.email == "new@school.ca")
  }

  // D7: a changed password needs the current one, and this Mac stays signed in. D8: what was wrong is said at its own
  // field, which takes the keyboard. Typed and pressed as a teacher would, in Settings itself.
  @Test func aWrongPasswordTakesTheKeyboardToItsField() async throws {
    let desk = try await mac.signedIn()
    let window = SettingsWindow(desk)
    defer { window.close() }
    try await until { window.buttons.count == 4 }
    try window.press(2)
    try await until { window.boxes.count == 3 }
    try window.write(["wrong", "longer-1", "longer-1"])
    try await window.enter { mac.server.count("token") == 2 && window.typedIn == 0 }
    #expect(mac.server.count("user") == 0)

    try window.write([StandInServer.password, "longer-1", "longer-2"])
    try await window.enter { window.typedIn == 2 }
    try window.write([StandInServer.password, "longer-1", "longer-1"])
    try await window.enter { window.sheet == nil }
    let sent = try #require(mac.server.requests.last { $0.name == "user" })
    #expect(
      try JSONDecoder().decode([String: String].self, from: sent.body)
        == ["password": "longer-1", "current_password": StandInServer.password])
    let kept = try #require(mac.keeper.read())
    #expect(desk.phase == .open && desk.account.state == .signedIn(kept))

    // D7: with no password, they are emailed a link to choose one.
    try window.press(3)
    try await until { mac.server.count("recover") == 1 }
    #expect(mac.server.requests.last { $0.name == "recover" }?.query["redirect_to"]?.hasSuffix("?reset=1") == true)
  }

  // With no internet it says so, at no field, and nothing typed is lost.
  @Test func noInternetSaysSo() async throws {
    let desk = try await mac.signedIn()
    let change = try await change(.name, desk, Rules.Typed(name: "Ms. Chen"))
    mac.goOffline()
    #expect(await !change.make(desk))
    #expect(change.said?.at == nil && change.said?.problem.contains("server didn’t answer") == true)
    #expect(change.typed.name == "Ms. Chen" && change.isReady)
  }
}

extension Rules.Typed {
  fileprivate init(name: String = "", email: String = "", current: String = "") {
    self.init(name: name, email: email, current: current, next: "", again: "")
  }
}

extension NSView {
  func all<Part: NSView>(_ part: Part.Type) -> [Part] {
    (self as? Part).map { [$0] } ?? subviews.flatMap { $0.all(part) }
  }
}

/// Settings in a window off the screen.
@MainActor
private final class SettingsWindow {
  private let window: NSWindow

  init(_ desk: Desk) {
    window = NSWindow(
      contentRect: NSRect(x: -9000, y: 0, width: 500, height: 500), styleMask: .borderless, backing: .buffered,
      defer: false)
    window.isReleasedWhenClosed = false
    window.contentViewController = NSHostingController(rootView: DeskSettings(desk: desk))
    window.orderBack(nil)
  }

  func close() { window.close() }

  var sheet: NSWindow? { window.attachedSheet }
  var boxes: [NSSecureTextField] { sheet?.contentView?.all(NSSecureTextField.self) ?? [] }
  /// Which of the sheet's boxes the keyboard is in.
  var typedIn: Int? { boxes.firstIndex { $0.currentEditor() != nil && $0.currentEditor() === sheet?.firstResponder } }

  /// Its buttons, down the window. SwiftUI draws them, so each is found by the ring it would have with the keyboard on it.
  /// A row of the form has one too, and is taller.
  var buttons: [NSRect] {
    func rings(_ view: NSView) -> [NSView] {
      ("\(type(of: view))" == "_FocusRingView" ? [view] : []) + view.subviews.flatMap(rings)
    }
    return rings(window.contentView!).map { $0.convert($0.bounds, to: nil) }.filter { $0.height < 30 }
      .sorted { $0.midY > $1.midY }
  }

  func press(_ index: Int) throws {
    let button = buttons[index]
    for kind in [NSEvent.EventType.leftMouseDown, .leftMouseUp] {
      let event = NSEvent.mouseEvent(
        with: kind, location: NSPoint(x: button.midX, y: button.midY), modifierFlags: [],
        timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber, context: nil,
        eventNumber: 0, clickCount: 1, pressure: 1)
      window.sendEvent(try #require(event))
    }
  }

  /// Types in all three, and leaves the keyboard in the middle one.
  func write(_ words: [String]) throws {
    for (box, text) in [0, 2, 1].map({ (boxes[$0], words[$0]) }) {
      sheet?.makeFirstResponder(box)
      let editor = try #require(box.currentEditor() as? NSTextView)
      editor.selectAll(nil)
      editor.insertText(text, replacementRange: editor.selectedRange())
    }
  }

  /// Return, which presses the sheet's own button, and what comes of it. Pressed again if nothing does: the button waits
  /// for SwiftUI to hear what was typed.
  func enter(_ isSo: () -> Bool) async throws {
    for _ in 0..<10 where !isSo() {
      let event = NSEvent.keyEvent(
        with: .keyDown, location: .zero, modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime,
        windowNumber: sheet?.windowNumber ?? 0, context: nil, characters: "\r", charactersIgnoringModifiers: "\r",
        isARepeat: false, keyCode: 36)
      _ = sheet?.performKeyEquivalent(with: try #require(event))
      for _ in 0..<100 where !isSo() { try await Task.sleep(for: .milliseconds(20)) }
    }
    #expect(isSo())
  }
}
