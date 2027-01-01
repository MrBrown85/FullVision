import XCTest

/// One lesson from the phone in Demo Mode: Sweep, a new observation with a starter and tags, one edited, one deleted,
/// a student flagged, and the lot still there after the app is closed.
final class ObserveUITests: XCTestCase {
  @MainActor private lazy var app = XCUIApplication()
  /// How the list names the one this lesson adds.
  private let concern = "Concern, Hannah Berg"

  @MainActor
  func testOneLessonOfObservations() throws {
    app.launchArguments = ["-signedOut"]
    app.launchEnvironment["FV_STORE"] = UUID().uuidString
    app.launch()
    tap(app.buttons["Try Demo Mode"], wait: 20)
    tap(app.tabBars.buttons["Observe"].firstMatch, wait: 30)
    XCTAssertTrue(app.buttons["Sweep"].waitForExistence(timeout: 30))

    try sweepOneStudent()
    try addWithAStarterAndATag()
    editIt()
    try flagAStudent()
    deleteOne()

    // Closed and opened again: the Demo class is as it was left.
    XCUIDevice.shared.press(.home)
    app.terminate()
    app.launchArguments = []
    app.launch()
    tap(app.tabBars.buttons["Observe"].firstMatch, wait: 30)
    XCTAssertTrue(card("Led the whole group").waitForExistence(timeout: 30))
    // By whose it is: its words would be hidden now, there or not.
    XCTAssertFalse(card(concern).exists)
  }

  /// The same screens at the largest text size, where a name or a word that has no room is cut off.
  @MainActor
  func testTheScreensAtTheLargestTextSize() throws {
    app.launchArguments = [
      "-signedOut", "-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXXXL",
    ]
    app.launchEnvironment["FV_STORE"] = UUID().uuidString
    app.launch()
    tap(app.buttons["Try Demo Mode"], wait: 20)
    tap(app.tabBars.buttons["Observe"].firstMatch, wait: 30)
    XCTAssertTrue(app.buttons["Sweep"].waitForExistence(timeout: 30))

    tap(app.buttons["Sweep"])
    tap(app.buttons["Hannah"])
    app.swipeUp()
    tap(app.navigationBars["Sweep"].buttons.firstMatch)

    app.swipeUp()
    openTheBox()
    tap(app.buttons["Choose Students"])
    tap(app.buttons["Done"])
  }

  @MainActor
  private func sweepOneStudent() throws {
    tap(app.buttons["Sweep"])
    XCTAssertTrue(app.buttons["Noor"].waitForExistence(timeout: 30))
    tap(app.buttons["Noor"])
    let starter = app.buttons.matching(NSPredicate(format: "label CONTAINS 'Asked a great question'")).firstMatch
    tap(starter)
    tap(app.buttons["Save and Next"])
    XCTAssertTrue(app.buttons["Undo"].waitForExistence(timeout: 30))
    tap(app.navigationBars["Sweep"].buttons.firstMatch)
  }

  @MainActor
  private func addWithAStarterAndATag() throws {
    // The box by the tabs opens the card, with the keyboard on its words.
    openTheBox()
    tap(app.buttons["Choose Students"])
    tap(app.buttons["Cece Adeyemi"].firstMatch)
    tap(app.buttons["Done"])
    tap(app.buttons["Starters"])
    XCTAssertTrue(app.navigationBars["Starters"].waitForExistence(timeout: 30))
    tap(app.buttons.matching(NSPredicate(format: "label CONTAINS 'Strong collaboration'")).firstMatch)
    tap(app.buttons["Tags"])
    tap(app.buttons["Curiosity & Exploration"])
    tap(app.buttons["Done"])
    tap(app.buttons["Add"])
    XCTAssertTrue(card("Strong collaboration").waitForExistence(timeout: 30))
  }

  @MainActor
  private func editIt() {
    tap(card("Strong collaboration"))
    XCTAssertTrue(app.buttons["Stop Editing"].waitForExistence(timeout: 30))
    let box = box()
    tap(box)
    box.press(forDuration: 1)
    tap(app.menuItems["Select All"])
    box.typeText("Led the whole group")
    tap(app.buttons["Save"])
    XCTAssertTrue(card("Led the whole group").waitForExistence(timeout: 30))
  }

  @MainActor
  private func flagAStudent() throws {
    app.buttons["Hannah Berg"].press(forDuration: 1)
    tap(app.buttons["Write Your Own…"])
    // The composer's dot, not the feed's Concern filter.
    tap(app.buttons["kind-concern"])
    let box = box()
    tap(box)
    box.typeText("Upset at the start of class")
    tap(app.buttons["Add"])
    XCTAssertTrue(app.buttons["Flag Hannah"].waitForExistence(timeout: 30))
    tap(app.buttons["Flag Hannah"])
  }

  @MainActor
  private func deleteOne() {
    // A Concern's words wait for Show, as others may see the screen.
    XCTAssertTrue(card(concern).waitForExistence(timeout: 30))
    let upset = card("Upset at the start")
    XCTAssertFalse(upset.exists)
    tap(app.buttons["Show Note About Hannah Berg"].firstMatch)
    XCTAssertTrue(upset.waitForExistence(timeout: 10))
    upset.swipeLeft()
    tap(app.buttons["Delete"].firstMatch)
    // Every delete asks first, naming the student.
    XCTAssertTrue(app.alerts["Delete Hannah Berg’s Observation?"].waitForExistence(timeout: 10))
    tap(app.alerts.buttons["Delete"])
    XCTAssertTrue(app.buttons["Undo"].waitForExistence(timeout: 30))
  }

  @MainActor
  private func openTheBox() {
    tap(app.buttons["Write an Observation"])
    XCTAssertTrue(box().waitForExistence(timeout: 10))
    XCTAssertTrue(app.keyboards.firstMatch.waitForExistence(timeout: 10))
  }

  /// The composer's words box: a text field, or a text view once it has grown.
  @MainActor
  private func box() -> XCUIElement {
    let words = app.textFields["Observation"].firstMatch
    return words.exists ? words : app.textViews["Observation"].firstMatch
  }

  @MainActor
  private func card(_ words: String) -> XCUIElement {
    app.buttons.matching(NSPredicate(format: "label CONTAINS %@", words)).firstMatch
  }

  @MainActor
  private func tap(_ element: XCUIElement, wait: TimeInterval = 30) {
    XCTAssertTrue(element.waitForExistence(timeout: wait), "\(element)")
    element.tap()
  }
}
