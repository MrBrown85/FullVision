import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// What the Grader's smaller buttons save, read back from the class.
extension GraderTests {
  @Test("F13 F14: Set To fills only the criteria with no level, and its Undo takes those levels off again")
  func setsTheEmptyCriteria() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open("sci8a1") { $0.add?.setTo.isEmpty == false }
    let (cell, cards) = (grader.shown.cell, grader.shown.cards)
    let empty = try #require(cards.first)
    if let chosen = empty.levels.first(where: \.isChosen) { grader.pick(chosen.key, on: empty.rowId, for: cell) }
    let levels = { try await page.desk.door.readMark(cell).levels }
    try await until { try await levels()[empty.rowId] == nil }
    try await page.settle()
    let was = try await levels()
    try #require(!was.isEmpty)
    let one = try #require(grader.shown.work?.add?.levels.first)
    try #require(page.menu(with: one.name)).choose(one.name)
    try await until { try await levels()[empty.rowId]?.level == Int(one.level) }
    var now = try await levels()
    now[empty.rowId] = nil
    #expect(now == was)
    try await until { grader.told?.change != nil }
    grader.takeBack(try #require(grader.told?.change))
    try await until { try await levels() == was }
  }

  @Test("R4 R5 R6 R8: Return for Revision sends nothing on Cancel; sent, it gives the grade and is offered no more")
  func asksForARevision() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open("sci8a1") { !$0.pages.isEmpty }
    try await draft(page)
    try #require(grader.shown.returning?.menu.contains { $0.action == .revise } == true)
    let cell = grader.shown.cell
    let asked = {
      try await page.desk.door.engine.call(
        "JSON.stringify(getRevisionRequest('sci8', '\(cell.studentId.rawValue)', '\(cell.assessmentId.rawValue)') ?? null)"
      )
    }
    let none = try await asked()
    for sends in [false, true] {
      grader.give(.revise, on: grader.place)
      try await until { page.question?.canPress(Labels.returnForRevision) == true }
      let boxes = page.sheet?.over?.contentView?.all(NSTextField.self).filter(\.isEditable) ?? []
      let box = try #require(boxes.first)
      page.sheet?.over?.makeFirstResponder(box)
      (box.currentEditor() as? NSTextView)?.insertText("Label both", replacementRange: NSRange(location: 0, length: 0))
      try await page.settle()
      try page.question?.press(sends ? Labels.returnForRevision : Labels.cancel)
      try await until { page.sheet?.over == nil }
      try await page.settle()
      #expect((try await asked() == none) == !sends)
      #expect((grader.shown.returning?.mark == Labels.draft) == !sends)
    }
    #expect(try await asked()?.contains("Label both") == true)
    let offered = grader.shown.returning?.menu.map(\.action) ?? []
    #expect(!offered.contains(.revise) && offered.contains(.takeBackRevision))
    grader.give(.takeBackRevision, on: grader.place)
    try await until { grader.shown.returning?.menu.contains { $0.action == .takeBackRevision } == false }
    #expect(
      page.sheet?.over == nil,
      "\(String(describing: grader.shown.returning)) \(String(describing: grader.told))")
  }

  @Test(
    "J28 J33: on a link a comment goes in at the time typed, a time that is none adds nothing, and Delete is at once")
  func commentsAtATime() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open("sci8a5") { $0.recording?.link != nil }
    try await until { page.spoken.canPress(Labels.add) }
    let student = grader.shown.workCell.studentId.rawValue
    let kept = {
      await grader.work.listening.leave()
      await grader.read()
      return try await page.desk.door.engine.call(
        "JSON.stringify(RecordingData.comments('sci8', 'sci8a5', '\(student)'))")
    }
    let was = try await kept()
    // The time and the comment, on the line with Add.
    let add = try page.place(of: Labels.add)
    let boxes = try #require(page.sheet?.contentView).all(NSTextField.self)
      .filter { $0.isEditable && abs($0.convert($0.bounds, to: nil).midY - add.y) < 12 }
    try #require(boxes.count == 2)
    let type = { (words: String, box: NSTextField) in
      page.sheet?.makeFirstResponder(box)
      let editor = box.currentEditor() as? NSTextView
      editor?.insertText(words, replacementRange: NSRange(location: 0, length: box.stringValue.utf16.count))
    }
    type("later on", boxes[0])
    type("Too quiet", boxes[1])
    try await page.settle()
    try page.spoken.press(Labels.add)
    try await until { page.spoken.words.contains(Labels.timeRefused) }
    #expect(grader.work.listening.shown?.moments.isEmpty == true)
    type("2:14", boxes[0])
    try await page.settle()
    try page.spoken.press(Labels.add)
    try await until { grader.work.listening.shown?.moments.count == 1 }
    let moment = try #require(grader.work.listening.shown?.moments.first)
    #expect(moment.at == 134_000 && moment.text == "Too quiet")
    #expect(try await kept()?.contains("Too quiet") == true)
    try await until { page.spoken.canPress("Delete the comment at 2:14") }
    try page.spoken.press("Delete the comment at 2:14")
    try await until { grader.work.listening.shown?.moments.isEmpty == true }
    #expect(page.sheet?.over == nil)
    #expect(try await kept() == was)
  }

  @Test("N19: a comment picked from the Bank is saved at once")
  func picksFromTheBank() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, Self.rubric)
    let card = try #require(grader.shown.cards.first)
    let words = "Kept for next time"
    _ = try await grader.rules.bankAdded(grader.shown.cell, rowId: card.rowId, typed: words)
    grader.comment(on: card)
    try await until { grader.editor != nil && page.spoken.canPress(Labels.bank) }
    try page.spoken.press(Labels.bank)
    let popover = { page.sheet?.childWindows?.first { "\(type(of: $0))".contains("Popover") } }
    let line = { popover().flatMap { SpokenWindow(reading: $0).words.first { $0.hasPrefix(words) } } }
    try await until { line() != nil }
    try SpokenWindow(reading: try #require(popover())).press(try #require(line()))
    try await until { try await page.storedComment(grader.shown.cell, card.rowId).contains(words) }
  }

  private static let reflects = "void setCourseFeedbackOptions('sci8', { reflect_on_feedback: true }, _newEntryId())"

  @Test("N28 N32: an answer goes to the student who asked, and Save as Observation keeps their plan once")
  func answersAndKeepsAReflection() async throws {
    let page = try await GraderInWindow(mac, setUp: Self.reflects)
    defer { page.close() }
    let rows = page.grid.shown.sheet.rows.map(\.student.id.rawValue)
    let (asker, planner) = (try #require(rows.firstIndex(of: "st10")), try #require(rows.firstIndex(of: "st4")))
    let grader = try await page.open(asker, "sci8a1")
    let asks = try #require(grader.shown.reflections.first { $0.answer != nil })
    grader.focus = .box(.answer(asks.id))
    try await until { grader.editor != nil }
    grader.editor?.insertText("Look for the wall", replacementRange: NSRange(location: 0, length: 0))
    try await until { grader.text(in: .answer(asks.id)) == "Look for the wall" }
    try page.spoken.press(Labels.sendAnswer)
    let answers = {
      try await page.desk.door.engine.value(
        [String: String?].self,
        """
        Object.fromEntries(['st10', 'st2', 'st4'].map(id =>
          [id, getStudentReflections('sci8', id).find(each => each.assessment_id === 'sci8a1')?.answer ?? null]))
        """) ?? [:]
    }
    try await until { try await answers()["st10"] == "Look for the wall" }
    #expect(try await answers()["st4"] == .some(nil))
    grader.close()
    try await page.isClosed()

    let other = try await page.open(planner, "sci8a1")
    let keeps = try #require(other.shown.reflections.first?.keeps)
    let notes = {
      try await page.desk.door.engine.value(
        Int.self, "(getQuickObs('sci8')['st4'] ?? []).filter(({ text }) => text.includes('magnification')).length")
    }
    #expect(try await notes() == 0)
    try page.spoken.press(keeps)
    try await until { other.shown.reflections.first?.isKept == true }
    try await page.settle()
    #expect(!page.spoken.canPress(other.shown.reflections.first?.keeps ?? ""))
    #expect(try await notes() == 1)
  }

  @Test("B19: Unsubmit says that comments pinned to writing go for good; Keep It leaves them, and yes leaves the grade")
  func unsubmitsWriting() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    // The one student whose writing has comments pinned to it.
    let rows = page.grid.shown.sheet.rows.map(\.student.id.rawValue)
    let grader = try await page.open(try #require(rows.firstIndex(of: "st8")), "sci8a4")
    let cell = grader.shown.workCell
    let pinned = {
      try await page.desk.door.engine.value(
        Int.self,
        """
        (JSON.parse(localStorage.getItem('gb-student-writing-sci8'))['demo-sub-st8-sci8a4']?.comments ?? []).length
        """) ?? -1
    }
    let (had, mark) = (try await pinned(), try await page.desk.door.readMark(cell))
    try #require(had > 0 && !mark.levels.isEmpty)
    for isSure in [false, true] {
      try #require(page.menu(with: Labels.unsubmit)).choose(Labels.unsubmit)
      try await until { page.question?.canPress(Labels.keepIt) == true }
      // data-api/handIn.ts: what is lost is said before it is.
      #expect(page.question?.words.contains { $0.contains("Your comments on the writing are deleted") } == true)
      try page.question?.press(isSure ? Labels.unsubmit : Labels.keepIt)
      try await until { page.question == nil }
      try await page.settle()
      if !isSure { #expect(try await pinned() == had && grader.shown.work?.writings.isEmpty == false) }
    }
    try await until { grader.shown.work?.writings.isEmpty == true }
    #expect(try await page.desk.door.readMark(cell) == mark)
  }

  /// Its second part has been done again since the comments were made.
  private static let sentAgain = """
    (() => {
      const key = 'gb-student-recordings-sci8', kept = JSON.parse(localStorage.getItem(key));
      const item = kept.items.find(({ aid, rec }) => aid === 'sci8a5' && rec?.parts?.length === 2);
      item.rec.first = { parts: [item.rec.parts[0], { ...item.rec.parts[1], id: 'made-old' }] };
      localStorage.setItem(key, JSON.stringify(kept));
      const versions = getSubmissionVersions;
      getSubmissionVersions = (cid, sid, aid) => sid === item.sid && aid === 'sci8a5'
        ? [{ id: 'one', sent_at: '2026-12-01T10:00:00Z' }, { id: 'two', sent_at: '2026-12-05T10:00:00Z' }]
        : versions(cid, sid, aid);
    })()
    """

  @Test("J37: a level picked with nothing playing saves the first sending's comments with the recording sent again")
  func savesMovedCommentsWithALevel() async throws {
    let page = try await GraderInWindow(mac, setUp: Self.sentAgain)
    defer { page.close() }
    let grader = try await page.open("sci8a5") { $0.recording?.parts.isEmpty == false }
    let listening = grader.work.listening
    try await until { listening.shown?.moments.isEmpty == false }
    let moved = try #require(listening.shown).moments
    let own = moved.filter { !$0.isEarlier }
    try #require(own.isEmpty)
    let at = "'sci8', 'sci8a5', '\(grader.shown.workCell.studentId.rawValue)'"
    let stored = {
      try await page.desk.door.engine.value([String].self, "RecordingData.comments(\(at)).map(({ text }) => text)")
        ?? []
    }
    // Demo Mode saves them as it opens, as the server does not. They are taken out, to be as they are signed in.
    try await until { try await stored().count == moved.count }
    try await Task.sleep(for: .seconds(1))
    try await page.run("void RecordingData.saveComments(\(at), [])")
    #expect(try await stored().isEmpty && !listening.isPlaying)
    let card = try #require(grader.shown.cards.first)
    grader.pick(try #require(card.levels.first { !$0.isChosen }).key, on: card.rowId, for: grader.shown.cell)
    try await until { try await stored() == moved.map(\.text) }
  }

  @Test("A level clicked in the same place just after an arrow is the next student's, and is stored for them")
  func clicksForTheNextStudent() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, Self.rubric)
    let row = try #require(grader.shown.cards.first).rowId
    let next = try page.at(1, Self.rubric).cell
    let stored = { try await page.desk.door.readMark(next).levels[row]?.level }
    let was = try await stored()
    let level = try #require(grader.shown.cards.first?.levels.first { !$0.isChosen && Int($0.level) != was })
    try page.click(level.name)
    try await until { grader.shown.cards.first?.levels.first { $0.key == level.key }?.isChosen == true }
    try page.press("ArrowRight")
    try await until { grader.shown.cell == next && grader.stepping == 0 }
    try await page.settle()
    // macOS still calls it the second click of a double one.
    try page.click(level.name, count: 2)
    try await until { try await stored() == Int(level.level) }
  }
  @Test(
    "A level shows as it is pressed, and one that is refused or fails comes off again, says so, and stores nothing",
    arguments: [false, true])
  func takesOffARefusedLevel(fails: Bool) async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, Self.rubric)
    let cell = grader.shown.cell
    let row = try #require(grader.shown.cards.first).rowId
    let on = { grader.shown.cards.first?.levels.first(where: \.isChosen)?.level }
    let stored = { try await page.desk.door.readMark(cell).levels[row].map { Double($0.level) } }
    let pick = {
      let level = try #require(grader.shown.cards.first?.levels.first { !$0.isChosen })
      grader.pick(level.key, on: row, for: cell)
      return level.level
    }
    let given = try pick()
    #expect(on() == given)
    try await until { try await stored() == given }
    if fails {
      try await page.run("void (FullVisionRules.levelPicked = () => { throw new Error('No room.'); })")
    } else {
      // Excused work takes no level, as when another device has just excused it.
      grader.pick(.excused, for: cell)
      try await until { try await page.desk.door.readMark(cell).status == .excused }
    }
    try await page.settle()
    let (was, wasOn) = (try await stored(), on())
    let refused = try pick()
    #expect(on() == refused && refused != wasOn)
    try await until { grader.told?.words.hasPrefix(fails ? "What you typed wasn’t saved." : "Not saved.") == true }
    try await page.settle()
    #expect(on() == wasOn)
    #expect(try await stored() == was)
  }
}
