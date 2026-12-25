import AppKit
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The Grader on the Mac, opened from a score and worked by the keyboard and by what VoiceOver presses. What was saved is
/// read back each time. Lines of docs/plans/grader-parity.md. One at a time: with two Graders up, SwiftUI takes the
/// keyboard out of a box in the one when a box in the other has it, which no teacher can do.
@Suite(.inTime, .serialized) @MainActor
struct GraderTests {
  let mac: OneMac
  init() throws { mac = try OneMac() }

  /// Points out of 10. Its first three scores are 8, 10 and 9.
  static let points = "sci8q12"
  static let rubric = "sci8a3"

  @Test("A1 A11 C14 T1 T5: a score opens it, 1 to 4 pick, and → goes on")
  func gradesOneAfterAnother() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, Self.rubric)
    let rows = grader.shown.cards.map(\.rowId)
    try page.press("2", "ArrowDown", "1", "ArrowRight", "3")
    try await until { try await page.saved(1, Self.rubric).levels[rows[1]]?.level == 3 }
    let first = try await page.saved(0, Self.rubric)
    #expect(first.levels[rows[0]]?.level == 2 && first.levels[rows[1]]?.level == 1)
  }

  @Test("C11 C12 L37 T3: scores typed as fast as keys go in each land on the student they were typed for")
  func typesDownTheClass() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let third = try await page.saved(2, Self.points)
    let grader = try await page.open(0, Self.points)
    try page.press("7", "Enter", "4", ".", "5", "Enter")
    try await until { try grader.shown.cell == page.at(2, Self.points).cell }
    try await page.settle()
    #expect(try await page.saved(0, Self.points).points == 7)
    #expect(try await page.saved(1, Self.points).points == 4.5)
    #expect(try await page.saved(2, Self.points).points == third.points)
    // The next score is selected, so what is typed takes its place.
    try page.press("6", "Escape", "Escape")
    try await page.isClosed()
    #expect(try await page.saved(2, Self.points).points == third.points)
  }

  @Test("A keyboard faster than the screen: what is typed after a score is clicked is the Grader's, not the grid's")
  func keepsEarlyKeys() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let at = try page.at(0, Self.points)
    page.grid.grade(try #require(page.grid.shown.place(of: .score(at))))
    for key in ["1", "2"] { try page.page.press(key) }
    try await until { page.grader?.text(in: .score) == "12" }
    page.grader?.close()
    try await page.isClosed()
    #expect(try await page.saved(0, Self.points).points == 12)
    #expect(page.grid.model.box == nil)
  }

  @Test("T2 T4: arrows step until something is typed; Escape puts the saved score back, and a second one closes")
  func leavesAScoreAlone() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, Self.points)
    try page.press("ArrowRight", "3", "ArrowLeft", "2")
    try await until { grader.text(in: .score) == "23" }
    #expect(try grader.shown.cell == page.at(1, Self.points).cell)
    try page.press("Escape")
    try await until { grader.typed == nil }
    #expect(page.sheet != nil && grader.text(in: .score) == "10")
    try page.press("Escape")
    try await page.isClosed()
    #expect(try await page.saved(1, Self.points).points == 10)
  }

  @Test("A14: a box still being typed in is saved as the Grader closes, and before the app quits")
  func savesOnTheWayOut() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    try await page.open(0, Self.points)
    try page.press("5")
    try await until { page.grader?.typed != nil && page.spoken.canPress(Rules.GraderLabels.done) }
    try page.spoken.press(Rules.GraderLabels.done)
    try await page.isClosed()
    #expect(try await page.saved(0, Self.points).points == 5)
    try await page.open(1, Self.points)
    try page.press("6")
    try await until { page.grader?.typed != nil }
    #expect((page.sheet as? GraderWindow)?.holdsQuit == false)
    await page.desk.finish()
    #expect(try await page.saved(1, Self.points).points == 6)
  }

  @Test("L39: over twice the total nothing is saved, and who it was for is said")
  func saysWhyNot() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, Self.points)
    try page.press("2", "1", "Enter")
    try await until { try grader.told != nil && grader.shown.cell == page.at(1, Self.points).cell }
    #expect(grader.told?.words.contains("Cece") == true && grader.told?.change == nil)
    #expect(try await page.saved(0, Self.points).points == 8)
  }

  @Test("U6: another device's change waits while a box is typed in")
  func waitsForTheTyping() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let (grader, him) = (try await page.open(0, Self.points), try page.at(0, Self.points).cell.studentId.rawValue)
    try page.press("6")
    try await until { grader.typed != nil }
    try await page.run("saveScoreComment('sci8', '\(him)', '\(Self.points)', 'From the iPad')")
    try await page.settle()
    #expect(grader.text(in: .score) == "6" && grader.shown.comment?.text != "From the iPad")
    grader.focus = .page
    try await until { grader.shown.comment?.text == "From the iPad" }
    #expect(grader.shown.score?.text == "6")
  }

  @Test("U6 T4: Escape puts back the score as another device has since saved it, not the old one")
  func putsBackTheScoreAsItIsNow() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let (grader, cell) = (try await page.open(0, Self.points), try page.at(0, Self.points).cell)
    try page.press("6")
    try await until { grader.typed != nil }
    let was = try await page.saved(0, Self.points).points
    _ = try await page.desk.door.rules.scoreLeft(cell, text: "9")
    #expect(try await page.saved(0, Self.points).points == 9 && was != 9)
    try await page.settle()
    #expect(grader.text(in: .score) == "6" && grader.shown.score?.text != "9")
    try page.press("Escape")
    try await until { grader.shown.score?.text == "9" }
    #expect(grader.typed == nil && grader.text(in: .score) == "9")
    #expect(try await page.saved(0, Self.points).points == 9)
  }

  @Test("L37: 0 is a score, and an empty box clears it")
  func scoresNothing() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, Self.points)
    try page.press("0", "Enter", "Backspace", "Enter")
    try await until { try grader.shown.cell == page.at(2, Self.points).cell }
    await grader.finish()
    let (zero, none) = (try await page.saved(0, Self.points), try await page.saved(1, Self.points))
    #expect(zero.points == 0 && none.points == nil)
  }

  @Test("The second click of the double one that opened it picks nothing, and the next click does")
  func ignoresTheSecondClick() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let was = try await page.saved(0, Self.rubric)
    let grader = try await page.open(0, Self.rubric)
    let card = try #require(grader.shown.cards.first)
    let level = try #require(card.levels.first { !$0.isChosen })
    try page.click(level.spoken, count: 2)
    await grader.finish()
    try await page.settle()
    #expect(try await page.saved(0, Self.rubric) == was)
    try page.click(level.spoken)
    try await until { try await page.saved(0, Self.rubric) != was }
  }

  @Test("A key held down gives no grade: not a level, nor Return through the class. The arrows still go on")
  func holdsAKey() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let was = try await page.saved(0, Self.rubric)
    let grader = try await page.open(0, Self.rubric)
    let level = try #require(grader.shown.cards.first?.levels.first { !$0.isChosen })
    try page.press([String(Int(level.key)), "+", "Enter", "ArrowRight"], isHeld: true)
    try await until { try grader.shown.cell == page.at(1, Self.rubric).cell }
    #expect(try await page.saved(0, Self.rubric) == was)
    grader.close()
    try await page.isClosed()
    try await page.open(0, Self.points)
    try page.press("7", "Enter")
    try page.press(["Enter", "Enter", "Enter"], isHeld: true)
    try await until { try page.grader?.shown.cell == page.at(1, Self.points).cell }
    try await page.settle()
    #expect(try page.grader?.shown.cell == page.at(1, Self.points).cell)
    #expect(try await page.saved(0, Self.points).points == 7)
  }
}
