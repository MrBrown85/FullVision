import XCTest

/// A class's work graded from the list to Return and Finish, and still graded when the app is opened again. The list,
/// the card, Full Screen and Mark Up each pass Apple's accessibility audit on the way.
final class GradeUITests: XCTestCase {
  private let piece = "Light Refraction Lab"

  @MainActor
  func testAClassIsGradedReturnedAndKept() throws {
    continueAfterFailure = false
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
    // Four to grade, as the row said; a group shares one card, so there may be fewer.
    for _ in 0..<4 {
      gradeCard(app)
      let button = try XCTUnwrap(returnButton(app))
      let last = button.label == "Return and Finish"
      button.tap()
      if last { break }
    }
    XCTAssertTrue(app.staticTexts["All Caught Up"].waitForExistence(timeout: 10))
    app.buttons["Done"].tap()

    app.terminate()
    app.launchArguments = []
    app.launch()
    // Nothing is left to grade on it, so it has left the To Grade list: the levels and returns were kept.
    XCTAssertTrue(app.buttons["To Return 2"].waitForExistence(timeout: 20))
    XCTAssertFalse(app.buttons["To Grade 33"].exists)
    XCTAssertFalse(row.exists)
  }

  /// Proficient on every row of the card on screen; the cards either side are there too, off the screen. Once the
  /// card has stopped sliding in, each row is found by its name; a tap scrolls its button into view, and the level
  /// must show as chosen within ten seconds or the test fails. Every wait is bounded, for a slow simulator in CI.
  @MainActor
  private func gradeCard(_ app: XCUIApplication) {
    var rows = onScreen(app)
    for _ in 0..<20 {
      Thread.sleep(forTimeInterval: 0.5)
      let now = onScreen(app)
      if now == rows, !now.isEmpty { break }
      rows = now
    }
    let names = rows.map(\.name)
    XCTAssertFalse(names.isEmpty)
    for name in names {
      let rows = app.otherElements.matching(NSPredicate(format: "label == %@", name)).allElementsBoundByIndex
      guard let row = rows.first(where: { (0..<app.frame.maxX).contains($0.frame.minX) }) else {
        return XCTFail("\(name) left the screen")
      }
      let level = row.buttons["Proficient"]
      if level.isSelected { continue }
      // The Return bar sits over the bottom of the card: a row under it is scrolled clear once.
      let bar = returnButton(app)?.frame.minY ?? app.frame.maxY
      if level.frame.maxY > bar { app.swipeUp(velocity: .slow) }
      XCTAssertLessThan(level.frame.maxY, bar, "\(name) is still under the Return bar")
      level.tap()
      let chosen = XCTNSPredicateExpectation(predicate: NSPredicate(format: "isSelected == true"), object: level)
      XCTAssertEqual(XCTWaiter().wait(for: [chosen], timeout: 10), .completed, "\(name) took no level")
    }
  }

  /// Return and Next, or Return and Finish on the last card.
  @MainActor
  private func returnButton(_ app: XCUIApplication) -> XCUIElement? {
    let names = ["Return and Next", "Return and Finish"]
    for _ in 0..<20 {
      if let button = app.buttons.allElementsBoundByIndex.first(where: { names.contains($0.label) && $0.isHittable }) {
        return button
      }
      Thread.sleep(forTimeInterval: 0.5)
    }
    return nil
  }

  /// The level rows on the card in the middle of the screen, with where each is, to see when the card has settled.
  /// One snapshot of the screen, so a row leaving while it is read can't fail the test.
  @MainActor
  private func onScreen(_ app: XCUIApplication) -> [Spot] {
    guard let screen = try? app.snapshot() else { return [] }
    var rows: [Spot] = []
    func look(_ element: XCUIElementSnapshot) {
      if element.elementType == .other, element.label.hasPrefix("Level for"),
        (0..<screen.frame.maxX).contains(element.frame.minX)
      {
        rows.append(Spot(name: element.label, frame: element.frame))
      }
      element.children.forEach(look)
    }
    look(screen)
    return rows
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
    let undone = XCTNSPredicateExpectation(
      predicate: NSPredicate(format: "isEnabled == true"), object: app.buttons["Undo"])
    XCTAssertEqual(XCTWaiter().wait(for: [undone], timeout: 10), .completed)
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

private struct Spot: Equatable {
  let name: String
  let frame: CGRect
}

extension XCUIApplication {
  fileprivate func groups(named start: String) -> XCUIElementQuery {
    otherElements.matching(NSPredicate(format: "label BEGINSWITH %@", start))
  }
}
