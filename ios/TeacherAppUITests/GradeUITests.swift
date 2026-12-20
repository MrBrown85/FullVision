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

    XCTAssertTrue(app.buttons["Return and Next"].firstMatch.waitForExistence(timeout: 10))
    try audit(app)
    try readAndMark(app)
    var cards = 0
    while !app.staticTexts["All Caught Up"].exists, cards < 6 {
      cards += 1
      gradeCard(app)
      let names = ["Return and Next", "Return and Finish"]
      let button = app.buttons.allElementsBoundByIndex.first { names.contains($0.label) && $0.isHittable }
      try XCTUnwrap(button).tap()
      _ = app.staticTexts["All Caught Up"].waitForExistence(timeout: 1)
    }
    XCTAssertTrue(app.staticTexts["All Caught Up"].waitForExistence(timeout: 5))
    app.buttons["Done"].tap()

    app.terminate()
    app.launchArguments = []
    app.launch()
    // Nothing is left to grade on it, so it has left the To Grade list: the levels and returns were kept.
    XCTAssertTrue(app.buttons["To Return 2"].waitForExistence(timeout: 20))
    XCTAssertFalse(app.buttons["To Grade 33"].exists)
    XCTAssertFalse(row.exists)
  }

  /// Proficient on every row of the card on screen; the cards either side are there too, off the screen.
  @MainActor
  private func gradeCard(_ app: XCUIApplication) {
    for _ in 0..<10 {
      let rows = app.groups(named: "Level for").allElementsBoundByIndex
      guard
        let row = rows.first(where: {
          (0..<app.frame.maxX).contains($0.frame.minX) && !$0.buttons["Proficient"].isSelected
        })
      else { return }
      for _ in 0..<8 where !row.buttons["Proficient"].isHittable { app.swipeUp() }
      row.buttons["Proficient"].tap()
      // A level shows once the engine has saved it; the rows are read again after that.
      Thread.sleep(forTimeInterval: 1)
    }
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

  /// Four findings the audit makes that are not real, each kept as narrow as it can be; every other finding fails:
  /// - iOS caps the size of words in the top bar, as FrameUITests says.
  /// - Words scrolling under the tab bar or the Return bar are read through the bar's blur.
  /// - The class switch's words (#1D1D1F on #E4E4E7, about 14 to 1) are read as low contrast.
  /// - The student's handwriting in a photo of their work is read as text with no element; the page is named as a whole.
  @MainActor
  private func audit(_ app: XCUIApplication) throws {
    let topBar = app.navigationBars.firstMatch.frame
    let bottom = app.frame.maxY - 130
    let named = app.groups(named: "Assessments").firstMatch
    let switcher = named.exists ? named.frame : .null
    let onPage = app.scrollViews["The page"].exists
    try app.performAccessibilityAudit { issue in
      let frame = issue.element?.frame ?? .null
      return (issue.auditType == .dynamicType && topBar.contains(frame))
        || (issue.auditType == .contrast && (frame.maxY > bottom || switcher.contains(frame)))
        || (issue.auditType == .elementDetection && issue.element == nil && onPage)
    }
  }
}

extension XCUIApplication {
  fileprivate func groups(named start: String) -> XCUIElementQuery {
    otherElements.matching(NSPredicate(format: "label BEGINSWITH %@", start))
  }
}
