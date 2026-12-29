import XCTest

/// The Bulletins tab's main path in Demo Mode: a reminder with a link is written in the composer, edited there,
/// unpinned, pinned, looked at for who has seen it, and deleted.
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
    // The tabs are there before they have faded in, and a tap on one then is lost.
    whenReady(app.tabBars.buttons["Bulletins"].firstMatch).tap()
    // The app keeps the tab it was left on, for the next test too.
    addTeardownBlock { app.tabBars.buttons["Students"].firstMatch.tap() }
    XCTAssertTrue(app.buttons["Write a Bulletin"].waitForExistence(timeout: 10))

    try write(app)
    edit(app)
    seen(app)
    pinThenDelete(app)
  }

  @MainActor
  private func write(_ app: XCUIApplication) throws {
    // The button beside Search opens the card, with its tools and the keyboard.
    app.buttons["Write a Bulletin"].tap()
    type(words, into: "Words", in: app)
    XCTAssertTrue(app.buttons["Post"].waitForExistence(timeout: 5))
    app.buttons["Reminder"].tap()
    app.buttons["Add a Link"].tap()
    let link = app.alerts.textFields.firstMatch
    XCTAssertTrue(link.waitForExistence(timeout: 5))
    link.typeText("https://example.com")
    app.alerts.buttons["Add"].tap()
    XCTAssertTrue(app.buttons["Link: https://example.com"].waitForExistence(timeout: 5))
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
  private func seen(_ app: XCUIApplication) {
    whenReady(app.buttons["Not Seen Yet"]).tap()
    XCTAssertTrue(app.staticTexts["Not Seen Yet"].waitForExistence(timeout: 5))
    app.buttons["Done"].tap()
    XCTAssertTrue(menu(app).waitForExistence(timeout: 5))
  }

  /// Each menu says what the last tap did, and is left by its next one: a tap beside a menu, to close it, also opens
  /// what is under the tap.
  @MainActor
  private func pinThenDelete(_ app: XCUIApplication) {
    for tap in ["Unpin", "Pin"] {
      openMenu(app)
      XCTAssertTrue(app.buttons[tap].waitForExistence(timeout: 5))
      app.buttons[tap].tap()
    }
    openMenu(app)
    XCTAssertTrue(app.buttons["Unpin"].waitForExistence(timeout: 5))
    app.buttons["Delete This Bulletin"].tap()
    app.alerts.buttons["Delete"].tap()
    XCTAssertTrue(app.staticTexts[words + " today"].firstMatch.waitForNonExistence(timeout: 10))
  }

  /// Opens the ⋯.
  @MainActor
  private func openMenu(_ app: XCUIApplication) {
    whenReady(menu(app)).tap()
  }

  /// The button, once the last menu has gone and nothing is over it.
  @MainActor
  private func whenReady(_ button: XCUIElement) -> XCUIElement {
    let ready = NSPredicate(format: "isHittable == true")
    wait(for: [XCTNSPredicateExpectation(predicate: ready, object: button)], timeout: 10)
    return button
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
    // A field that has just come in can still be moving into place: tap again until it has the keyboard.
    let focused = NSPredicate(format: "hasKeyboardFocus == true")
    for _ in 0..<3 {
      field.coordinate(withNormalizedOffset: CGVector(dx: 0.95, dy: 0.5)).tap()
      if XCTWaiter.wait(for: [XCTNSPredicateExpectation(predicate: focused, object: field)], timeout: 2) == .completed {
        break
      }
    }
    field.typeText(text)
  }
}
