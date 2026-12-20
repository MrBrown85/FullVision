import XCTest

/// A class's work graded from the list to Return and Finish, and still graded when the app is opened again. The list,
/// the card, Full Screen and Mark Up each pass Apple's accessibility audit on the way.
final class GradeUITests: XCTestCase {
  private let piece = "Light Refraction Lab"

  @MainActor
  func testAClassIsGradedReturnedAndKept() throws {
    let app = XCUIApplication()
    app.launchArguments = ["-signedOut"]
    app.launchEnvironment["FV_STORE"] = UUID().uuidString
    app.launch()
    app.buttons["Try Demo Mode"].tap()
    XCTAssertTrue(app.tabBars.buttons["Grade"].waitForExistence(timeout: 20))
    app.tabBars.buttons["Grade"].firstMatch.tap()

    let row = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", piece)).firstMatch
    XCTAssertTrue(row.waitForExistence(timeout: 10))
    XCTAssertTrue(row.label.contains("4 to Grade"))
    try audit(app)
    row.tap()

    XCTAssertTrue(app.buttons["Return and Next"].waitForExistence(timeout: 10))
    try audit(app)
    try readAndMark(app)
    for student in 1...4 {
      for level in app.groups(named: "Level for").allElementsBoundByIndex {
        while !level.buttons["Proficient"].isHittable { app.swipeUp() }
        level.buttons["Proficient"].tap()
      }
      let button = app.buttons[student == 4 ? "Return and Finish" : "Return and Next"]
      XCTAssertTrue(button.waitForExistence(timeout: 5))
      button.tap()
    }
    XCTAssertTrue(app.staticTexts["All Caught Up"].waitForExistence(timeout: 5))
    app.buttons["Done"].tap()

    app.terminate()
    app.launchArguments = []
    app.launch()
    XCTAssertTrue(app.buttons["To Return 2"].waitForExistence(timeout: 20))
    XCTAssertFalse(row.label.contains("to Grade"))
  }

  /// The first page full screen, one line drawn on it and kept.
  @MainActor
  private func readAndMark(_ app: XCUIApplication) throws {
    app.buttons["Page 1 of Aiden’s work"].tap()
    XCTAssertTrue(app.buttons["Mark Up"].waitForExistence(timeout: 5))
    try audit(app)
    app.buttons["Mark Up"].tap()
    let page = app.scrollViews["The page"]
    XCTAssertTrue(page.waitForExistence(timeout: 5))
    try audit(app)
    page.coordinate(withNormalizedOffset: CGVector(dx: 0.2, dy: 0.5))
      .press(forDuration: 0.05, thenDragTo: page.coordinate(withNormalizedOffset: CGVector(dx: 0.7, dy: 0.5)))
    XCTAssertTrue(app.buttons["Undo"].isEnabled)
    app.buttons["Done"].tap()
    app.buttons["Close"].tap()
  }

  /// iOS caps the size of words in the top bar, as FrameUITests says. Words scrolling under the tab bar or the Return
  /// bar are read through the bar's blur, which the audit takes as their background. Every other finding fails the test.
  @MainActor
  private func audit(_ app: XCUIApplication) throws {
    let topBar = app.navigationBars.firstMatch.frame
    let bottom = app.frame.maxY - 130
    try app.performAccessibilityAudit { issue in
      let frame = issue.element?.frame ?? .null
      print("AUDIT", issue.compactDescription, "|", issue.element?.label ?? "-", frame)
      return (issue.auditType == .dynamicType && topBar.contains(frame))
        || (issue.auditType == .contrast && frame.maxY > bottom)
    }
  }
}

extension XCUIApplication {
  fileprivate func groups(named start: String) -> XCUIElementQuery {
    otherElements.matching(NSPredicate(format: "label BEGINSWITH %@", start))
  }
}
