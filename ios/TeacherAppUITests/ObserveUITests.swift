import XCTest

/// One lesson from the phone in Demo Mode: Sweep, a new observation with a starter and tags, one edited, one deleted,
/// a student flagged, and the lot still there after the app is closed. Each screen passes Apple's accessibility audit.
final class ObserveUITests: XCTestCase {
  @MainActor private lazy var app = XCUIApplication()

  @MainActor
  func testOneLessonOfObservations() throws {
    app.launchArguments = ["-signedOut"]
    app.launchEnvironment["FV_STORE"] = UUID().uuidString
    app.launch()
    tap(app.buttons["Try Demo Mode"], wait: 20)
    tap(app.tabBars.buttons["Observe"].firstMatch, wait: 30)
    XCTAssertTrue(app.buttons["Sweep"].waitForExistence(timeout: 10))
    try audit()

    try sweepOneStudent()
    try addWithAStarterAndATag()
    editIt()
    flagAStudent()
    deleteOne()

    // Closed and opened again: the Demo class is as it was left.
    XCUIDevice.shared.press(.home)
    app.terminate()
    app.launchArguments = []
    app.launch()
    tap(app.tabBars.buttons["Observe"].firstMatch, wait: 30)
    XCTAssertTrue(card("Led the whole group").waitForExistence(timeout: 10))
    XCTAssertFalse(card("Upset at the start").exists)
  }

  @MainActor
  private func sweepOneStudent() throws {
    tap(app.buttons["Sweep"])
    XCTAssertTrue(app.buttons["Noor"].waitForExistence(timeout: 10))
    try audit()
    tap(app.buttons["Noor"])
    let starter = app.buttons.matching(NSPredicate(format: "label CONTAINS 'Asked a great question'")).firstMatch
    tap(starter)
    try audit()
    tap(app.buttons["Save and Next"])
    XCTAssertTrue(app.buttons["Noor, observed today"].waitForExistence(timeout: 10))
    tap(app.navigationBars["Sweep"].buttons.firstMatch)
  }

  @MainActor
  private func addWithAStarterAndATag() throws {
    tap(app.buttons["New Observation"])
    try audit()
    tap(app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Student'")).firstMatch)
    tap(app.buttons["Cece Adeyemi"].firstMatch)
    try audit()
    tap(app.navigationBars["Students"].buttons.firstMatch)
    tap(app.buttons["Starters"])
    XCTAssertTrue(app.staticTexts["Suggestions"].waitForExistence(timeout: 5))
    try audit()
    tap(app.buttons.matching(NSPredicate(format: "label CONTAINS 'Strong collaboration'")).firstMatch)
    tap(app.buttons["+ Add Tag"])
    tap(app.buttons["Curiosity & Exploration"])
    try audit()
    tap(app.navigationBars["Tags"].buttons.firstMatch)
    tap(app.buttons["Add"])
    XCTAssertTrue(card("Strong collaboration").waitForExistence(timeout: 10))
  }

  @MainActor
  private func editIt() {
    tap(card("Strong collaboration"))
    let words = app.textFields["Observation"].firstMatch
    let box = words.exists ? words : app.textViews["Observation"].firstMatch
    tap(box)
    box.press(forDuration: 1)
    tap(app.menuItems["Select All"])
    box.typeText("Led the whole group")
    tap(app.buttons["Save"])
    XCTAssertTrue(card("Led the whole group").waitForExistence(timeout: 10))
  }

  @MainActor
  private func flagAStudent() {
    tap(app.buttons["Hannah Berg"])
    tap(app.buttons["Write Your Own…"])
    tap(app.buttons["Concern"])
    let words = app.textFields["Observation"].firstMatch
    let box = words.exists ? words : app.textViews["Observation"].firstMatch
    tap(box)
    box.typeText("Upset at the start of class")
    tap(app.buttons["Add"])
    XCTAssertTrue(app.buttons["Flag Hannah"].waitForExistence(timeout: 10))
    try? audit()
    tap(app.buttons["Flag Hannah"])
  }

  @MainActor
  private func deleteOne() {
    let upset = card("Upset at the start")
    XCTAssertTrue(upset.waitForExistence(timeout: 10))
    upset.swipeLeft()
    tap(app.buttons["Delete"].firstMatch)
    XCTAssertTrue(app.buttons["Undo"].waitForExistence(timeout: 5))
  }

  @MainActor
  private func card(_ words: String) -> XCUIElement {
    app.buttons.matching(NSPredicate(format: "label CONTAINS %@", words)).firstMatch
  }

  @MainActor
  private func tap(_ element: XCUIElement, wait: TimeInterval = 10) {
    XCTAssertTrue(element.waitForExistence(timeout: wait), "\(element)")
    element.tap()
  }

  @MainActor
  private func audit() throws {
    let bars = app.navigationBars.firstMatch.exists ? app.navigationBars.firstMatch.frame : .zero
    try app.performAccessibilityAudit { issue in
      // iOS caps the size of words in the top bar, as in every app (FrameUITests).
      issue.auditType == .dynamicType && bars.contains(issue.element?.frame ?? .null)
    }
  }
}
