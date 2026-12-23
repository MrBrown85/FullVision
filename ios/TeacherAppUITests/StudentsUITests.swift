import XCTest

/// The Students tab's main path in Demo Mode: the card, All Students,
/// the Profile with a competency open, and Follow Up.
final class StudentsUITests: XCTestCase {
  @MainActor
  func testCardAllStudentsAndProfile() throws {
    let app = XCUIApplication()
    app.launchArguments = ["-signedOut", "-td-mobile-tab", "students"]
    app.launchEnvironment["FV_STORE"] = UUID().uuidString
    app.launch()
    app.buttons["Try Demo Mode"].tap()

    let name = app.buttons["Cece Adeyemi, All Students"]
    XCTAssertTrue(name.waitForExistence(timeout: 20))
    // The top bar comes a moment after the card.
    XCTAssertTrue(app.buttons["Sort Students"].waitForExistence(timeout: 5))

    name.tap()
    let search = app.searchFields["Search Students"]
    XCTAssertTrue(search.waitForExistence(timeout: 5))
    search.tap()
    search.typeText("noor")
    app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "Noor Al-Rashid,")).firstMatch.tap()
    let noor = app.buttons["Noor Al-Rashid, All Students"]
    XCTAssertTrue(noor.waitForExistence(timeout: 5))

    // The cards beside Noor's are laid out too: tap the Profile on screen.
    let profiles = app.buttons.matching(identifier: "Profile").allElementsBoundByIndex
    try XCTUnwrap(profiles.first { $0.isHittable }).tap()
    XCTAssertTrue(app.navigationBars["Noor Al-Rashid"].waitForExistence(timeout: 5))
    let competencies = app.buttons["Competencies"]
    for _ in 0..<8 where !competencies.isHittable { app.swipeUp() }
    competencies.tap()
    app.swipeUp()
  }
}
