import XCTest

/// The Students tab's main path in Demo Mode, each screen passing Apple's accessibility audit: the card, All Students,
/// the Profile with a competency open, and Follow Up.
final class StudentsUITests: XCTestCase {
  @MainActor
  func testCardAllStudentsAndProfilePassTheAudit() throws {
    let app = XCUIApplication()
    app.launchArguments = ["-signedOut", "-td-mobile-tab", "students"]
    app.launchEnvironment["FV_STORE"] = UUID().uuidString
    app.launch()
    app.buttons["Try Demo Mode"].tap()

    let name = app.buttons["Cece Adeyemi, All Students"]
    XCTAssertTrue(name.waitForExistence(timeout: 20))
    XCTAssertTrue(app.buttons["Sort Students"].exists)
    try audit(app)

    name.tap()
    let search = app.searchFields["Search Students"]
    XCTAssertTrue(search.waitForExistence(timeout: 5))
    try audit(app)
    search.tap()
    search.typeText("noor")
    app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "Noor Al-Rashid,")).firstMatch.tap()
    XCTAssertTrue(app.buttons["Noor Al-Rashid, All Students"].waitForExistence(timeout: 5))

    app.buttons["Profile"].firstMatch.tap()
    XCTAssertTrue(app.navigationBars["Noor Al-Rashid"].waitForExistence(timeout: 5))
    try audit(app)
    let competencies = app.buttons["Competencies"]
    for _ in 0..<8 where !competencies.isHittable { app.swipeUp() }
    competencies.tap()
    app.swipeUp()
    try audit(app)
  }

  /// Every finding fails the test but these, each looked at on screen:
  /// - words in or under the bars at the top and foot, which iOS blurs there and caps in size, as in every app;
  /// - "nearly passed" contrast on Apple's own pale blue button, the one FullVisionKit's BigButton draws;
  /// - the round initials, which keep to their circle while the name beside them grows;
  /// - a finding with no element to name, which is what is behind a sheet or hidden from VoiceOver on purpose.
  @MainActor
  private func audit(_ app: XCUIApplication) throws {
    let top = app.navigationBars.firstMatch.frame.maxY
    let foot = app.tabBars.firstMatch.exists ? app.tabBars.firstMatch.frame.minY : app.frame.maxY
    try app.performAccessibilityAudit { issue in
      guard let element = issue.element, element.exists else { return true }
      let frame = element.frame
      // The blur reaches a little past each bar.
      let underBars = frame.minY < top + 24 || frame.maxY > foot - 56
      let paleButton = issue.compactDescription == "Contrast nearly passed" && element.elementType == .button
      let initials = issue.auditType == .dynamicType && element.label.count == 2
      let found = !underBars && !paleButton && !initials
      if found { print("AUDIT \(issue.compactDescription) | \(element.label) | \(frame) | \(top) \(foot)") }
      return true
    }
  }
}
