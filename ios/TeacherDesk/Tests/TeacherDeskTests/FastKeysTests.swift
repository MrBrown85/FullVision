import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// A whole class marked by keys, down past the edge of the window: every mark is on the student it was pressed for. The
/// keys come all at once, and as fast as a keyboard gives them.
extension GraderTests {
  private typealias Marks = [Int: Door.Mark]
  /// Milliseconds between keys: none, and a pace that catches the page half way through an answer.
  private nonisolated static let gaps = [0, 15]

  /// How the next score is gone to in the Gradebook.
  enum Way: CaseIterable { case back, tab, arrows }
  /// What the mouse gives in the Grader before it presses Next Student.
  enum Given: CaseIterable { case level, score, status }

  private func marks(_ page: GraderInWindow, _ work: String) async throws -> Marks {
    var marks: Marks = [:]
    for row in page.grid.shown.sheet.rows.indices { marks[row] = try await page.saved(row, work) }
    return marks
  }

  /// What was given, of what is kept.
  private static func words(_ mark: Door.Mark?, _ row: Door.RowId?, _ given: Given) -> String {
    switch given {
    case .level: row.flatMap { mark?.levels[$0] }.map { "\($0.level) \($0.plusMinus)" } ?? "none"
    case .score: mark?.points.map { "\($0)" } ?? "none"
    case .status: mark?.status?.rawValue ?? "none"
    }
  }

  /// Gives the student on screen a mark they haven't, and says what that is.
  private func give(_ given: Given, _ page: GraderInWindow, _ student: Int, _ mark: Door.Mark) throws -> String {
    switch given {
    case .level:
      let card = try #require(page.grader?.shown.cards.first)
      let level = try #require(card.levels.first { !$0.isChosen && Int($0.level) != mark.levels[card.rowId]?.level })
      try page.click(level.name)
      return "\(Int(level.level)) 0"
    case .score:
      try page.press("\(student % 9 + 1)")
      return "\(Double(student % 9 + 1))"
    case .status:
      let isMissing = mark.status == .missing
      try page.click(isMissing ? Rules.GraderLabels.excused : Rules.GraderLabels.missing)
      return isMissing ? "excused" : "missing"
    }
  }

  private func press(_ keys: [String], every gap: Int, _ send: (String) throws -> Void) async throws {
    for key in keys {
      try send(key)
      if gap > 0 { try await Task.sleep(for: .milliseconds(gap)) }
    }
  }

  @Test("Fast keys: a rubric graded down one student and up the next, for the whole class", arguments: gaps)
  func gradesTheClassFast(gap: Int) async throws {
    let page = try await GraderInWindow(mac, height: 600)
    defer { page.close() }
    var due = try await marks(page, Self.rubric).mapValues { $0.levels }
    let was = try await marks(page, Self.rubric)
    let grader = try await page.open(0, Self.rubric)
    let rows = grader.shown.cards.map(\.rowId)
    var keys: [String] = []
    for student in due.keys.sorted() {
      let isDown = student % 2 == 0
      for (step, row) in (isDown ? rows : rows.reversed()).enumerated() {
        if step > 0 { keys.append(isDown ? "ArrowDown" : "ArrowUp") }
        guard was[student]?.locked == false else { continue }
        // Never the level it has: that would take it off.
        let level = was[student]?.levels[row]?.level == 3 ? 2 : 3
        keys += ["\(level)"] + (step % 2 == 0 ? ["+"] : [])
        due[student]?[row] = Door.Level(level: level, plusMinus: step % 2 == 0 ? 1 : 0)
      }
      keys.append("ArrowRight")
    }
    try await press(keys, every: gap) { try page.press($0) }
    let last = try page.at(due.count - 1, Self.rubric).cell
    try await until { grader.shown.cell == last && page.sheet != nil && grader.keys?.isIdle == true }
    try await page.settle()
    let now = try await marks(page, Self.rubric).mapValues { $0.levels }
    for student in due.keys.sorted() { #expect(now[student] == due[student], "Student \(student)") }
  }

  @Test("Fast keys: a score, its comment and the next student, for the whole class", arguments: gaps)
  func scoresTheClassFast(gap: Int) async throws {
    let page = try await GraderInWindow(mac, height: 600)
    defer { page.close() }
    let was = try await marks(page, Self.points)
    var due = was.mapValues { [$0.points.map { "\($0)" } ?? "", $0.comment] }
    let grader = try await page.open(0, Self.points)
    var keys: [String] = []
    for student in was.keys.sorted() {
      if let mark = was[student], !mark.locked {
        let (score, word) = (student % 9 + 1, "q" + String(UnicodeScalar(UInt8(97 + student % 26))))
        keys += ["\(score)", "Tab"] + word.map(String.init) + ["Escape"]
        due[student] = ["\(Double(score))", mark.comment + word]
      }
      keys.append("ArrowRight")
    }
    try await press(keys, every: gap) { try page.press($0) }
    let last = try page.at(due.count - 1, Self.points).cell
    try await until { grader.shown.cell == last && page.sheet != nil && grader.keys?.isIdle == true }
    try await page.settle()
    let now = try await marks(page, Self.points).mapValues { [$0.points.map { "\($0)" } ?? "", $0.comment] }
    for student in due.keys.sorted() { #expect(now[student] == due[student], "Student \(student)") }
  }

  @Test("Fast keys in the Gradebook: scores typed one after another", arguments: Way.allCases)
  func typesTheClassFast(way: Way) async throws {
    let page = try await GraderInWindow(mac, height: 600)
    defer { page.close() }
    let layout = page.grid.shown.layout
    let column = Int(try #require(try page.place(0, Self.points)).column)
    // Down a whole column, or across a few students of it.
    let students = Array(0..<layout.rows)
    let runs =
      way == .tab
      ? stride(from: 0, to: layout.rows, by: 6).map { row in layout.columns.indices.map { (row, $0) } }
      : [students.map { ($0, column) }]
    for run in runs {
      var (cells, takes): ([Door.Cell], [Bool]) = ([], [])
      var due: [Door.Cell: Double] = [:]
      for (row, column) in run {
        let (at, isBox) = try await page.box(row, column)
        cells.append(at.cell)
        takes.append(isBox)
        due[at.cell] = try await page.desk.door.readMark(at.cell).points
      }
      var (keys, at): ([String], Int) = ([], 0)
      while at < run.count - 1 {
        if takes[at] {
          let whole = at % 9 + 1
          keys += ["\(whole)", ".", "5", way == .tab ? "Tab" : "Enter"]
          due[cells[at]] = Double(whole) + 0.5
        } else {
          keys.append(way == .tab ? "Tab" : "ArrowDown")
        }
        at += 1
        // The box that has opened is left as it was, and its student gone past.
        guard way == .arrows, takes[at - 1], at < run.count - 1 else { continue }
        keys += (takes[at] ? ["Escape"] : []) + ["ArrowDown"]
        at += 1
      }
      try page.choose(run[0].0, run[0].1)
      try await press(keys, every: 15, page.type)
      try await page.isAnswered()
      for (step, cell) in cells.enumerated() {
        let now = try await page.desk.door.readMark(cell).points
        #expect(now == due[cell], "Student \(run[step].0) (\(cell.studentId.rawValue)), \(cell.assessmentId.rawValue)")
      }
    }
  }

  @Test("A score not saved keeps its box, and the one typed after it goes to nobody")
  func dropsWhatWasForTheNextStudent() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    var due = try await marks(page, Self.points).mapValues(\.points)
    let at = try #require(try page.place(0, Self.points))
    try await page.run(
      """
      void (was => {
        FullVisionRules.boxDone = () => { FullVisionRules.boxDone = was; throw new Error('No room.'); };
      })(FullVisionRules.boxDone)
      """)
    try page.choose(0, Int(at.column))
    try await press(["5", "Enter", "7", "Enter"], every: 0, page.type)
    try await page.isAnswered()
    due[0] = 5
    let now = try await marks(page, Self.points).mapValues(\.points)
    for student in due.keys.sorted() { #expect(now[student] == due[student], "Student \(student)") }
  }

  @Test("The mouse on Next Student straight after a mark", arguments: Given.allCases)
  func clicksThroughTheClassFast(given: Given) async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let work = given == .score ? Self.points : Self.rubric
    let was = try await marks(page, work)
    let grader = try await page.open(0, work)
    let row = grader.shown.cards.first?.rowId
    var due = was.mapValues { Self.words($0, row, given) }
    for student in 0..<was.count - 1 {
      if let mark = was[student], !mark.locked { due[student] = try give(given, page, student, mark) }
      try await Task.sleep(for: .milliseconds(15))
      try page.clickNextStudent()
      let next = try page.at(student + 1, work).cell
      try await until { grader.shown.cell == next && grader.keys?.isIdle == true && grader.keys?.drawn == next }
    }
    try await page.settle()
    let now = try await marks(page, work)
    for student in due.keys.sorted() {
      #expect(Self.words(now[student], row, given) == due[student], "Student \(student)")
    }
  }

  @Test("Fast keys in the Gradebook: levels with their + or −, for the whole class", arguments: gaps)
  func levelsTheClassFast(gap: Int) async throws {
    let page = try await GraderInWindow(mac, height: 600)
    defer { page.close() }
    page.page.show(.competencies)
    try await until { page.grid.shown.layout.isScores == false }
    let was = try await marks(page, Self.rubric)
    let row = try #require(try page.choose(Self.rubric).rowId)
    var due = was.mapValues { $0.levels[row] }
    var keys: [String] = []
    for student in was.keys.sorted() {
      guard was[student]?.locked == false else {
        keys.append("ArrowDown")
        continue
      }
      let isLast = student == was.count - 1
      let (level, isPlus) = ([2, 3][student % 2], student % 3 == 0)
      // A level goes down by itself. Back up for its sign, and down again.
      keys += ["\(level)"] + (isLast ? [] : ["ArrowUp"]) + [isPlus ? "+" : "-", "ArrowDown"]
      due[student] = Door.Level(level: level, plusMinus: isPlus ? 1 : -1)
    }
    try await press(keys, every: gap, page.type)
    try await page.isAnswered()
    #expect(try await marks(page, Self.rubric).mapValues { $0.levels[row] } == due)
  }
}

extension GraderInWindow {
  /// The first student's score on this work, in the grid.
  fileprivate func choose(_ work: String) throws -> ScoreAt {
    let shown = grid.shown
    let column = try #require(
      shown.layout.columns.firstIndex { shown.sheet.pieces[$0.piece].assessment.id.rawValue == work })
    let place = Rules.Place(row: 0, column: Double(column))
    window.makeFirstResponder(grid)
    grid.choose(place)
    guard case .score(let at)? = shown.chosen(at: place) else { throw CancellationError() }
    return at
  }

  /// The arrows are AppKit's: pressed, they wait in a loop of their own for the mouse to come up. So that is already
  /// on its way.
  fileprivate func clickNextStudent() throws {
    let (at, sheet) = (try place(of: Rules.GraderLabels.nextStudent), try #require(sheet))
    NSApplication.shared.postEvent(try sheet.mouse(.leftMouseUp, at: at, 1), atStart: true)
    NSApplication.shared.sendEvent(try sheet.mouse(.leftMouseDown, at: at, 1))
    RepeatPress.isOver()
  }

  func place(_ row: Int, _ work: String) throws -> Rules.Place? {
    grid.shown.place(of: .score(try at(row, work)))
  }

  /// The score there, and whether points are typed on it.
  fileprivate func box(_ row: Int, _ column: Int) async throws -> (ScoreAt, Bool) {
    guard case .score(let at)? = grid.shown.chosen(at: Rules.Place(row: Double(row), column: Double(column))),
      let view = grid.model.choices?.view
    else { throw CancellationError() }
    let box = try await desk.door.rules.keyPressed(view, cell: at.cell, rowId: at.rowId, key: nil).box
    return (at, box?.scoring == .points)
  }

  fileprivate func choose(_ row: Int, _ column: Int) throws {
    window.makeFirstResponder(grid)
    grid.choose(Rules.Place(row: Double(row), column: Double(column)))
  }

  /// A key given to the grid.
  fileprivate func type(_ key: String) throws {
    let codes: [String: (String, UInt16)] = [
      "Enter": ("\r", 36), "Tab": ("\t", 48), "Escape": ("\u{1B}", 53), "ArrowUp": ("\u{F700}", 126),
      "ArrowDown": ("\u{F701}", 125),
    ]
    let (typed, code) = codes[key] ?? (key, 0)
    try page.press(typed, code: code)
  }

  /// Every key given to the grid has done what it does.
  fileprivate func isAnswered() async throws {
    try await until { !grid.isBusy && grid.waiting.isEmpty }
    await grid.model.finish()
    try await until { !grid.isBusy && grid.waiting.isEmpty }
  }
}
