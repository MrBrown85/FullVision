import AppKit
import SwiftUI
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Add Observation on the Mac, typed in its own sheet over the Gradebook: lines D7 and F4 of
/// docs/plans/gradebook-parity.md and F3 of docs/plans/class-results-parity.md.
@MainActor
struct AddObservationTests {
  let mac: OneMac
  init() throws { mac = try OneMac() }

  private static let quiz = Door.AssessmentId(rawValue: "sci8q12")

  /// Demo Mode's Gradebook in a window, the keyboard in its grid.
  private func gradebook() async throws -> (GradebookWindow, NSWindow) {
    let desk = try mac.desk()
    await desk.open()
    if desk.phase == .signIn { await desk.startDemo() }
    let page = try await GradebookWindow(desk)
    try await until { page.sheet?.rows.isEmpty == false }
    let window = try #require(page.search?.window)
    window.makeFirstResponder(page.grid)
    return (page, window)
  }

  /// The note, once its sheet is up and it has the keyboard.
  private func field(on window: NSWindow) async throws -> NoteText {
    try await until { window.attachedSheet?.firstResponder is NoteText }
    return try #require(window.attachedSheet?.firstResponder as? NoteText)
  }

  private func type(_ words: String, in text: NoteText) {
    text.insertText(words, replacementRange: NSRange(location: NSNotFound, length: 0))
  }

  private func score(_ grid: GridScroll, row: Int = 0) throws -> ScoreAt {
    let shown = grid.shown
    let column = try #require(
      shown.layout.columns.firstIndex { shown.sheet.pieces[$0.piece].assessment.id == Self.quiz })
    guard case .score(let at) = shown.chosen(at: Rules.Place(row: Double(row), column: Double(column))) else {
      throw CancellationError()
    }
    return at
  }

  @Test("F4: from a score, all of the note waits through Escape, and Return adds it to the student and the work")
  func fromAScore() async throws {
    let (page, window) = try await gradebook()
    let grid = try #require(page.grid)
    defer { page.close() }
    let at = try score(grid)
    let line = await grid.menus.cell(at).groups.joined().first { $0.id == "observe" }
    #expect(line?.name == "Add Observation" && line?.isOff == false)
    grid.menus.cellChose(.observe, at)
    var text = try await field(on: window)
    type("Shoved a classmate !concern ", in: text)
    try await until { text.string == "Shoved a classmate " }
    try page.press("\u{1B}", code: 53, in: window.attachedSheet)
    try await until { window.attachedSheet == nil }
    // The keyboard goes back to where it was.
    #expect(window.firstResponder === grid)

    grid.menus.cellChose(.observe, at)
    text = try await field(on: window)
    #expect(text.string == "Shoved a classmate ")
    try page.press("\r", code: 36, in: window.attachedSheet)
    let (door, classId) = (page.desk.door, at.cell.classId)
    func saved() async throws -> [Door.Observation] {
      try await door.readObservationsOn(classId, assessmentId: Self.quiz).filter { $0.text == "Shoved a classmate" }
    }
    try await until { try await !saved().isEmpty }
    let added = try await saved()
    #expect(added.map(\.type) == [.concern] && added.map(\.studentId) == [at.cell.studentId])
    // It stays to offer a flag, and nothing waits any more.
    try await until { text.string.isEmpty }
    #expect(window.attachedSheet != nil)
    try await until { !kept().contains { $0.hasPrefix("unsent-note") } }
  }

  private func kept() -> [String] { (0..<mac.demo.count).compactMap { mac.demo.key(at: $0) } }

  @Test("D7: from a name, and the note waits through another class and quitting")
  func fromAName() async throws {
    let (page, window) = try await gradebook()
    let grid = try #require(page.grid)
    let student = try #require(page.sheet?.rows[2].student)
    let line = await grid.menus.name(student.id).groups.first?.first { $0.id == "observe" }
    #expect(line?.name == "Add Observation" && line?.isOff == false)
    grid.menus.nameChose("observe", student.id)
    let text = try await field(on: window)
    #expect(window.attachedSheet?.preventsApplicationTerminationWhenModal == false)
    type("Helped set up #respe", in: text)
    // ↓ and ↑ go round the list, and Return picks from it.
    try await Task.sleep(for: .milliseconds(300))
    for (key, code) in [("\u{F701}", UInt16(125)), ("\u{F700}", 126), ("\r", 36)] {
      try page.press(key, code: code, in: window.attachedSheet)
    }
    try await until { text.string == "Helped set up " }
    try page.press("\r", code: 36, shift: true, in: window.attachedSheet)
    type("and stayed", in: text)
    await page.desk.quit()
    page.close()

    let (again, _) = try await gradebook()
    defer { again.close() }
    let desk = again.desk
    let classId = try #require(desk.classId)
    let about = Rules.Subject(classId: classId, studentIds: [student.id], workId: nil, canChange: false)
    _ = try await desk.door.engine.call(ClassResultsFollowUpTests.twoClasses)
    await desk.openClass(Door.ClassId(rawValue: "sci8b"))
    await desk.openClass(classId)
    let note = try #require(await Observing.open(about, desk))
    #expect(note.draft.text == "Helped set up \nand stayed" && note.draft.note.tagIds.count == 1)
    #expect(note.about == student.name)
    // Leaving would lose it, so that is asked first.
    await desk.leave()
    #expect(desk.leaving?.isAll == false && desk.phase == .open)
    await desk.leave(losingNotes: true, isForced: true)
    #expect(desk.phase == .signIn)
  }

  @Test("F3: from a list in Class Results, one note is added to each, less those taken off")
  func fromAList() async throws {
    let page = try await GridInWindow(mac)
    page.model.pressAverage(try page.column(Self.quiz.rawValue))
    try await page.settle()
    let list = try #require(page.model.results.shown?.lists.first)
    let students = list.students.map(\.student)
    let panel = PanelInWindow(page)
    defer { panel.close() }
    // Grade This Assessment, Print on the line under it, and the one wide button under the list, before the names of
    // those with it Missing.
    func buttons() -> [NSRect] { panel.buttons.filter { $0.height >= 26 && $0.minX < 40 } }
    try await until { buttons().count == 3 }
    try panel.press(buttons()[2])
    try await until { page.model.observing != nil }
    let note = try #require(page.model.observing)
    #expect(note.about == "\(note.shown.work.first { $0.id == Self.quiz }?.name ?? "") · \(students.count) students")
    #expect(note.draft.studentIds == students.map(\.id) && note.draft.note.assessmentId == Self.quiz)
    note.change { $0.studentIds.removeFirst() }
    let more = try #require(note.shown.everyone.first { one in !students.contains { $0.id == one.id } })
    let text = "Needs the lab again @\(more.name.replacing(" ", with: "")) "
    note.typed(text, caret: text.utf16.count, isPlain: false)
    note.pressed { await note.add() }
    try await until { note.isDone }
    let seen = try await page.desk.door.readObservationsOn(note.draft.about.classId, assessmentId: Self.quiz)
      .filter { $0.text == "Needs the lab again" }
    #expect(Set(seen.map(\.studentId)) == Set(students.dropFirst().map(\.id) + [more.id]))
  }

  @Test("After a concern: Return again leaves the offer up, a flag closes it, and Undo takes the flag off")
  func flags() async throws {
    let page = try await GridInWindow(mac)
    let student = try #require(page.sheet.rows.first { !$0.student.flagged }?.student)
    let row = try #require(page.model.nameRow(student.id))
    page.model.choose(name: "observe", on: row)
    try await until { page.model.observing != nil }
    let note = try #require(page.model.observing)
    await note.add()
    #expect(note.isBlank && note.toFlag.isEmpty)
    note.typed("Left early !concern ", caret: 20, isPlain: false)
    note.pressed { await note.add() }
    try await until { !note.toFlag.isEmpty }
    await note.add()
    #expect(note.toFlag == [student] && !note.isBlank && !note.isDone)
    note.flag(student)
    try await until { note.isDone }
    func isFlagged() async throws -> Bool {
      try await page.desk.door.readStudents(row.classId, order: .lastName).contains {
        $0.id == student.id && $0.flagged
      }
    }
    #expect(try await isFlagged())
    page.model.observed(note)
    try await until { page.model.told?.words == "\(student.shortName) flagged" }
    page.model.takeBack()
    try await until { try await !isFlagged() }
  }
}
