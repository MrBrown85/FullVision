import XCTest

/// The app as a teacher meets it: Sign In, then Demo Mode's frame.
final class FrameUITests: XCTestCase {
  @MainActor
  func testSignInOpensDemoFrame() throws {
    let app = XCUIApplication()
    app.launchArguments = ["-signedOut"]
    app.launchEnvironment["FV_STORE"] = UUID().uuidString
    app.launch()

    XCTAssertTrue(app.buttons["Try Demo Mode"].waitForExistence(timeout: 10))
    app.buttons["Try Demo Mode"].tap()
    XCTAssertTrue(app.tabBars.buttons["Grade"].waitForExistence(timeout: 20))
    XCTAssertTrue(app.buttons["Choose a Class, Science 8, Demo"].waitForExistence(timeout: 5))
    XCTAssertTrue(app.buttons["Sync Status, All changes saved"].waitForExistence(timeout: 5))
  }
}
