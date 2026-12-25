import AppKit
import SwiftUI
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Settings, and leaving Demo Mode, on the Mac: lines D3 to D5, D7 and H6 of docs/plans/settings-parity.md, against the
/// stand-in server.
@MainActor @Suite(.inTime)
struct SettingsProofTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  private func change(_ what: Rules.Changing, _ desk: Desk, _ typed: Rules.Typed) async throws -> AccountChange {
    let change = AccountChange(what, for: try await desk.door.readAccount())
    change.typed = typed
    return change
  }

  /// Demo Mode's window, and the lines of its Demo Mode button's menu by themselves: a test can't open that one.
  private func demo(_ desk: Desk) async throws -> (page: SpokenWindow, choices: SpokenWindow) {
    await desk.open()
    await desk.startDemo()
    let page = SpokenWindow(DeskWindow(desk: desk))
    let choices = SpokenWindow(VStack { DemoChoices() }.environment(desk))
    try await until { page.words.contains("Demo Mode") && choices.canPress("Create an Account") }
    return (page, choices)
  }

  // H6: leaving Demo Mode with changes that were never sent asks first. (Its own never wait: the data layer is told so.)
  @Test func leavingDemoModeAsksOverWhatWasNotSent() async throws {
    let desk = try mac.desk()
    let (page, choices) = try await demo(desk)
    defer { [page, choices].forEach { $0.close() } }
    _ = try await desk.door.engine.call(
      "void (leave => (window.signOut = async asks => (asks.force ? leave(asks) : { unsent: 2 })))(window.signOut)")
    for answer in ["Cancel", "Leave Demo Mode"] {
      #expect(desk.phase == .open)
      try choices.press("Sign In")
      try await until { page.words.contains { $0.hasPrefix("2 changes have not reached the server.") } }
      try page.press(answer)
      try await until { page.window.attachedSheet == nil }
    }
    try await until { desk.phase == .signIn && !desk.isDemo }
  }

  /// The lines of the account menu.
  private func lines(_ desk: Desk) async throws -> [String] {
    let page = SpokenWindow(DeskWindow(desk: desk))
    defer { page.close() }
    return try await page.accountMenu().lines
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
    #expect(mac.server.count("user") == 0)
    change.typed.name = " Ms. Chen "
    #expect(await change.make(desk))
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
    #expect(mac.server.count("user") == 0)

    change.typed.current = StandInServer.password
    mac.server.refuse("user", 422, #"{"error_code":"email_exists","msg":"Taken"}"#)
    #expect(await !change.make(desk))
    mac.server.allow("user")
    #expect(await change.make(desk))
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

  // D7: a changed password needs the current one, and this Mac stays signed in. Typed in Settings itself.
  @Test func aPasswordChangesOnlyWithTheOneBeforeIt() async throws {
    let desk = try await mac.signedIn()
    let window = SettingsWindow(desk)
    defer { window.close() }
    try await until { window.buttons.count == 4 }
    try window.press(2)
    try await until { window.boxes.count == 3 }
    try await window.write(["wrong", "longer-1", "longer-1"])
    try await window.enter { mac.server.count("token") == 2 }
    #expect(mac.server.count("user") == 0)
    try await window.write([StandInServer.password, "longer-1", "longer-1"])
    try await window.enter { window.sheet == nil }
    let sent = try #require(mac.server.requests.last { $0.name == "user" })
    #expect(
      try JSONDecoder().decode([String: String].self, from: sent.body)
        == ["password": "longer-1", "current_password": StandInServer.password])
    let kept = try #require(mac.keeper.read())
    #expect(desk.phase == .open && desk.account.state == .signedIn(kept))
  }

  // With no internet nothing typed is lost.
  @Test func noInternetKeepsWhatWasTyped() async throws {
    let desk = try await mac.signedIn()
    let change = try await change(.name, desk, Rules.Typed(name: "Ms. Chen"))
    mac.goOffline()
    #expect(await !change.make(desk))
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

  func close() {
    TypingTurn.end(window)
    window.close()
  }

  var sheet: NSWindow? { window.attachedSheet }
  var boxes: [NSSecureTextField] { sheet?.contentView?.all(NSSecureTextField.self) ?? [] }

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
  func write(_ words: [String]) async throws {
    try await TypingTurn.take(window)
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
