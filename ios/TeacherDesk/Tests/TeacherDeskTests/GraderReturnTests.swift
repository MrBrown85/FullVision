import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Return, Take Back and Show, in Demo Mode, whose class holds each grade until it is returned.
extension GraderTests {
  typealias Labels = Rules.GraderLabels
  private static let pair = "sci8a21"

  /// Changes the first criterion's level, so the grade on the page waits to be returned.
  func draft(_ page: GraderInWindow) async throws {
    let grader = try #require(page.grader)
    let card = try #require(grader.shown.cards.first)
    let other = try #require(card.levels.first { !$0.isChosen })
    grader.pick(other.key, on: card.rowId, for: grader.shown.cell)
    try await until { grader.shown.returning?.mark == Labels.draft }
    try await page.settle()
  }

  func isReturned(_ grader: Grader) -> Bool {
    grader.shown.returning?.words.hasPrefix(Labels.returned + " ") == true
  }

  @Test("Return & Next stays in one place, whatever the student has under their levels or the teacher shows there")
  func staysInOnePlace() async throws {
    // As tall as a big screen, so there is room under the last criterion.
    let page = try await GraderInWindow(mac, height: 1300)
    defer { page.close() }
    let grader = try await page.open(0, Self.rubric)
    try await draft(page)
    let button = try #require(page.spoken.places[Labels.returnNext])
    #expect(page.menuButton(with: Labels.returnOne)?.frame.height == button.height)
    #expect(page.menuButton(with: Labels.levelWords)?.frame.height == page.spoken.places[Labels.done]?.height)
    grader.showLevelWords(grader.shown.levelWords == .never)
    try await page.settle()
    #expect(page.spoken.places[Labels.returnNext] == button)
    grader.step(\.next)
    try await until { try grader.shown.cell == page.at(1, Self.rubric).cell }
    try await draft(page)
    grader.comment(on: grader.shown.cards[1])
    try await until { grader.editor != nil }
    try await page.settle()
    #expect(page.spoken.places[Labels.returnNext] == button)
  }

  @Test("B22 Q1 Q4 Q5 Q6 Q7: Return & Next gives a changed grade and opens the next student; Return gives it and stays")
  func returnsAGrade() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, Self.rubric)
    #expect(!grader.shown.bar.isDoneGrey && !page.spoken.canPress(Labels.returnNext))
    try await draft(page)
    let words = page.spoken.words
    #expect(words.contains(Labels.draft) && words.contains(Labels.draftSaid))
    #expect(words.contains { $0.contains("still sees the grade you returned") })
    #expect(grader.shown.bar.isDoneGrey && page.spoken.canPress(Labels.returnNext))
    try page.spoken.press(Labels.returnNext)
    try await until { try grader.shown.cell == page.at(1, Self.rubric).cell }
    try await page.settle()
    try await draft(page)
    try #require(page.menu(with: Labels.returnOne)).choose(Labels.returnOne)
    try await until { isReturned(grader) }
    #expect(try grader.shown.cell == page.at(1, Self.rubric).cell)
    try page.press("ArrowLeft")
    try await until { try grader.shown.cell == page.at(0, Self.rubric).cell }
    #expect(isReturned(grader) && !grader.shown.bar.isDoneGrey)
  }

  @Test("Q6: the second click of a double one on Return & Next gives nothing: not a Return, nor a level it lands on")
  func returnsOnce() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(1, Self.rubric)
    try await draft(page)
    try page.press("ArrowLeft")
    try await until { try grader.shown.cell == page.at(0, Self.rubric).cell }
    try await draft(page)
    try await page.second(
      after: { try page.spoken.press(Labels.returnNext) },
      once: { try grader.shown.cell == page.at(1, Self.rubric).cell })
    #expect(try page.refuses(2, on: Labels.returnNext))
    #expect(try grader.shown.cell == page.at(1, Self.rubric).cell && grader.shown.returning?.mark == Labels.draft)
    try page.spoken.press(Labels.returnNext)
    try await until { try grader.shown.cell == page.at(2, Self.rubric).cell }
  }

  @Test("Q2 Q6: ⌘Return saves the comment being typed and returns, but only a grade that waits already")
  func returnsFromAComment() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, Self.pair)
    #expect(grader.shown.returning?.button?.isOff == true && !page.spoken.canPress(Labels.returnOne))
    grader.comment(on: try #require(grader.shown.cards.first))
    try await page.settle()
    try page.press("a")
    try page.press(["Enter"], with: .command)
    try await page.settle()
    #expect(try grader.shown.cell == page.at(0, Self.pair).cell && grader.typed?.text == "a")
    grader.leave()
    try await until { grader.shown.returning?.mark == Labels.draft }
    try page.press("b")
    try page.press(["Enter"], with: .control)
    try page.press(["Enter", "Enter"], isHeld: true, with: .control)
    try await until { try grader.shown.cell != page.at(0, Self.pair).cell }
    try page.press("ArrowLeft")
    try await until { try grader.shown.cell == page.at(0, Self.pair).cell }
    #expect(isReturned(grader) && grader.shown.cards.first?.comments.first?.text == "ab")
  }

  @Test("C1 C5 C6: Show counts who waits, keeps ‹ and › to them, and goes back to All when they run out")
  func showsWhoWaits() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(1, Self.rubric)
    let all = try #require(grader.shown.show?.choices.last)
    #expect(all.isOn && page.menu(with: Labels.toReturn)?.item(withTitle: Labels.toReturn)?.isEnabled == false)
    try await draft(page)
    grader.step(\.next)
    grader.step(\.next)
    try await until { try grader.shown.cell == page.at(3, Self.rubric).cell }
    try await draft(page)
    grader.step(\.next)
    try await until { try grader.shown.cell == page.at(4, Self.rubric).cell }
    try await page.settle()
    let menu = try #require(page.menu(with: Labels.toReturn))
    #expect(menu.item(withTitle: Labels.toReturn)?.badge?.stringValue == "2")
    menu.choose(Labels.toReturn)
    try await until { try grader.shown.cell == page.at(1, Self.rubric).cell }
    try page.press("ArrowRight")
    try await until { try grader.shown.cell == page.at(3, Self.rubric).cell }
    try page.press(["Enter"], with: .command)
    // The last of them: it stays, and the first is still behind it.
    try await until { isReturned(grader) }
    try page.press("ArrowLeft")
    try await until { try grader.shown.cell == page.at(1, Self.rubric).cell }
    try page.press(["Enter"], with: .command)
    try await until { try grader.shown.cell == page.at(2, Self.rubric).cell }
    #expect(grader.shown.show?.on == .all)
    // A grade given after that doesn't take the page back to it.
    try await draft(page)
    #expect(grader.shown.show?.on == .all)
  }

  @Test("Q17 Q18: Return 2 Graded asks, naming who gets one. It doesn't when the only one is on the page")
  func returnsThemAll() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, Self.rubric)
    try await draft(page)
    grader.step(\.next)
    try await until { try grader.shown.cell == page.at(1, Self.rubric).cell }
    try await draft(page)
    for answer in [Shared.cancel, "Return 2 Graded"] {
      try #require(page.menu(with: Labels.toReturn)).choose("Return 2 Graded")
      try await until { page.question?.words.contains("Return 2 Grades Now?") == true }
      #expect(page.question?.words.contains { $0.contains("Cece") && $0.contains("Noor") } == true)
      // The question has the keyboard: a key still on its way grades no one.
      let was = try await page.saved(1, Self.rubric)
      #expect(await grader.press(GridKey(name: "4")))
      try #require(page.question).press(answer)
      try await until { grader.asked == nil }
      try await page.settle()
      #expect(try await page.saved(1, Self.rubric) == was)
      #expect(isReturned(grader) == (answer != Shared.cancel))
    }
    try await draft(page)
    try #require(page.menu(with: Labels.toReturn)).choose("Return 1 Graded")
    try await until { isReturned(grader) }
    #expect(grader.asked == nil)
  }

  @Test("Q21 Q22: one student's Take Back has six seconds to undo, in the Gradebook too once the Grader closes")
  func takesOneBack() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, Self.rubric)
    try await draft(page)
    grader.give(.return, on: grader.place)
    try await until { isReturned(grader) }
    try await page.settle()
    try #require(page.menu(with: Labels.takeBack)).choose(Labels.takeBack)
    try await until { grader.told?.words == "Taking back from Cece" }
    try await page.settle()
    try page.spoken.press(Shared.undo)
    try await until { grader.told == nil }
    try await page.settle()
    try #require(page.menu(with: Labels.takeBack)).choose(Labels.takeBack)
    try await until { grader.told != nil }
    grader.close()
    try await page.isClosed()
    try await until { page.grid.model.told?.words == "Taking back from Cece" }
    page.grid.model.takeBack()
    try await page.open(0, Self.rubric)
    let again = try #require(page.grader)
    #expect(isReturned(again))
    try #require(page.menu(with: Labels.takeBack)).choose(Labels.takeBack)
    // Nothing to undo once it has gone.
    try await until { again.shown.returning?.mark == Labels.draft }
    #expect(again.told == nil && again.shown.returning?.stillSees.isEmpty == true)
  }

  @Test("Q12 Q23: a pair's Return gives it to both, and their Take Back asks first, naming them")
  func takesAPairBack() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let pair = try #require(page.grid.shown.sheet.rows.firstIndex { $0.student.id.rawValue == "st17" })
    let grader = try await page.open(pair, Self.pair)
    try await draft(page)
    grader.give(.return, on: grader.place)
    try await until { isReturned(grader) }
    try await page.settle()
    for answer in [Shared.cancel, "Take Back 2"] {
      try #require(page.menu(with: Labels.takeBack)).choose(Labels.takeBack)
      try await until { page.question?.words.contains("Take Back 2 Grades?") == true }
      let names = page.grid.shown.sheet.rows.filter { ["st16", "st17"].contains($0.student.id.rawValue) }
      let message = grader.asked?.question.message ?? ""
      #expect(names.count == 2 && names.allSatisfy { message.contains($0.student.shortName) }, "\(message)")
      try #require(page.question).press(answer)
      try await until { grader.asked == nil }
      try await page.settle()
      #expect(isReturned(grader) == (answer == Shared.cancel))
    }
    #expect(grader.shown.returning?.mark == Labels.draft)
  }
}
