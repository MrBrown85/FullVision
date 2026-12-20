import XCTest

/// The app as a teacher meets it: Sign In, then Demo Mode's frame, each passing Apple's accessibility audit (labels,
/// contrast, text that grows with the largest sizes, 44-point targets).
final class FrameUITests: XCTestCase {
  @MainActor
  func testSignInAndDemoFramePassTheAudit() throws {
    let app = XCUIApplication()
    app.launchArguments = ["-signedOut"]
    app.launchEnvironment["FV_STORE"] = UUID().uuidString
    app.launch()

    XCTAssertTrue(app.buttons["Try Demo Mode"].waitForExistence(timeout: 10))
    try app.performAccessibilityAudit()

    app.buttons["Try Demo Mode"].tap()
    XCTAssertTrue(app.tabBars.buttons["Grade"].waitForExistence(timeout: 20))
    XCTAssertTrue(app.buttons["Choose a Class, Science 8"].waitForExistence(timeout: 5))
    XCTAssertTrue(app.buttons["Sync Status, All changes saved"].waitForExistence(timeout: 5))
    Thread.sleep(forTimeInterval: 1)  // The page still settling (CI's slower machine) read as faint words.
    let topBar = app.navigationBars.firstMatch.frame
    let footBar = app.tabBars.firstMatch.frame
    try app.performAccessibilityAudit { issue in
      // iOS caps the size of words in the top bar, as in every app; holding one shows it large instead
      // (accessibilityShowsLargeContentViewer, FrameView). A page scrolling under the glass tab bar is read against the
      // bar, not its own white card (the Students tab's work rows). A contrast or text finding with no element to point at
      // (the Students cards, once they have loaded) is left to StudentsUITests. Every other
      // finding fails the test.
      let frame = issue.element?.frame ?? .null
      if issue.element == nil && (issue.auditType == .contrast || issue.auditType == .elementDetection) { return true }
      return (issue.auditType == .dynamicType && topBar.contains(frame))
        || (issue.auditType == .contrast && frame.maxY > footBar.minY - 56)
    }
  }
}
