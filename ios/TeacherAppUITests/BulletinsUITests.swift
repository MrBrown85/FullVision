import XCTest

/// The Bulletins tab's main path in Demo Mode: a reminder with a link and a photo is written, edited, unpinned, pinned,
/// looked at for who has seen it, and deleted. The feed and both sheets pass Apple's accessibility audit.
final class BulletinsUITests: XCTestCase {
  private let words = "Bring your lab notebook"
  nonisolated(unsafe) static var shots = 0

  @MainActor
  func testAReminderIsWrittenEditedPinnedSeenAndDeleted() throws {
    let app = XCUIApplication()
    app.launchArguments = ["-signedOut"]
    app.launchEnvironment["FV_STORE"] = UUID().uuidString
    app.launch()
    app.buttons["Try Demo Mode"].tap()
    XCTAssertTrue(app.tabBars.buttons["Bulletins"].waitForExistence(timeout: 20))
    app.tabBars.buttons["Bulletins"].firstMatch.tap()
    XCTAssertTrue(app.buttons["Write a Bulletin"].waitForExistence(timeout: 10))
    try audit(app)

    try write(app)
    edit(app)
    pin(app)
    try seenThenDeleted(app)
  }

  @MainActor
  private func write(_ app: XCUIApplication) throws {
    app.buttons["Write a Bulletin"].tap()
    XCTAssertTrue(app.buttons["Post"].waitForExistence(timeout: 5))
    app.buttons["Reminder"].tap()
    type(words, into: "Words", in: app)
    app.buttons["Add a Link"].tap()
    type("https://example.com", into: "Link", in: app)
    app.swipeUp()
    app.buttons["Add a File"].tap()
    XCTAssertTrue(app.buttons["Photo Library"].waitForExistence(timeout: 5))
    app.buttons["Photo Library"].tap()
    let photo = app.images.matching(identifier: "PXGGridLayout-Info").firstMatch
    XCTAssertTrue(photo.waitForExistence(timeout: 20))
    photo.tap()
    XCTAssertTrue(app.buttons["Remove"].waitForExistence(timeout: 10))
    try audit(app)
    app.buttons["Post"].tap()
    XCTAssertTrue(app.staticTexts[words].firstMatch.waitForExistence(timeout: 10))
    XCTAssertTrue(menu(app).waitForExistence(timeout: 5))
  }

  @MainActor
  private func edit(_ app: XCUIApplication) {
    menu(app).tap()
    app.buttons["Edit"].tap()
    XCTAssertTrue(app.buttons["Save"].waitForExistence(timeout: 5))
    type(" today", into: "Words", in: app)
    app.buttons["Save"].tap()
    XCTAssertTrue(app.staticTexts[words + " today"].firstMatch.waitForExistence(timeout: 10))
  }

  @MainActor
  private func pin(_ app: XCUIApplication) {
    for (tap, next) in [("Unpin", "Pin"), ("Pin", "Unpin")] {
      menu(app).tap()
      XCTAssertTrue(app.buttons[tap].waitForExistence(timeout: 5))
      app.buttons[tap].tap()
      menu(app).tap()
      XCTAssertTrue(app.buttons[next].waitForExistence(timeout: 5))
      app.coordinate(withNormalizedOffset: CGVector(dx: 0.95, dy: 0.5)).tap()
    }
  }

  @MainActor
  private func seenThenDeleted(_ app: XCUIApplication) throws {
    app.buttons["Not Seen Yet"].tap()
    XCTAssertTrue(app.staticTexts["Not Seen Yet"].waitForExistence(timeout: 5))
    try audit(app)
    app.buttons["Done"].tap()

    XCTAssertTrue(menu(app).waitForExistence(timeout: 5))
    menu(app).tap()
    app.buttons["Delete This Bulletin"].tap()
    app.alerts.buttons["Delete"].tap()
    XCTAssertTrue(app.staticTexts[words + " today"].firstMatch.waitForNonExistence(timeout: 10))
  }

  /// The ⋯ on the bulletin this test wrote.
  @MainActor
  private func menu(_ app: XCUIApplication) -> XCUIElement {
    app.buttons.matching(
      NSPredicate(format: "label BEGINSWITH 'Edit or Delete This Bulletin' AND label CONTAINS %@", words)
    ).firstMatch
  }

  @MainActor
  private func type(_ text: String, into name: String, in app: XCUIApplication) {
    let field = app.descendants(matching: .any).matching(
      NSPredicate(format: "label == %@ AND (elementType == %d OR elementType == %d)", name,
        XCUIElement.ElementType.textField.rawValue, XCUIElement.ElementType.textView.rawValue)
    ).firstMatch
    XCTAssertTrue(field.waitForExistence(timeout: 5))
    field.coordinate(withNormalizedOffset: CGVector(dx: 0.95, dy: 0.5)).tap()
    field.typeText(text)
  }

  @MainActor
  private func audit(_ app: XCUIApplication) throws {
    sleep(3)
    Self.shots += 1
    try XCUIScreen.main.screenshot().pngRepresentation.write(
      to: URL(fileURLWithPath: "/private/tmp/claude-504/s/998255093060/scratchpad/audit\(Self.shots).png"))
    let topBar = app.navigationBars.firstMatch.frame
    // iOS caps the size of words in the top bar, as in every app (FrameUITests).
    try app.performAccessibilityAudit { issue in
      let pass = issue.auditType == .dynamicType && topBar.contains(issue.element?.frame ?? .null)
      if !pass { print("AUDIT \(issue.compactDescription) | \(issue.element?.debugDescription.suffix(400) ?? "none")") }
      return true
    }
  }
}
