import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// What pressing Add Work on the Mac saves, and what it leaves alone, in the sample class
/// (docs/plans/add-work-parity.md).
@MainActor @Suite(.serialized)
struct AddWorkSavingTests {
  private let mac: OneMac
  private let folder = FileManager.default.temporaryDirectory.appending(path: "saving-\(UUID().uuidString)")
  init() throws {
    mac = try OneMac()
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
  }

  private func file(_ name: String, _ pages: Int = 1, in place: URL? = nil) throws -> URL {
    try AddWorkTests.file(name, Array(repeating: "Lab", count: pages), in: place ?? folder)
  }

  private func row(_ model: AddWorkModel, _ student: Door.StudentId) -> Rules.WorkRow? {
    model.page?.rows.first { $0.studentId == student }
  }

  /// Every student's mark on the work.
  private func marks(_ model: AddWorkModel) async throws -> [Door.Mark] {
    var all: [Door.Mark] = []
    for row in model.page?.rows ?? [] {
      let cell = Door.Cell(classId: model.classId, studentId: row.studentId, assessmentId: model.assessmentId)
      all.append(try await model.desk.door.readMark(cell))
    }
    return all
  }

  @Test("V7 V8: Replace Them, answered yes, leaves only the new page, and no grade, comment or status changes")
  func replacingTakesTheOldPagesAndNoGrade() async throws {
    let (_, model) = try await AddWorkTests.opened(mac)
    let one = try #require(model.page?.rows.first { $0.own.alreadyIn.contains("2 Photos") })
    let other = try #require(model.page?.rows.first { $0.own.alreadyIn == "Nothing in" })
    let before = try await marks(model)
    #expect(before.contains { !$0.levels.isEmpty })
    model.give([try file("page.jpg")], to: one.studentId)
    model.give([try file("late.jpg")], to: other.studentId)
    try await until {
      row(model, one.studentId)?.own.choices.count == 3 && row(model, other.studentId)?.own.files.count == 1
    }
    model.act { try await $0.workChosen(one.studentId, forId: nil, choice: .replace) }
    try await until { row(model, one.studentId)?.own.chosen == .replace }
    model.add()
    try await until { model.talking.asked != nil }
    let asked = try #require(model.talking.asked)
    let yes = try #require(asked.ask.buttons.first { $0.id != "cancel" })
    model.talking.answer(asked, Door.TalkAnswer(button: yes.id, on: [], picked: [:]))
    try await until { row(model, one.studentId)?.own.alreadyIn.hasPrefix("1 Photo") == true }
    try await until { row(model, other.studentId)?.own.alreadyIn.hasPrefix("1 Photo") == true }
    #expect(try await marks(model) == before)
  }

  @Test("R1 R3: Add Work waits until every file is read, and nothing changes while it runs")
  func nothingChangesWhileItRuns() async throws {
    let (desk, model) = try await AddWorkTests.opened(mac)
    let rows = try #require(model.page?.rows.filter { $0.own.alreadyIn == "Nothing in" })
    model.give(try rows.prefix(6).map { try file("\($0.name).jpg") }, to: nil)
    try await until { model.page?.reading.isEmpty == false }
    #expect(model.page?.button.isOff == true)
    try await until { model.page?.reading.isEmpty == true && model.page?.button.isOff == false }
    let placed = try #require(model.page?.rows.first { !$0.own.files.isEmpty })
    let id = try #require(placed.own.files.first?.id)
    model.add()
    try await until { model.isRunning }
    // Asked for while it runs, none of these is done.
    try await desk.door.rules.fileDid(.takeOff, fileId: id, to: "")
    try await desk.door.rules.paperDid(.press, studentId: rows[rows.count - 1].studentId)
    let mayLeave = await model.mayLeave()
    #expect(!mayLeave || !model.isRunning)
    try await until { !model.isRunning && model.page?.done != nil }
    #expect(row(model, placed.studentId)?.own.alreadyIn.hasPrefix("1 Photo") == true)
    #expect(row(model, rows[rows.count - 1].studentId)?.own.alreadyIn == "Nothing in")
  }

  @Test("S2: On Paper on the finishing page is saved at once, and Leave Not In saves nothing")
  func onPaperOnTheFinishingPageIsSaved() async throws {
    let (_, model) = try await AddWorkTests.opened(mac)
    let one = try #require(model.page?.rows.first { $0.own.alreadyIn == "Nothing in" })
    model.give([try file("page.jpg")], to: one.studentId)
    try await until { row(model, one.studentId)?.own.files.count == 1 }
    model.add()
    try await until { model.page?.done?.still.isEmpty == false }
    let still = try #require(model.page?.done?.still)
    try #require(still.count > 1)
    model.act { try await $0.paperDid(.now, studentId: still[0].studentId) }
    model.act { try await $0.paperDid(.leave, studentId: still[1].studentId) }
    try await until { row(model, still[0].studentId)?.own.alreadyIn.localizedCaseInsensitiveContains("paper") == true }
    #expect(row(model, still[1].studentId)?.own.alreadyIn == "Nothing in")
    #expect(model.page?.done?.still.contains { $0.studentId == still[1].studentId } == false)
  }

  @Test("C12 D11: a folder held over a student is matched by its files' names, and no student has over 30 pages")
  func aFolderIsNobodysAndThirtyPagesIsTheMost() async throws {
    let (_, model) = try await AddWorkTests.opened(mac)
    let rows = try #require(model.page?.rows.filter { $0.own.alreadyIn == "Nothing in" })
    let inside = folder.appending(path: "Block A")
    try FileManager.default.createDirectory(at: inside, withIntermediateDirectories: true)
    _ = try file("\(rows[1].name).jpg", in: inside)
    model.give([inside], to: rows[0].studentId)
    try await until { row(model, rows[1].studentId)?.own.files.count == 1 }
    #expect(row(model, rows[0].studentId)?.own.files.isEmpty == true)

    model.give([try file("thirty.pdf", 30)], to: rows[0].studentId)
    try await until { row(model, rows[0].studentId)?.own.files.count == 1 }
    model.give([try file("more.jpg")], to: rows[0].studentId)
    try await until { row(model, rows[0].studentId)?.note.isEmpty == false }
    #expect(row(model, rows[0].studentId)?.own.files.count == 1)
  }
}
