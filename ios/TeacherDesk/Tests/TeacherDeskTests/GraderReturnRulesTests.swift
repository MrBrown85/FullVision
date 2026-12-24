import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// What a Return must never do: grade the next student, hide that a grade waits, or go where it was not asked to.
extension GraderTests {
  /// What the student sees of a grade, and of its status.
  private func seen(_ page: GraderInWindow, _ cell: Door.Cell) async throws -> String? {
    let (student, work) = (cell.studentId.rawValue, cell.assessmentId.rawValue)
    return try await page.desk.door.engine.call(
      """
      withReturnedOnly(() =>
        assessmentCellValue('sci8', '\(student)', getAssessments('sci8').find(a => a.id === '\(work)')).text)
      """)
  }

  @Test("Q6: after ⌘Return from any comment the keyboard is in no box and on no card, so the next keys grade nobody")
  func restsAfterAComment() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, Self.rubric)
    let second = grader.shown.cards[1].rowId
    for (row, box) in [Grader.Box.comment, .row(second, .comment)].enumerated() {
      let (place, next) = (grader.place, try await page.saved(row + 1, Self.rubric))
      try await draft(page)
      if box == .comment { grader.focus = .box(box) } else { grader.comment(on: grader.shown.cards[1]) }
      try await until { grader.focus == .box(box) && grader.editor != nil }
      try await page.settle()
      try page.press("O", "h")
      try page.press(["Enter"], with: .command)
      // As fast as fingers go: before the next student is on screen.
      try page.press("3", "1", "+")
      try await until { try grader.shown.cell == page.at(row + 1, Self.rubric).cell }
      try await page.settle()
      try page.press("3", "1")
      try await page.settle()
      #expect(grader.focus == .page && grader.typed == nil && grader.editor == nil, "\(box)")
      #expect(try await page.saved(row + 1, Self.rubric) == next, "\(box)")
      let given = try #require(try await page.desk.door.rules.readGrader(place))
      let words = box == .comment ? given.comment?.text : given.cards[1].comments.first?.text
      #expect(words?.hasSuffix("Oh") == true && given.returning?.mark == "", "\(box): \(words ?? "")")
    }
    // The arrows still go on from there, and a card that is picked takes 1 to 4 again.
    let card = grader.shown.cards[0]
    let other = try #require(card.levels.first { !$0.isChosen })
    grader.focus = .card(card.rowId)
    try page.press(String(Int(other.key)))
    try await until { try await page.saved(2, Self.rubric).levels[card.rowId]?.level == Int(other.key) }
  }

  @Test("Keys pressed after Return & Next wait for the next student, and none reaches the one just returned")
  func waitsForTheNextStudent() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, Self.rubric)
    try await draft(page)
    let (row, was) = (grader.shown.cards[0].rowId, try await page.saved(0, Self.rubric))
    grader.focus = .card(row)
    let next = try #require(try await page.saved(1, Self.rubric).levels[row]?.level)
    let key = next == 1 ? 2 : 1
    try page.press(["Enter"], with: .command)
    try page.press(String(key))
    try await until { try await page.saved(1, Self.rubric).levels[row]?.level == key }
    #expect(try await page.saved(0, Self.rubric) == was)
    #expect(try grader.shown.cell == page.at(1, Self.rubric).cell && grader.focus == .card(row))
  }

  @Test("N9 Q1 Q7: a comment that saves as typing rests makes the grade a Draft at once, and typing goes on")
  func waitsAsTypingRests() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, Self.rubric)
    grader.focus = .box(.comment)
    try await until { grader.editor != nil }
    try await page.settle()
    #expect(grader.shown.returning?.mark == "")
    try page.press("H", "i", " ")
    try await until { grader.shown.returning?.mark == Labels.draft }
    #expect(page.spoken.canPress(Labels.returnNext) && grader.focus == .box(.comment))
    try page.press("M")
    try await until { grader.typed?.text.hasSuffix("Hi M") == true }
    try page.press(["Enter"], with: .command)
    try await until { try grader.shown.cell == page.at(1, Self.rubric).cell }
    #expect(try await page.saved(0, Self.rubric).comment.hasSuffix("Hi M"))
    // Nothing graded before it: Return is grey until then.
    grader.close()
    try await page.isClosed()
    let blank = try await page.open(0, "sci8a21")
    blank.focus = .box(.comment)
    try await until { blank.editor != nil }
    try page.press("H", "i")
    try await until { blank.shown.returning?.button?.isOff == false }
  }

  @Test("The second click of a double one, in a menu or on a question, picks no level under it")
  func ignoresTheSecondClickOfAMenu() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, Self.rubric)
    let choose = { line in try #require(page.menu(with: line)).choose(line) }
    let words = grader.shown.levelWords
    try await page.second(after: { try choose(Labels.levelWords) }, once: { grader.shown.levelWords != words })
    try await page.second(after: { try choose(Labels.toReturn) }, once: { grader.shown.show?.on == .toReturn })
    try await page.second(after: { try choose(Labels.returnOne) }, once: { isReturned(grader) })
    try await draft(page)
    try page.press("ArrowRight")
    try await until { try grader.shown.cell == page.at(1, Self.rubric).cell }
    try await page.second(after: { try choose("Return 2 Graded") }, once: { grader.asked != nil })
    // Nor does one of the question's own buttons take it, nor what is under one that was clicked.
    let question = try #require(page.question).window
    #expect(try page.refuses(2, in: question))
    #expect(try !page.refuses(1, in: question))
    #expect(try page.refuses(2, in: try #require(page.sheet)))
  }

  @Test("A double click on a level picks it alone, not the + that comes under the mouse; on › and in a box both count")
  func picksOneLevel() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, Self.rubric)
    let card = grader.shown.cards[0]
    let level = try #require(card.levels.first { !$0.isChosen })
    let saved = { try await page.saved(0, Self.rubric).levels[card.rowId] }
    try page.click(level.spoken, along: 0.93)
    try await until { try await saved()?.level == Int(level.key) }
    try await page.settle()
    try page.click(level.spoken, count: 2, along: 0.93)
    try await page.settle()
    #expect(try await saved() == Door.Level(level: Int(level.key), plusMinus: 0))
    // A click of its own on the same place is the +.
    try page.click(level.spoken, along: 0.93)
    try await until { try await saved()?.plusMinus == 1 }
    let comment = Labels.overallComment
    #expect(try !page.refuses(1, on: comment) && !page.refuses(2, on: comment) && !page.refuses(3, on: comment))
    let next = grader.shown.bar.next.label
    #expect(try !page.refuses(1, on: next))
    grader.step(\.next)
    try await until { try grader.shown.cell == page.at(1, Self.rubric).cell }
    #expect(try !page.refuses(2, on: grader.shown.bar.next.label))
  }

  @Test("The second click of a double one on Done starts no typing in the Gradebook that comes under it")
  func clicksDoneOnce() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, Self.rubric)
    grader.close()
    try await page.isClosed()
    try await page.settle()
    let model = page.grid.model
    let isTyping = { model.boxPlace != nil || model.saidPlace != nil }
    try #require(!isTyping())
    try page.clickATitle(count: 2)
    try await page.settle()
    #expect(!isTyping())
    // A double click of its own there types down the column.
    try page.clickATitle(count: 1)
    try page.clickATitle(count: 2)
    try await until { isTyping() }
  }

  @Test("Q3: in a class whose students see each save there is no Return, and ⌘Return goes nowhere")
  func returnsNothingAsISave() async throws {
    let page = try await GraderInWindow(mac, setUp: "setStudentPageSwitch('sci8', true, 'on_save')")
    defer { page.close() }
    let grader = try await page.open(0, Self.rubric)
    let card = grader.shown.cards[0]
    let other = try #require(card.levels.first { !$0.isChosen })
    try page.press(String(Int(other.key)))
    try await until { try await page.saved(0, Self.rubric).levels[card.rowId]?.level == Int(other.key) }
    try page.press(["Enter"], with: .command)
    try await page.settle()
    #expect(try grader.shown.cell == page.at(0, Self.rubric).cell)
    // Only asking for another try is left (R1).
    #expect(grader.shown.returning?.button?.action == .revise && grader.shown.returning?.menu.isEmpty == true)
    #expect(!page.spoken.canPress(Labels.returnNext) && page.menu(with: Labels.returnOne) == nil)
  }

  @Test("Q13: Return ends an Undo still showing, and ⌘Z can't change what was just returned")
  func endsAnUndo() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, Self.rubric)
    let chosen = try #require(grader.shown.cards.first?.levels.first { $0.isChosen })
    try page.press(String(Int(chosen.key)))
    try await until { grader.told?.words == Labels.scoreCleared && grader.hasUndo }
    grader.give(.return, on: grader.place)
    try await until { isReturned(grader) }
    try await page.settle()
    #expect(grader.told == nil)
    let was = try await page.saved(0, Self.rubric)
    try page.edit("undo")
    try await page.settle()
    #expect(try await page.saved(0, Self.rubric) == was && isReturned(grader))
  }

  @Test("Q15: Missing shows the student no grade, Excused keeps the one that came back, and neither waits for a Return")
  func holdsNoStatus() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, Self.rubric)
    let had = try await seen(page, grader.shown.cell)
    try await draft(page)
    for (name, student) in [(Labels.missing, "\"M\""), (Labels.excused, "\"EXC\"")] {
      try page.spoken.press(name)
      try await until { grader.shown.isLocked && grader.shown.grade?.words.hasPrefix(name) == true }
      try await page.settle()
      #expect(grader.shown.returning == nil && !page.spoken.canPress(Labels.returnNext), "\(name)")
      #expect(try await seen(page, grader.shown.cell) == student)
      // Past what the rules take for the second half of a double press.
      try await Task.sleep(for: .milliseconds(400))
    }
    try page.spoken.press(Labels.excused)
    try await until { grader.shown.returning?.mark == Labels.draft }
    #expect(try await seen(page, grader.shown.cell) == had)
  }

  @Test("Q20: Return N Graded leaves out work that is out for revision")
  func leavesOutRevisions() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let him = try page.at(0, Self.rubric).cell.studentId.rawValue
    try await page.run(
      """
      returnForRevision('sci8', '\(him)', '\(Self.rubric)',
        { what_to_fix: 'Add a date.', revise_by: null, criterion_ids: [], keep_grade: true }, 'key-1')
      """)
    let grader = try await page.open(0, Self.rubric)
    let other = try #require(grader.shown.cards.first?.levels.first { !$0.isChosen })
    try page.press(String(Int(other.key)), "ArrowRight")
    try await until { try grader.shown.cell == page.at(1, Self.rubric).cell }
    try await draft(page)
    try page.press("ArrowRight")
    try await until { try grader.shown.cell == page.at(2, Self.rubric).cell }
    let had = try await seen(page, page.at(0, Self.rubric).cell)
    try #require(page.menu(with: Labels.toReturn)).choose("Return 1 Graded")
    try await until { page.question?.words.contains("Return 1 Grade Now?") == true }
    #expect(grader.asked?.question.message.contains("Cece") == false)
    try #require(page.question).press("Return 1 Graded")
    try await until { grader.shown.show?.returnAll == nil }
    #expect(try await seen(page, page.at(0, Self.rubric).cell) == had)
  }

  @Test("Q24 Q26: once taken back the student sees nothing of it, and the foot and the Gradebook follow")
  func takesItBack() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, Self.rubric)
    let cell = grader.shown.cell
    try await draft(page)
    grader.give(.return, on: grader.place)
    try await until { isReturned(grader) }
    #expect(try await seen(page, cell) != "\"—\"")
    let pieces = page.grid.shown.sheet.pieces
    let piece = try #require(pieces.firstIndex { $0.assessment.id == cell.assessmentId })
    try await until { !page.grid.shown.sheet.rows[0].marks[piece].waiting.draft }
    grader.give(.takeBack, on: grader.place)
    try await until { grader.told?.words == "Taking back from Cece" }
    try await page.run("FullVisionDoor.takeBackNow()")
    try await until { grader.shown.returning?.mark == Labels.draft }
    #expect(try await seen(page, cell) == "\"—\"")
    #expect(grader.shown.returning?.stillSees == "" && grader.told == nil)
    #expect(page.spoken.canPress(Labels.returnNext))
    try await until { page.grid.shown.sheet.rows[0].marks[piece].waiting.draft }
  }

  @Test("Q22: a Take Back followed by Return within its six seconds leaves the grade with the student")
  func returnsWhileTakingBack() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, Self.rubric)
    let cell = grader.shown.cell
    try await draft(page)
    grader.give(.return, on: grader.place)
    try await until { isReturned(grader) }
    grader.give(.takeBack, on: grader.place)
    try await until { grader.told != nil }
    // Another level, so there is a Draft to return, and then the message's six seconds.
    try await draft(page)
    let given = try await page.saved(0, Self.rubric)
    grader.give(.return, on: grader.place)
    try await until { isReturned(grader) }
    #expect(grader.told == nil)
    let had = try await seen(page, cell)
    try await Task.sleep(for: .milliseconds(6200))
    try await page.settle()
    #expect(isReturned(grader) && had != "\"—\"")
    #expect(try await seen(page, cell) == had)
    #expect(try await page.saved(0, Self.rubric) == given)
  }

  @Test("A quiz with an answer still to assess asks before it is returned, and Cancel returns nothing")
  func asksOfAQuiz() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, Self.rubric)
    // Only now: a quiz's score opens the quiz's own page.
    try await page.run(
      """
      saveAssessments('sci8', getAssessments('sci8').map(a =>
        a.id === '\(Self.rubric)' ? { ...a, quizAssessing: [getStudents('sci8')[0].id] } : a))
      """)
    await grader.read()
    let place = grader.place
    try await draft(page)
    for answer in [Shared.cancel, Labels.returnOne] {
      try page.press(["Enter"], with: .command)
      try await until { page.question?.words.contains(Labels.returnUnassessed) == true }
      #expect(page.question?.words.contains { $0.contains("Cece has an answer still to assess.") } == true)
      try #require(page.question).press(answer)
      try await until { grader.asked == nil && page.question == nil }
      try await page.settle()
      #expect(try grader.shown.cell == page.at(answer == Shared.cancel ? 0 : 1, Self.rubric).cell)
      let left = try await page.desk.door.rules.readGrader(place)?.returning?.mark
      #expect(left == (answer == Shared.cancel ? Labels.draft : ""))
    }
  }
}
