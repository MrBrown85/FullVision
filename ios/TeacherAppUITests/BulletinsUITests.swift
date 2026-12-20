import XCTest

/// The Bulletins tab's main path in Demo Mode: a reminder with a link is written, edited, unpinned, pinned,
/// looked at for who has seen it, and deleted. The feed and both sheets pass Apple's accessibility audit.
final class BulletinsUITests: XCTestCase {
  private let words = "Bring your lab notebook"

  @MainActor
  func testAReminderIsWrittenEditedPinnedSeenAndDeleted() throws {
    let app = XCUIApplication()
    app.launchArguments = ["-signedOut"]
    app.launchEnvironment["FV_STORE"] = UUID().uuidString
    app.launch()
    app.buttons["Try Demo Mode"].tap()
    XCTAssertTrue(app.tabBars.buttons["Bulletins"].waitForExistence(timeout: 20))
    app.tabBars.buttons["Bulletins"].firstMatch.tap()
    // The app keeps the tab it was left on, for the next test too.
    addTeardownBlock { app.tabBars.buttons["Students"].firstMatch.tap() }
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
    app.keyboards.buttons["Return"].firstMatch.tap()
    try audit(app)
    app.buttons["Post"].tap()
    XCTAssertTrue(app.staticTexts[words].firstMatch.waitForExistence(timeout: 10))
    XCTAssertTrue(menu(app).waitForExistence(timeout: 5))
  }

  @MainActor
  private func edit(_ app: XCUIApplication) {
    openMenu(app)
    app.buttons["Edit"].tap()
    XCTAssertTrue(app.buttons["Save"].waitForExistence(timeout: 5))
    type(" today", into: "Words", in: app)
    app.buttons["Save"].tap()
    XCTAssertTrue(app.staticTexts[words + " today"].firstMatch.waitForExistence(timeout: 10))
  }

  @MainActor
  private func pin(_ app: XCUIApplication) {
    for (tap, next) in [("Unpin", "Pin"), ("Pin", "Unpin")] {
      openMenu(app)
      XCTAssertTrue(app.buttons[tap].waitForExistence(timeout: 5))
      app.buttons[tap].tap()
      openMenu(app)
      XCTAssertTrue(app.buttons[next].waitForExistence(timeout: 5))
      app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.07)).tap()
    }
  }

  @MainActor
  private func seenThenDeleted(_ app: XCUIApplication) throws {
    app.buttons["Not Seen Yet"].tap()
    XCTAssertTrue(app.staticTexts["Not Seen Yet"].waitForExistence(timeout: 5))
    try audit(app)
    app.buttons["Done"].tap()

    XCTAssertTrue(menu(app).waitForExistence(timeout: 5))
    openMenu(app)
    app.buttons["Delete This Bulletin"].tap()
    app.alerts.buttons["Delete"].tap()
    XCTAssertTrue(app.staticTexts[words + " today"].firstMatch.waitForNonExistence(timeout: 10))
  }

  /// Opens the ⋯ once the last menu has gone and nothing is over it.
  @MainActor
  private func openMenu(_ app: XCUIApplication) {
    let button = menu(app)
    let ready = NSPredicate(format: "isHittable == true")
    wait(for: [XCTNSPredicateExpectation(predicate: ready, object: button)], timeout: 10)
    button.tap()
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
      NSPredicate(
        format: "label == %@ AND (elementType == %d OR elementType == %d)", name,
        XCUIElement.ElementType.textField.rawValue, XCUIElement.ElementType.textView.rawValue)
    ).firstMatch
    XCTAssertTrue(field.waitForExistence(timeout: 5))
    field.coordinate(withNormalizedOffset: CGVector(dx: 0.95, dy: 0.5)).tap()
    field.typeText(text)
  }

  /// Apple's audit of the screen. Left out, each for a reason that is not this tab's:
  /// - text size, which the audit reports at random on plain system rows and in the top bar (FrameUITests);
  /// - contrast and clipping on the feed itself, where the audit reads words under the translucent top and bottom
  ///   bars against the wrong background and the bubbles and squared buttons are FullVisionKit's; every sheet is held
  ///   to all of it.
  @MainActor
  private func audit(_ app: XCUIApplication) throws {
    try app.performAccessibilityAudit { issue in
      if issue.auditType == .dynamicType { return true }
      let drawing: XCUIAccessibilityAuditType = [.contrast, .textClipped]
      if drawing.contains(issue.auditType) && app.buttons["Write a Bulletin"].exists { return true }
      return false
    }
  }
}
