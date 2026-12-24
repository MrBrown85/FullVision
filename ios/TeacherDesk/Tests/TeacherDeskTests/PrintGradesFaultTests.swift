import AppKit
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Print Grades when something goes wrong between the box opening and the pages leaving.
@MainActor
struct PrintGradesFaultTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  // The class can't be read again as Print is pressed: pages that may be out of date don't go with no word of it.
  @Test(.timeLimit(.minutes(1))) func olderPagesDoNotPrintInSilence() async throws {
    let opened = try await OpenedPrint.demo(mac)
    defer { opened.window.close() }
    _ = try await opened.desk.door.engine.call(
      "void (FullVisionRules.readPrintBox = () => { throw new Error('No room.'); })")
    let (classId, choices) = (try #require(opened.desk.classId), try #require(opened.model.choices))
    await #expect(throws: (any Error).self) {
      try await opened.desk.door.rules.readPrintBox(classId, choices: choices, shown: nil)
    }
    var asked = 0
    let panel = PrintPanel { _, _ in
      asked += 1
      return true
    }
    let isSent = await opened.model.print(opened.desk, in: panel)
    #expect(asked == 0 && !isSent)
  }

  // Print is dimmed while the Mac's print window is up. Whether a Return is then taken and lost is what 2997's run turns on.
  @Test func aReturnOnDimmedPrintIsNotTaken() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    var (asked, isHeld) = (0, true)
    let panel = PrintPanel { _, _ in
      asked += 1
      while isHeld { try? await Task.sleep(for: .milliseconds(10)) }
      return false
    }
    let page = try await GradebookWindow(desk, printPanel: panel)
    defer { page.close() }
    defer { isHeld = false }
    try await until { page.sheet?.rows.count == 27 }
    let box = try await page.openPrintGrades()
    try await page.pressReturn(in: box)
    try await until { asked == 1 }
    try await Task.sleep(for: .milliseconds(300))
    let key = try #require(
      NSEvent.keyEvent(
        with: .keyDown, location: .zero, modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime,
        windowNumber: box.windowNumber, context: nil, characters: "\r", charactersIgnoringModifiers: "\r",
        isARepeat: false, keyCode: 36))
    #expect(!box.performKeyEquivalent(with: key))
    #expect(asked == 1)
  }
}

@MainActor
struct OpenedPrint {
  let desk: Desk
  let model: PrintGradesModel
  let window: NSWindow

  /// Demo Mode's class, with the box's pages in a window off the screen.
  static func demo(_ mac: OneMac) async throws -> OpenedPrint {
    let desk = try await PageInWindow.demoDesk(mac)
    let model = PrintGradesModel(try #require(desk.classId), shown: nil)
    await model.read(desk)
    let window = NSWindow(
      contentRect: NSRect(x: -9000, y: 0, width: 400, height: 400), styleMask: .borderless, backing: .buffered,
      defer: false)
    window.isReleasedWhenClosed = false
    window.contentView = try #require(model.paper).view
    window.orderBack(nil)
    try #require(model.box?.pages.count == 4)
    return OpenedPrint(desk: desk, model: model, window: window)
  }
}
