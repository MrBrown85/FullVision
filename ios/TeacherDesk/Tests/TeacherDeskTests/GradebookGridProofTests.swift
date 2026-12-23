import AppKit
import Foundation
import ObjectiveC
import SwiftUI
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The parts asked to draw again. A grid's part draws only what it is asked to, so these are what a change redraws.
@MainActor
enum Redraws {
  static var watched: NSView?
  static var asked: [NSRect] = []

  /// Notes every `setNeedsDisplay(_:)` on the scores, and still does it.
  static func watch(_ view: CellsPart) throws {
    let name = #selector(NSView.setNeedsDisplay(_:))
    let old = try #require(class_getMethodImplementation(NSView.self, name))
    typealias Ask = @convention(c) (NSView, Selector, NSRect) -> Void
    let ask = unsafeBitCast(old, to: Ask.self)
    let noting: @convention(block) (NSView, NSRect) -> Void = { view, box in
      MainActor.assumeIsolated {
        if view === watched { asked.append(box) }
        ask(view, name, box)
      }
    }
    let types = method_getTypeEncoding(try #require(class_getInstanceMethod(NSView.self, name)))
    class_replaceMethod(CellsPart.self, name, imp_implementationWithBlock(noting), types)
    (watched, asked) = (view, [])
  }
}

/// The grid itself on the Mac, and its Class Average: lines C and L of docs/plans/gradebook-parity.md.
@MainActor
struct GradebookGridProofTests {
  let mac: OneMac

  init() throws { mac = try OneMac() }

  private func demo() async throws -> GradebookWindow {
    let desk = try mac.desk()
    await desk.open()
    if desk.phase == .signIn { await desk.startDemo() }
    let page = try await GradebookWindow(desk)
    try await until { page.sheet?.rows.count == 27 }
    return page
  }

  // C1: the names stay at the left and the titles at the top, each in line with its scores, however far it scrolls.
  @Test func theNamesAndTheTitlesStayPutAndInLine() async throws {
    let page = try await demo()
    defer { page.close() }
    let grid = try #require(page.grid)
    func onScreen(_ view: NSView, _ box: NSRect) -> NSRect { view.convert(box, to: nil) }
    let names = onScreen(grid.people, grid.people.bounds).minX
    let titles = onScreen(grid.heads, grid.heads.bounds).maxY
    for to in [NSPoint(x: 700, y: 0), NSPoint(x: 700, y: 400), NSPoint(x: 0, y: 400)] {
      grid.contentView.scroll(to: to)
      grid.reflectScrolledClipView(grid.contentView)
      grid.layoutSubtreeIfNeeded()
      #expect(grid.contentView.bounds.origin == to)
      #expect(onScreen(grid.people, grid.people.bounds).minX == names)
      #expect(onScreen(grid.heads, grid.heads.bounds).maxY == titles)
      let layout = grid.shown.layout
      for (row, column) in [(0, 0), (14, 20), (26, 50)] {
        let cell = onScreen(grid.cells, grid.cells.box(row, column))
        let name = onScreen(grid.people, NSRect(x: 0, y: CGFloat(row) * layout.row, width: 1, height: layout.row))
        let title = onScreen(grid.heads, NSRect(x: layout.columns[column].left, y: 0, width: 48, height: 1))
        #expect(name.minY == cell.minY && name.maxY == cell.maxY)
        #expect(title.minX == cell.minX && title.maxX == cell.maxX)
      }
    }
  }

  // C2: a score that changes elsewhere on the page leaves the scroll, the chosen cell and the keyboard where they were.
  @Test func aRedrawKeepsTheScrollTheCellAndTheKeyboard() async throws {
    let page = try await demo()
    defer { page.close() }
    let (grid, sheet) = (try #require(page.grid), try #require(page.sheet))
    let place = Rules.Place(row: 20, column: 25)
    grid.window?.makeFirstResponder(grid)
    grid.onChoose(place)
    try await until { grid.marks.place == place }
    let at = grid.contentView.bounds.origin
    #expect(at.x > 0 && at.y > 0)
    let column = try #require(sheet.pieces.firstIndex { $0.assessment.scoring == .points })
    let cell = Door.Cell(
      classId: try #require(page.desk.classId), studentId: sheet.rows[2].student.id,
      assessmentId: sheet.pieces[column].assessment.id)
    #expect(try await page.desk.door.typePoints(cell, points: 1).saved)
    try await until { page.sheet?.rows[2].marks[column].shown.text == "1" }
    #expect(page.grid === grid && grid.contentView.bounds.origin == at)
    #expect(grid.marks.place == place && grid.window?.firstResponder === grid)
  }

  // C3: Newest First is on at first, turns the work round in both views, and is there the next time the app opens.
  @Test func newestFirstIsOnAtFirstWorksInBothViewsAndIsRemembered() async throws {
    let page = try await demo()
    defer { page.close() }
    let days = { page.sheet?.pieces.map(\.assessment.assigned) ?? [] }
    let newest = days()
    #expect(page.sheet?.newestFirst == true && newest == newest.sorted(by: >) && Set(newest).count > 1)
    try page.click(page.newestFirst())
    try await until { page.sheet?.newestFirst == false }
    #expect(days() == newest.sorted())
    page.show(.competencies)
    try await until { page.grid?.shown.layout.view == .competencies }
    #expect(days() == days().sorted())
    let again = try await demo()
    defer { again.close() }
    #expect(again.sheet?.newestFirst == false)
    try page.click(page.newestFirst())
    try await until { page.sheet?.newestFirst == true }
    #expect(days() == days().sorted(by: >))
  }

  // C4: Student sorts four ways in turn, and says which.
  @Test func studentSortsFourWaysAndSaysWhich() async throws {
    let page = try await demo()
    defer { page.close() }
    typealias Named = (Door.Student) -> String
    let (last, first): (Named, Named) = ({ $0.lastName }, { $0.firstName })
    let turns = [
      ("Last Name Z–A", last, false), ("First Name A–Z", first, true), ("First Name Z–A", first, false),
      ("Last Name A–Z", last, true),
    ]
    for (words, name, isUp) in turns {
      try page.click(page.sortByStudent())
      try await until { page.sheet?.sorts.student.order == words }
      let names = try #require(page.sheet).rows.map { name($0.student) }
      let up = isUp ? names : names.reversed()
      #expect(zip(up, up.dropFirst()).allSatisfy { $0.localizedCompare($1) != .orderedDescending })
    }
  }

  // C5: Overall sorts lowest first, then highest: by level in Demo Mode's Proficiency class, by % in a Letter class.
  @Test(arguments: [true, false])
  func overallSortsLowestThenHighest(isLetter: Bool) async throws {
    if isLetter { try OneClassChanged().serve(mac) }
    let page = isLetter ? try await GradebookWindow(try await mac.signedIn()) : try await demo()
    defer { page.close() }
    try await until { page.sheet?.rows.isEmpty == false }
    func shown() throws -> [Double] {
      try #require(page.sheet).rows.compactMap { row in
        let words = row.overall.grades.first?.text ?? "0"
        #expect(words.contains("%") == isLetter)
        return Double(words.split(separator: " ").last?.filter { "0123456789.".contains($0) } ?? "")
      }
    }
    try page.click(page.sortByOverall())
    try await until { page.sheet?.sorts.overallTip.contains("lowest first. Click for") == true }
    let low = try shown()
    #expect(low == low.sorted() && Set(low).count > 2 && low.count == page.sheet?.rows.count)
    try page.click(page.sortByOverall())
    try await until { page.sheet?.sorts.overallTip.contains("highest first. Click for") == true }
    #expect(try shown() == low.sorted(by: >))
  }

  // C6 C8: the names' column and the titles' row fit the longest, up to 320 or a third of the grid, and 170 or 120.
  @Test func theNamesAndTheTitlesFitTheLongest() async throws {
    var one = try OneClassChanged()
    var (students, work) = (one.list("students"), one.list("assessments"))
    for at in work.indices { work[at]["title"] = at == 0 ? "Lab Report on Plant Cells" : "Lab" }
    students[0]["last_name"] = "Haddad-Okonkwo-Reyes"
    (one.book["students"], one.book["assessments"]) = (students, work)
    let shown = try #require(try await OneClassChanged.read(one).1.shown)
    let row = try #require(shown.sheet.rows.first { $0.student.lastName.hasPrefix("Haddad") })
    let grade = Ink.width(row.overall.grades[0].text, GridMeasure.grade(isTall: false))
    let whole = Ink.width(row.student.name, GridMeasure.name)
    #expect(shown.layout.names > 200 && shown.layout.names < 320)
    let box = NSRect(x: 0, y: 0, width: shown.layout.names - 2, height: 40)
    #expect((0..<4).contains(GridNames.nameRoom(in: box, grade: grade).width - whole))
    let title = Ink.width("Lab Report on Plant Cells", GridMeasure.title)
    #expect(shown.layout.head > 102 && shown.layout.head < 172 && shown.layout.titleRoom >= title)
    // Longer than there is room for: each stops at its most.
    students[0]["last_name"] = "Haddad-Okonkwo-Reyes-Montgomery-Featherstone"
    work[0]["title"] = "Lab Report on Plant Cells, Chloroplasts and the Light They Take In"
    (one.book["students"], one.book["assessments"]) = (students, work)
    let (desk, long) = try await OneClassChanged.read(one)
    #expect(long.shown?.layout.names == 320 && long.shown?.layout.head == 170 + 2)
    (long.room, long.isShort) = (750, true)
    await long.fit(desk)
    #expect(long.shown?.layout.names == 250 && long.shown?.layout.head == 120 + 2)
  }

  // C11: pointing at a score lights its row, its student's name and its column, up to the title, and nothing else.
  @Test func pointingAtACellLightsItsRowNameAndColumn() async throws {
    let page = try await GradebookOpened.open(mac)
    let grid = GridScroll(page.shown, corner: NSView())
    grid.frame = NSRect(x: 0, y: 0, width: 1200, height: 700)
    let layout = page.shown.layout
    let name = { (row: Int) in NSRect(x: 2, y: CGFloat(row) * layout.row, width: layout.names - 6, height: layout.row) }
    // A column's own stretch of the titles, at its foot.
    let title = { (column: Int) in
      NSRect(x: layout.columns[column].left + 20, y: layout.head - 22, width: 20, height: 10)
    }
    func parts() throws -> [Drawn] {
      try [(2, 9), (8, 5), (2, 5), (8, 9)].map { try Drawn(grid.cells, grid.cells.box($0.0, $0.1)) }
        + [2, 8].map { try Drawn(grid.people, name($0)) }
        + [5, 9].map { try Drawn(grid.heads, title($0)) }
    }
    let before = try parts()
    let box = grid.cells.box(2, 5)
    grid.hover(grid.cells.convert(NSPoint(x: box.midX, y: box.midY), to: nil))
    #expect(grid.marks.hoverRow == 2 && grid.marks.hoverColumn == 5)
    let lit = zip(before, try parts()).map { $0 != $1 }
    #expect(lit == [true, true, true, false, true, false, true, false])
    // On a name, its scores light and it does not.
    grid.hover(grid.people.convert(NSPoint(x: layout.names - 20, y: 2.5 * layout.row), to: nil))
    let onName = zip(before, try parts()).map { $0 != $1 }
    #expect(onName == [true, false, true, false, false, false, false, false])
    grid.hover(nil)
    #expect(try parts() == before)
    // The chosen score is filled only while the grid has the keyboard.
    grid.show(page.shown, over: GridOver(place: Rules.Place(row: 2, column: 5)))
    let inside = { try Drawn(grid.cells, box.insetBy(dx: 4, dy: 4)) }
    let empty = try inside()
    #expect(grid.becomeFirstResponder())
    #expect(try inside() != empty)
  }

  // C12: a column is as wide as its title whatever its cells hold, and a cell's marks stay inside it.
  @Test(arguments: [Rules.View.scores, .competencies])
  func columnsKeepTheirWidthWhateverMarksTheyHold(_ view: Rules.View) async throws {
    let page = try await GradebookOpened.open(mac, view)
    let before = page.shown.layout
    let column = try page.column(.levels, onRubric: view == .competencies)
    let grid = GridScroll(page.shown, corner: NSView())
    grid.frame = NSRect(x: 0, y: 0, width: 1200, height: 700)
    // The cells each side of the work's own.
    let piece = before.columns[column].piece
    let others = [
      before.columns.firstIndex { $0.piece == piece }.map { $0 - 1 }, before.columns.firstIndex { $0.piece > piece },
    ]
    .compactMap { $0 }.filter(before.columns.indices.contains)
    #expect(!others.isEmpty)
    let beside = {
      try others.map { try Drawn(grid.cells, grid.cells.box(0, $0).insetBy(dx: 3, dy: 1)) }
    }
    let (was, own) = (try beside(), { try Drawn(grid.cells, grid.cells.box(0, column)) })
    for status in [Door.Status.missing, .excused, .late] {
      let old = try own()
      #expect(try await page.desk.door.setStatus(page.cell(0, column), status: status).saved)
      await page.model.read(page.desk)
      grid.show(page.shown, over: GridOver())
      #expect(page.shown.layout.columns == before.columns)
      #expect(try own() != old && beside() == was)
    }
    // Each title is as wide as the columns under it.
    for piece in page.shown.sheet.pieces { #expect(piece.width == piece.columns.reduce(0) { $0 + $1.width }) }
    if view == .scores { #expect(before.columns.allSatisfy { $0.width == 48 }) }
  }

  // C13: the key under the grid has the levels and the usual marks, and the rest only where the class uses them.
  @Test func theKeyHasOnlyTheMarksTheClassUses() async throws {
    let usual = ["Emerging", "Developing", "Proficient", "Extending", "Missing", "Excused", "Late", "No Score"]
    let (_, plain) = try await OneClassChanged.read(try OneClassChanged())
    #expect(plain.sheet?.key.map(\.name) == usual)
    let demo = try await GradebookOpened.open(mac).shown.sheet
    let more = demo.key.map(\.name).filter { !usual.contains($0) }
    #expect(
      more == ["Draft: graded, not returned", "To Grade", "Has photos", "Returned for revision", "Question waiting"])
    // Drawn: every colour is in it, and it is under the grid.
    let key = NSHostingView(rootView: GradebookKey(entries: demo.key).frame(width: 1200))
    key.frame = NSRect(origin: .zero, size: key.fittingSize)
    for colour in [Look.mark1, Look.mark2, Look.mark3, Look.mark4, Look.accentPurple, Look.markLate, Look.markQuestion]
    {
      #expect(try Drawn(key, key.bounds).count(colour) > 0)
    }
    let page = try await self.demo()
    defer { page.close() }
    let grid = try #require(page.grid)
    #expect(grid.convert(grid.bounds, to: nil).minY >= key.fittingSize.height)
  }

  // C15: a score draws again its own cell and the averages it moves, not the grid. Scrolling asks for nothing.
  @Test func aScoreRedrawsOnlyWhatItChanges() async throws {
    let page = try await GradebookOpened.open(mac)
    let column = try page.column(.points)
    let grid = GridScroll(page.shown, corner: NSView())
    grid.frame = NSRect(x: 0, y: 0, width: 1200, height: 700)
    grid.layoutSubtreeIfNeeded()
    try Redraws.watch(grid.cells)
    #expect(try await page.desk.door.typePoints(page.cell(4, column), points: 1).saved)
    await page.model.read(page.desk)
    grid.show(page.shown, over: GridOver())
    #expect(
      Set(Redraws.asked.map(\.debugDescription)) == Set([4, 27].map { grid.cells.box($0, column).debugDescription }))
    Redraws.asked = []
    grid.contentView.scroll(to: NSPoint(x: 300, y: 200))
    grid.reflectScrolledClipView(grid.contentView)
    #expect(Redraws.asked.isEmpty && !grid.cells.needsLayout && !grid.people.needsLayout && !grid.heads.needsLayout)
  }

}

/// The Class Average on the Mac: lines L1 and L2.
@MainActor
struct GradebookAverageProofTests {
  // L1: every average is calc.ts's: a student counts once, Excused is out, and Missing follows the grading style.
  @Test(arguments: ["letter", "proficiency"])
  func averagesCountEachStudentOnceAndFollowTheStyle(_ style: String) async throws {
    var one = try OneClassChanged()
    one.course["grading_system"] = style
    let (desk, model) = try await OneClassChanged.read(one)
    // "1.1 Causes of the War", on two competencies: 4, 3, 2, 3 and 2.
    let column = try #require(model.sheet?.pieces.firstIndex { $0.assessment.title.hasPrefix("1.1") })
    let average = { model.sheet?.pieces[column].columns[0].average.first }
    let isLetter = style == "letter"
    #expect(average() == (isLetter ? "70%" : "2.8"))
    let row = try #require(model.sheet?.rows.first { $0.student.lastName == "Haddad" })
    let cell = Door.Cell(
      classId: try #require(desk.classId), studentId: row.student.id,
      assessmentId: try #require(model.sheet).pieces[column].assessment.id)
    #expect(try await desk.door.setStatus(cell, status: .excused).saved)
    await model.read(desk)
    #expect(average() == (isLetter ? "63%" : "2.5"))
    #expect(try await desk.door.setStatus(cell, status: .missing).saved)
    await model.read(desk)
    #expect(average() == (isLetter ? "50%" : "2.5"))
  }

  // L2: the class's own Overall is at the foot of the Overall column, drawn and said.
  @Test func theClasssOverallIsAtTheFootOfTheOverallColumn() async throws {
    let page = try await GradebookOpened.open(try OneMac())
    let (sheet, layout) = (page.shown.sheet, page.shown.layout)
    let grades = sheet.rows.compactMap(\.overall.sortsBy)
    #expect(sheet.classOverall.text == String(format: "%.1f", grades.reduce(0, +) / Double(grades.count)))
    let grid = GridScroll(page.shown, corner: NSView())
    grid.frame = NSRect(x: 0, y: 0, width: 1200, height: 700)
    let foot = NSRect(x: layout.names - 60, y: 27 * layout.row, width: 56, height: layout.row)
    #expect(try Drawn(grid.people, foot).count(Ink.level(sheet.classOverall.level)) > 0)
    let said = try #require(grid.cells.accessibilityCell(forColumn: 0, row: 27) as? GridElement)
    #expect(said.accessibilityLabel() == "Class Average")
    #expect(said.accessibilityValue() as? String == sheet.classOverall.text)
  }
}
