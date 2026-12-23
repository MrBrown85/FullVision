import AppKit
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Report a Problem on the Mac: lines F1 to F7 of docs/plans/settings-parity.md. What it says and sends is the web's
/// (features/report/tests/).
@MainActor
struct ReportProofTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  private typealias Labels = Rules.ReportLabels

  /// Opens it from the account menu.
  private func open(_ page: SpokenWindow) async throws -> NSTextView {
    try await page.accountMenu().choose("Report a Problem…")
    var box: NSTextView?
    try await until {
      box = page.window.attachedSheet?.contentView?.all(NSTextView.self).first
      return box != nil && page.front.firstResponder === box
    }
    return try #require(box)
  }

  private func write(_ words: String, in box: NSTextView) {
    box.insertText(words, replacementRange: box.selectedRange())
  }

  /// The words in each report the server was sent. The key that keeps one from being sent twice is left out.
  private var sent: [[String: String]] {
    mac.server.requests.filter { $0.name == "submit_support_report" }.map {
      let body = (try? JSONSerialization.jsonObject(with: $0.body)) as? [String: Any] ?? [:]
      return body.compactMapValues { $0 as? String }.filter { $0.key != "p_idempotency_key" }
    }
  }

  // F1: it opens from the account menu. F2 F3: one box, and what goes with it. F4: Send waits for some words.
  // F7: the keyboard goes back to where it was.
  @Test func saysWhatGoesWithItAndSendsThatAndNoMore() async throws {
    let desk = try await mac.signedIn()
    desk.place = .page(.observations)
    let page = SpokenWindow(DeskWindow(desk: desk))
    defer { page.close() }
    // Not a text field: every window shares one text editor, and another test's window can take it.
    let held = Holder()
    page.window.contentView?.addSubview(held)
    #expect(page.window.makeFirstResponder(held))
    let box = try await open(page)
    let system = Rules.Attached(about: desk.place).browser
    try await until { page.words.contains("Page: Observations · FullVision · \(system)") }
    #expect(Set([Labels.title, Labels.describe, Labels.noNames]).isSubset(of: page.words))
    // Another page's keys work over the sheet, and it says which page it is about.
    desk.place = .page(.reporting)
    try await until { page.words.contains("Page: Reporting · FullVision · \(system)") }
    write(" \n", in: box)
    try await Task.sleep(for: .milliseconds(300))
    #expect(!page.canPress(Labels.send))
    write("Print is blank.", in: box)
    try await until { page.canPress(Labels.send) }
    try page.key("\r", 36, .command)
    try await until { page.words.contains("The report has been sent.") }
    #expect(sent == [["p_page": "Reporting", "p_message": "Print is blank.", "p_browser": system]])
    try page.key("\r", 36)
    try await until { page.window.attachedSheet == nil && page.window.firstResponder === held }
    #expect(!desk.isReporting)
  }

  // F5: with no internet it says the report is kept, and it goes later. F7: Escape closes it, and until then the app
  // can't quit over what is typed.
  @Test func withNoInternetItIsKeptAndGoesLater() async throws {
    let page = SpokenWindow(DeskWindow(desk: try await mac.signedIn()))
    defer { page.close() }
    write("Half a thought", in: try await open(page))
    #expect(page.front.preventsApplicationTerminationWhenModal)
    try page.key("\u{1b}", 53)
    try await until { page.window.attachedSheet == nil }

    mac.goOffline()
    let box = try await open(page)
    #expect(box.string.isEmpty)
    write("The Wi-Fi is down.", in: box)
    try await until { page.canPress(Labels.send) }
    try page.press(Labels.send)
    try await until {
      page.words.contains("The report is saved on this device and will be sent when the connection allows.")
    }
    let tried = sent.count
    mac.goOffline(false)
    try await until { sent.count > tried }
    #expect(sent.last?["p_message"] == "The Wi-Fi is down.")
  }

  // F6: in Demo Mode, Copy Text takes the place of Send.
  @Test func demoModeCopiesTheText() async throws {
    let desk = try mac.desk()
    await desk.open()
    await desk.startDemo()
    var copied = ""
    let sheet = ReportSheet { words in
      copied = words
      return true
    }
    let page = SpokenWindow(sheet.environment(desk))
    defer { page.close() }
    try await until { page.canPress(Labels.copy) }
    #expect(page.words.contains(Labels.demo) && !page.words.contains(Labels.send))
    write("Something broke.", in: try #require(page.window.contentView?.all(NSTextView.self).first))
    try await until {
      if page.canPress(Labels.copy) { try page.press(Labels.copy) }
      return copied.hasPrefix("Something broke.\n\nPage: Dashboard · FullVision · macOS ")
    }
    try await until { page.words.contains(Labels.copied) }
    #expect(mac.server.requests.isEmpty)
  }

  // F3: a student's page goes by no name, and the version is the app's own.
  @Test func namesTheVersionAndNoStudent() {
    let attached = Rules.Attached(
      about: .student(Door.StudentId(rawValue: "Avery")),
      app: ["CFBundleShortVersionString": "1.2", "CFBundleVersion": "34"])
    #expect(attached.page == "Student" && attached.version == "1.2 (34)")
    #expect(attached.browser.wholeMatch(of: /macOS \d+\.\d+/) != nil)
  }
}

/// Something in the window that can hold the keyboard.
private final class Holder: NSView {
  override var acceptsFirstResponder: Bool { true }
}
