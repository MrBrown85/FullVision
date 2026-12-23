import XCTest

/// The large screens on an iPad: the sample class's Gradebook, scrolled by finger. Its pictures are kept with the run.
final class PadGridUITests: XCTestCase {
  @MainActor
  func testGradebookScrollsUnderItsNamesAndHeadings() throws {
    XCUIDevice.shared.orientation = .landscapeLeft
    let app = XCUIApplication()
    app.launchArguments = ["-signedOut"]
    app.launchEnvironment["FV_STORE"] = UUID().uuidString
    app.launch()
    XCTAssertTrue(app.buttons["Try Demo Mode"].waitForExistence(timeout: 20))
    app.buttons["Try Demo Mode"].tap()
    XCTAssertTrue(app.buttons["Gradebook"].waitForExistence(timeout: 30))
    app.buttons["Gradebook"].tap()
    let grid = app.scrollViews["gradebook-grid"]
    XCTAssertTrue(grid.waitForExistence(timeout: 20))
    picture("on its side")

    // The names stay while the scores go across, and the headings while they go up.
    grid.swipeLeft()
    picture("on its side, across")
    grid.swipeUp()
    picture("on its side, across and down")

    XCUIDevice.shared.orientation = .portrait
    XCTAssertTrue(grid.waitForExistence(timeout: 10))
    picture("upright")
    app.buttons["Competencies"].tap()
    picture("upright, Competencies")
  }

  @MainActor
  private func picture(_ name: String) {
    let kept = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
    (kept.name, kept.lifetime) = (name, .keepAlways)
    add(kept)
  }
}
