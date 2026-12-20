import XCTest

/// A class's work graded from the list to Return and Finish, and still graded when the app is opened again.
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

    // The counts are read from the screen: Demo Mode's work is dated from today, so they change with the day.
    let row = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", piece)).firstMatch
    XCTAssertTrue(row.waitForExistence(timeout: 10))
    let waiting = try XCTUnwrap(count(in: row.label, before: " to Grade"))
    let toGrade = try XCTUnwrap(count(in: segment(app, "To Grade").label, before: nil))
    row.tap()

    XCTAssertTrue(app.buttons["Return and Next"].firstMatch.waitForExistence(timeout: 10))
    try readAndMark(app)
    // As many as the row said were waiting; a group shares one card, so there may be fewer.
    for _ in 0..<waiting {
      gradeCard(app)
      let button = try XCTUnwrap(returnButton(app))
      tap(app, button.frame)
      if button.name == "Return and Finish" { break }
    }
    XCTAssertTrue(app.staticTexts["All Caught Up"].waitForExistence(timeout: 10))
    app.buttons["Done"].tap()

    app.terminate()
    app.launchArguments = []
    app.launch()
    // Nothing is left to grade on it, so it has left the To Grade list: the levels and returns were kept.
    let after = segment(app, "To Grade")
    XCTAssertTrue(after.waitForExistence(timeout: 20))
    XCTAssertEqual(count(in: after.label, before: nil), toGrade - waiting)
    XCTAssertFalse(row.exists)
  }

  /// One of the list's choices, To Grade or To Return, whose label ends with its count.
  @MainActor
  private func segment(_ app: XCUIApplication, _ name: String) -> XCUIElement {
    app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", name + " ")).firstMatch
  }

  /// The number in "4 to Grade, …" (before " to Grade") or at the end of "To Grade 33" (before nil).
  private func count(in label: String, before end: String?) -> Int? {
    let words = end.flatMap { label.components(separatedBy: $0).first } ?? label
    return words.split(separator: " ").last.flatMap { Int($0) }
  }

  /// Proficient on every row of the card on screen; the cards either side are there too, off the screen. Once the
  /// card has stopped sliding in, each row's button is found in one snapshot of the screen and tapped where it is,
  /// and the level must show as chosen within ten seconds or the test fails. Every wait is bounded, for CI.
  @MainActor
  private func gradeCard(_ app: XCUIApplication) {
    var rows = onScreen(app)
    for _ in 0..<20 {
      Thread.sleep(forTimeInterval: 0.5)
      let now = onScreen(app)
      if now == rows, !now.isEmpty { break }
      rows = now
    }
    XCTAssertFalse(rows.isEmpty)
    for name in rows.map(\.name) {
      guard var level = proficient(app, on: name) else { return XCTFail("\(name) left the screen") }
      if level.selected { continue }
      // The Return bar sits over the bottom of the card: a row under it is scrolled clear once.
      let bar = returnButton(app)?.frame.minY ?? app.frame.maxY
      if level.frame.maxY > bar {
        app.swipeUp(velocity: .slow)
        guard let moved = proficient(app, on: name) else { return XCTFail("\(name) left the screen") }
        level = moved
      }
      XCTAssertLessThan(level.frame.maxY, bar, "\(name) is still under the Return bar")
      tap(app, level.frame)
      var chosen = false
      for _ in 0..<20 where !chosen {
        Thread.sleep(forTimeInterval: 0.5)
        chosen = proficient(app, on: name)?.selected == true
      }
      XCTAssertTrue(chosen, "\(name) took no level")
    }
  }

  /// The Proficient button of the row with this name on the card on screen: where it is, and whether it is chosen.
  @MainActor
  private func proficient(_ app: XCUIApplication, on name: String) -> (frame: CGRect, selected: Bool)? {
    guard let screen = try? app.snapshot() else { return nil }
    var found: (frame: CGRect, selected: Bool)?
    func look(_ element: XCUIElementSnapshot, inRow: Bool) {
      let row = inRow || (element.label == name && (0..<screen.frame.maxX).contains(element.frame.minX))
      if row, element.elementType == .button, element.label == "Proficient" {
        found = (element.frame, element.isSelected)
      }
      for child in element.children where found == nil { look(child, inRow: row) }
    }
    look(screen, inRow: false)
    return found
  }

  @MainActor
  private func tap(_ app: XCUIApplication, _ frame: CGRect) {
    app.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: frame.midX, dy: frame.midY)).tap()
  }

  /// Return and Next, or Return and Finish on the last card, read from one snapshot of the screen as the cards move.
  @MainActor
  private func returnButton(_ app: XCUIApplication) -> Spot? {
    let names = ["Return and Next", "Return and Finish"]
    for _ in 0..<20 {
      if let screen = try? app.snapshot(),
        let spot = find(
          in: screen,
          where: {
            $0.elementType == .button && names.contains($0.label) && $0.isEnabled
              && (0..<screen.frame.maxX).contains($0.frame.midX) && $0.frame.maxY <= screen.frame.maxY
          }
        ).first
      {
        return spot
      }
      Thread.sleep(forTimeInterval: 0.5)
    }
    return nil
  }

  /// Every element in a snapshot that passes the test, with where it is.
  @MainActor
  private func find(in screen: XCUIElementSnapshot, where test: (XCUIElementSnapshot) -> Bool) -> [Spot] {
    var found: [Spot] = []
    func look(_ element: XCUIElementSnapshot) {
      if test(element) { found.append(Spot(name: element.label, frame: element.frame)) }
      element.children.forEach(look)
    }
    look(screen)
    return found
  }

  /// The level rows on the card in the middle of the screen, with where each is, to see when the card has settled.
  /// One snapshot of the screen, so a row leaving while it is read can't fail the test.
  @MainActor
  private func onScreen(_ app: XCUIApplication) -> [Spot] {
    guard let screen = try? app.snapshot() else { return [] }
    return find(in: screen) {
      $0.elementType == .other && $0.label.hasPrefix("Level for") && (0..<screen.frame.maxX).contains($0.frame.minX)
    }
  }

  /// The first page full screen, one line drawn on it and kept.
  @MainActor
  private func readAndMark(_ app: XCUIApplication) throws {
    app.buttons["Page 1 of Aiden’s work"].tap()
    XCTAssertTrue(app.buttons["Mark Up"].waitForExistence(timeout: 5))
    app.buttons["Mark Up"].tap()
    let page = app.scrollViews["The page"]
    XCTAssertTrue(page.waitForExistence(timeout: 5))
    page.coordinate(withNormalizedOffset: CGVector(dx: 0.2, dy: 0.5))
      .press(forDuration: 0.05, thenDragTo: page.coordinate(withNormalizedOffset: CGVector(dx: 0.7, dy: 0.5)))
    let undone = XCTNSPredicateExpectation(
      predicate: NSPredicate(format: "isEnabled == true"), object: app.buttons["Undo"])
    XCTAssertEqual(XCTWaiter().wait(for: [undone], timeout: 10), .completed)
    app.buttons["Done"].tap()
    app.buttons["Close"].tap()
  }
}

private struct Spot: Equatable {
  let name: String
  let frame: CGRect
}
