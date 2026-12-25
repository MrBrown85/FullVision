import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.AssignmentsLabels

/// Grades given by the keyboard in an open card on the Mac's Assignments page, read back from what was saved
/// (docs/plans/assignments-parity.md, G and H).
extension AssignmentsKeysTests {
  fileprivate struct CardOpened {
    let model: AssignmentsModel
    let page: PageInWindow
    let id: Door.AssessmentId
    /// The first students who can be graded by themselves, in the card's order.
    let blocks: [Rules.WorkBlock]

    @MainActor func mark(_ at: Int) async throws -> Door.Mark {
      try await model.desk.door.readMark(model.cell(id, blocks[at].studentId))
    }
    @MainActor func score(_ at: Int) -> CardFocus {
      .box(CardBox(cell: model.cell(id, blocks[at].studentId), what: .score(called: blocks[at].called)))
    }
  }

  private func opened(_ kind: Door.Scoring, isWholeClass: Bool = false) async throws -> CardOpened {
    let desk = try await PageInWindow.demoDesk(mac)
    let model = AssignmentsModel(desk, try #require(desk.classId))
    try await model.read()
    for card in model.cards where !card.isDraft {
      let asked = try #require(model.ask)
      let open = try await desk.door.rules.readOpenCard(model.classId, assessmentId: card.id, asked: asked, shown: nil)
      let blocks = open?.blocks.prefix { !$0.isLocked && !$0.isGroup } ?? []
      guard open?.kind == kind, blocks.count > 3 else { continue }
      // One student's rows are quick to read. Going down the class takes all of it.
      let one = kind == .levels && !isWholeClass ? blocks.first?.studentId : nil
      model.change { rules, _ in
        try await rules.pickStudent(try await rules.openWork(card.id, show: nil), student: one)
      }
      let page = PageInWindow(desk, showing: AssignmentsPage(model: model))
      try await TypingTurn.take(page.spoken.window)
      try await until { model.grading[card.id] != nil && model.student == one }
      try await page.shows(blocks[0].name)
      return CardOpened(model: model, page: page, id: card.id, blocks: Array(blocks))
    }
    throw CancellationError()
  }

  @Test("G10 G11: Return saves a score and goes down, Escape puts it back, and L, E and N set a status")
  func scoresAreTypedDownTheCard() async throws {
    let at = try await opened(.points)
    defer { at.page.close() }
    let box = { (place: Int) in "Score for \(at.blocks[place].name)" }
    try await until { at.page.box(box(0)) != nil }
    let second = try await at.mark(1)
    let had = try #require(second.points)
    at.page.type("7", in: box(0))
    try at.page.key("\r", 36)
    try await until { at.model.keyboard?.at == at.score(1) }
    try await until { try await at.mark(0).points == 7 }
    at.page.type("3", in: box(1))
    try at.page.key("\u{1B}", 53)
    try await until { at.model.keyboard == nil }
    await at.model.finish()
    #expect(try await at.mark(1).points == second.points)
    // Come to by Return, a box has its score selected. A letter pressed there must leave that score as it is.
    at.page.type("7", in: box(0))
    try at.page.key("\r", 36)
    try await until { at.model.keyboard?.at == at.score(1) }
    try at.page.key("l", 37)
    try await until { try await at.mark(1).status == .late }
    #expect(try await at.mark(1).points == had)
    try at.page.key("e", 14)
    try await until {
      let isExcused = try await at.mark(1).status == .excused
      return isExcused && at.model.keyboard?.at == at.score(2)
    }
    try at.page.key("n", 45)
    try await until { try await at.mark(2).status == .missing }
  }

  @Test("G16: C and I on a row mark it and go down")
  func completeIsMarkedByKey() async throws {
    let at = try await opened(.complete)
    defer { at.page.close() }
    let row = { (place: Int) in CardFocus.row(at.blocks[place].studentId, nil) }
    try await until(tries: 5000) {
      at.page.focus(at.blocks[0].name)
      return at.model.keyboard?.at == row(0)
    }
    // The mark a student has already is cleared by its own key (G15), so each is given the other one.
    for place in 0...1 {
      let isComplete = try await at.mark(place).complete != true
      try at.page.key(isComplete ? "c" : "i", isComplete ? 8 : 34)
      try await until { at.model.keyboard?.at == row(place + 1) }
      try await until { try await at.mark(place).complete == isComplete }
    }
  }

  @Test("A double click on a level or on Complete leaves it on", arguments: [Door.Scoring.levels, .complete])
  func aDoubleClickCountsOnce(_ kind: Door.Scoring) async throws {
    let at = try await opened(kind)
    defer { at.page.close() }
    let (spoken, before): (SpokenWindow, Door.Mark) = (at.page.spoken, try await at.mark(0))
    let level = at.blocks[0].rows.first?.line?.levels.first { !$0.isChosen }
    let name = level?.name ?? (before.complete == true ? Labels.markIncomplete : Labels.markComplete)
    try await until { spoken.canPress(name) }
    // The card may be below what the window shows, where a click reaches nothing.
    let view = try #require(spoken.window.contentView)
    let scroll = try #require(view.all(NSScrollView.self).max { $0.frame.width < $1.frame.width })
    let down = try view.bounds.midY - spoken.middle(of: name).y
    scroll.documentView?.scroll(NSPoint(x: 0, y: max(0, scroll.contentView.bounds.minY + down)))
    try await until { try view.bounds.contains(spoken.middle(of: name)) }
    // Each click where the button is by then: a level that is on can move its row a little.
    try spoken.window.click(at: spoken.middle(of: name), 1)
    try await until { try await at.mark(0) != before }
    let given = try await at.mark(0)
    try await Task.sleep(for: .milliseconds(400))
    try spoken.window.click(at: spoken.middle(of: name), 2)
    // Nothing is to come of it, so it is given the time that something would take.
    try await Task.sleep(for: .milliseconds(800))
    await at.model.finish()
    #expect(try await at.mark(0) == given)
    // A press of its own there still counts.
    try spoken.window.click(at: spoken.middle(of: name), 1)
    try await until { try await at.mark(0) != given }
  }

  @Test("G24 G28 H15: 1 to 4 give a level and go down, 0 clears, and a comment still being typed goes with Return")
  func levelsAreGivenByKeyAndACommentIsKept() async throws {
    let at = try await opened(.levels)
    defer { at.page.close() }
    let (model, page, block) = (at.model, at.page, at.blocks[0])
    try #require(block.rows.count > 1)
    let spoken = try #require(block.rows[0].line?.spoken)
    let place = { (row: Int) in CardFocus.row(block.studentId, block.rows[row].rowId) }
    try await until {
      page.focus(spoken)
      return model.keyboard?.at == place(0)
    }
    try page.key("2", 19)
    try await until { model.keyboard?.at == place(1) }
    try page.key("4", 21)
    try await until {
      let levels = try await at.mark(0).levels
      return levels[block.rows[0].rowId]?.level == 2 && levels[block.rows[1].rowId]?.level == 4
    }
    try await until {
      page.focus(spoken)
      return model.keyboard?.at == place(0)
    }
    try page.key("0", 29)
    try await until { try await at.mark(0).levels[block.rows[0].rowId] == nil }

    let comment = "Overall comment, \(block.name)"
    page.type("Clear steps.", in: comment)
    try await until { try await at.mark(0).comment == "Clear steps." }  // Typing has rested.
    page.type("Clear steps, well drawn.", in: comment)
    model.returnOne(at.id)
    try await until { try await at.mark(0).comment == "Clear steps, well drawn." }
    try await until { model.grading[at.id]?.one?.words.hasPrefix("Returned") == true }
  }

  // The box's own: a row filled first is not taken back in place of the words.
  @Test func undoInACommentTakesBackItsWordsAndLeavesTheMarks() async throws {
    let at = try await opened(.levels)
    defer { at.page.close() }
    let (model, page, block) = (at.model, at.page, at.blocks[0])
    let was = try await at.mark(0).levels
    let level = try #require(
      model.grading[at.id]?.fills.first { fill in was.values.contains { $0.level != Int(fill.key) } })
    model.fill(model.cell(at.id, block.studentId), level.key)
    try await until { model.told?.change != nil }
    let filled = try await at.mark(0).levels
    try #require(filled != was)
    let comment = "Overall comment, \(block.name)"
    page.type("Clear steps.", in: comment)
    try #require(page.isIn(comment))
    try await until { page.undo() }
    try await until { page.box(comment)?.stringValue == block.comment }
    // With nothing left in the box to undo, the marks still stand.
    for _ in 0..<5 {
      _ = page.undo()
      try await Task.sleep(for: .milliseconds(50))
    }
    await model.finish()
    #expect(try await at.mark(0).levels == filled)
    #expect(try await at.mark(0).comment == block.comment)
  }

  /// The card with everyone in it, the third student Excused and the fourth Missing, and those who can be marked by key.
  private func withStatuses(_ kind: Door.Scoring) async throws -> CardOpened {
    let at = try await opened(kind, isWholeClass: true)
    for (place, status) in [(2, Door.Status.excused), (3, .missing)] {
      let cell = at.model.cell(at.id, at.blocks[place].studentId)
      at.model.setStatus(status, on: cell)
      try await until { try await at.model.desk.door.readMark(cell).status == status }
    }
    await at.model.finish()
    let asked = try #require(at.model.ask)
    let card = try await at.model.rules.readOpenCard(at.model.classId, assessmentId: at.id, asked: asked, shown: nil)
    let open = try #require(card)
    try await until { at.model.grading[at.id] == open }
    let blocks = open.blocks.filter { !$0.isLocked && !$0.isGroup }
    try #require(blocks.count > 20 && blocks.count < open.blocks.count)
    return CardOpened(model: at.model, page: at.page, id: at.id, blocks: blocks)
  }

  /// Typed with no wait, or as fast as a teacher can.
  private func press(_ words: String, at gap: Int, in page: PageInWindow) async throws {
    for letter in words {
      try page.key(String(letter), ["\r": 36, "\t": 48][letter] ?? 0)
      if gap > 0 { try await Task.sleep(for: .milliseconds(gap)) }
    }
  }

  @Test(
    "Comments typed down a class with Return and Tab are each their own student's, and all kept at a pace anyone types",
    arguments: [0, 25])
  func commentsTypedFastAreEachTheirOwn(gap: Int) async throws {
    let at = try await withStatuses(.points)
    defer { at.page.close() }
    let (model, page) = (at.model, at.page)
    let names = { model.shown?.folders.map(\.name) ?? [] }
    let (modules, everyone) = (names(), try #require(model.grading[at.id]).blocks)
    func marks() async throws -> [Door.Mark] {
      var marks: [Door.Mark] = []
      for one in everyone { marks.append(try await model.desk.door.readMark(model.cell(at.id, one.studentId))) }
      return marks
    }
    let was = try await marks()
    var due: [String] = []
    for (place, one) in everyone.enumerated() {
      let isMarked = at.blocks.contains { $0.studentId == one.studentId }
      due.append(isMarked ? "Ask \(one.called) for more" : was[place].comment)
    }
    let first = "Overall comment, \(at.blocks[0].name)"
    try await until { page.box(first) != nil }
    page.type("Ask \(at.blocks[0].called) for more", in: first)
    for one in at.blocks.dropFirst() { try await press("\r\tAsk \(one.called) for more", at: gap, in: page) }
    try await press("\r", at: 100, in: page)
    try await press(", please", at: gap, in: page)
    let last = try #require(everyone.lastIndex { $0.studentId == at.blocks.last?.studentId })
    due[last] += ", please"
    var got: [Door.Mark] = []
    if gap > 0 {
      try await until(tries: 100) {
        got = try await marks()
        return got.map(\.comment) == due
      }
      #expect(got.map(\.comment) == due)
    } else {
      // Faster than anyone types: a comment may be dropped, and none may hold another student's words.
      var before: [Door.Mark] = []
      repeat {
        before = got
        try await Task.sleep(for: .seconds(2))
        got = try await marks()
      } while got.map(\.comment) != before.map(\.comment)
      for (now, own) in zip(got.map(\.comment), due) { #expect(now.isEmpty || own.contains(now)) }
      try #require(got.contains { $0.comment.hasPrefix("Ask") })
    }
    #expect(got.map(\.points) == was.map(\.points) && got.map(\.status) == was.map(\.status))
    #expect(names() == modules && model.grading[at.id] != nil)
  }

  /// A new score for each student, typed with no wait.
  private func typeScores(_ at: CardOpened) async throws -> [Double] {
    let first = "Score for \(at.blocks[0].name)"
    try await until { at.page.box(first) != nil }
    var given: [Double] = []
    for place in at.blocks.indices {
      // The first is unlike the others, so one written over it shows.
      let score: Double = place == 0 ? 3 : try await at.mark(place).points == 7 ? 8 : 7
      given.append(score)
    }
    at.page.type("\(Int(given[0]))", in: first)
    try at.page.key("\r", 36)
    for score in given.dropFirst() {
      try at.page.key("\(Int(score))", score == 7 ? 26 : 28)
      try at.page.key("\r", 36)
    }
    return given
  }

  @Test("Scores typed fast are all there when the app is quit at once and opened again")
  func scoresTypedFastAreKeptByQuitting() async throws {
    let at = try await withStatuses(.points)
    defer { at.page.close() }
    let given = try await typeScores(at)
    let desk = at.model.desk
    await withTaskGroup(of: Void.self) { ends in
      ends.addTask { await desk.quit() }
      ends.addTask { try? await Task.sleep(for: .seconds(3)) }
      await ends.next()
      await desk.door.engine.stop()
      ends.cancelAll()
    }
    let again = try mac.desk()
    await again.open()
    var got: [Double?] = []
    for one in at.blocks { got.append(try await again.door.readMark(at.model.cell(at.id, one.studentId)).points) }
    #expect(got == given)
  }

  @Test("Scores typed down a whole class with no wait each go to their own student")
  func scoresTypedFastAreEachTheirOwn() async throws {
    let at = try await withStatuses(.points)
    defer { at.page.close() }
    let given = try await typeScores(at)
    var got: [Double?] = []
    try await until(tries: 100) {
      got = []
      for place in at.blocks.indices { got.append(try await at.mark(place).points) }
      return got == given
    }
    #expect(got == given)
  }

  @Test("G16: C, I and L pressed down a whole class with no wait each go to their own student")
  func completeIsMarkedFastDownTheClass() async throws {
    let at = try await withStatuses(.complete)
    defer { at.page.close() }
    try await until(tries: 5000) {
      at.page.focus(at.blocks[0].name)
      return at.model.keyboard?.at == .row(at.blocks[0].studentId, nil)
    }
    var given: [Bool] = []
    for place in at.blocks.indices { given.append(try await at.mark(place).complete != true) }
    let last = at.blocks.count - 1
    for place in at.blocks.indices {
      if place == last { try at.page.key("l", 37) }
      try at.page.key(given[place] ? "c" : "i", given[place] ? 8 : 34)
    }
    var got: [Bool?] = []
    try await until(tries: 100) {
      got = []
      for place in at.blocks.indices { got.append(try await at.mark(place).complete) }
      return got == given
    }
    #expect(got == given)
    #expect(try await at.mark(last).status == .late)
  }

  @Test("A whole class is marked by key, far below the window, and every row has its own level")
  func aWholeClassIsMarkedByKey() async throws {
    let at = try await withStatuses(.levels)
    defer { at.page.close() }
    let (model, page) = (at.model, at.page)
    var rows: [(id: Door.RowId, line: Rules.CardLine)] = []
    for block in try #require(model.grading[at.id]).blocks {
      for row in block.everyRow {
        for line in [row.line].compactMap({ $0 }) + row.own where !line.isLocked {
          rows.append((row.rowId, line))
        }
      }
    }
    try #require(rows.count > 25)
    let place = { (at: Int) in CardFocus.row(rows[at].line.studentId, rows[at].id) }
    // Every student's row has the same name, and the first are the first student's.
    let named = page.spoken.parts(of: page.spoken.front).filter {
      SpokenWindow.asked($0, "accessibilityLabel") as? String == rows[0].line.spoken
    }
    try await until {
      for part in named.prefix(3) where model.keyboard?.at != place(0) {
        part.setValue(true, forKey: "accessibilityFocused")
        try await Task.sleep(for: .milliseconds(100))
      }
      return model.keyboard?.at == place(0)
    }
    try #require(model.keyboard?.at == place(0))
    var given: [Double] = []
    for (index, row) in rows.enumerated() {
      // Another than it has, so each is a change.
      let level = try #require(row.line.levels.first { !$0.isChosen && $0.key > 0 }).key
      given.append(level)
      try page.key("\(Int(level))", [18, 19, 20, 21][Int(level) - 1])
      // Every other key comes at once, before the keyboard has moved.
      guard !index.isMultiple(of: 2), index + 1 < rows.count else { continue }
      try await until { model.keyboard?.at == place(index + 1) }
      try #require(model.keyboard?.at == place(index + 1), "The keyboard stopped at row \(index) of \(rows.count)")
    }
    await model.finish()
    for (index, row) in rows.enumerated() {
      let mark = try await model.desk.door.readMark(model.cell(at.id, row.line.studentId))
      #expect(mark.levels[row.id]?.level == Int(given[index]), "row \(index) of \(rows.count)")
    }
  }
}
