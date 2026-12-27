import AppKit
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.ClassSettingsLabels

/// The Students and Details tabs, typed in and pressed (docs/plans/class-settings-parity.md C, D and O).
@MainActor @Suite(.inTime)
struct ClassStudentsOnPageTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  private func rows(_ page: PageInWindow) async throws -> [Door.StudentRow] {
    try await page.desk.door.rules.readStudentTab(try page.classId, order: .lastName, all: [], shown: [], find: "").rows
  }

  @Test("D4: a student's box saves as it is left, by Return, and changes no one else")
  func boxesSaveAndGoOn() async throws {
    let page = try await PageInWindow.settings(mac, "students")
    defer { page.close() }
    let two = Array(try await rows(page).prefix(2))
    func name(_ row: Door.StudentRow) -> String { "Preferred name, \(row.fullName)" }
    try await page.type("Kit", into: name(two[0]))
    try page.spoken.key("\r", 36)
    try await until { try await rows(page).first { $0.id == two[0].id }?.preferred == "Kit" }
    #expect(try await rows(page).first { $0.id == two[1].id } == two[1])
  }

  @Test("A18: a preferred name saves nothing over a newer student number the table hasn't shown yet")
  func oneBoxSavesOneDetail() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let id = try #require(desk.classId)
    let model = ClassStudentsModel(desk, id)
    try await model.read()
    let row = try #require(model.rows.first)
    #expect(try await desk.door.saveStudentDetail(id, studentId: row.id, detail: .number, typed: "770077") == nil)
    #expect(model.rows.first?.number == row.number && row.number != "770077")
    let box = ClassStudentsModel.Box(row: row.key, detail: .preferred)
    model.boxes.binding(to: box, saved: row.preferred).wrappedValue = "Kit"
    await model.boxes.finish()
    let now = try #require(
      try await desk.door.rules.readStudentTab(id, order: .lastName, all: [], shown: [], find: "").rows
        .first { $0.id == row.id })
    #expect(now.preferred == "Kit" && now.number == "770077")
  }

  @Test("O1: each of Details' boxes saves as it is left, by Return or by leaving the tab")
  func detailsSave() async throws {
    let page = try await PageInWindow.settings(mac, "details")
    defer { page.close() }
    let (door, id) = (page.desk.door, try page.classId)
    func kept() async throws -> [String] {
      let now = try await door.readClassDetails(id)
      return [now?.name ?? "", now?.description ?? "", now?.lateWork ?? ""]
    }
    try await page.type("Science", into: Labels.className)
    try page.spoken.key("\r", 36)
    try await until { try await kept()[0] == "Science" }
    try await page.type("Labs on Fridays", into: Labels.description)
    try await page.type("One day", into: Labels.lateWork)
    try await until { try await kept()[1] == "Labs on Fridays" }
    page.desk.place = .classSettings(id, tab: "students")
    try await until { try await kept() == ["Science", "Labs on Fridays", "One day"] }
  }

  @Test("D7: a blank first name is not saved")
  func aBlankNameIsRefused() async throws {
    let page = try await PageInWindow.settings(mac, "students")
    defer { page.close() }
    let model = ClassStudentsModel(page.desk, try page.classId)
    try await model.read()
    let row = try #require(model.rows.first)
    let box = ClassStudentsModel.Box(row: row.key, detail: .firstName)
    model.boxes.binding(to: box, saved: row.firstName).wrappedValue = ""
    await model.boxes.finish()
    #expect(model.boxes.text(in: box, saved: row.firstName) == row.firstName)
    #expect(try await rows(page).first == row)
  }

  @Test("C8 C10: Add Student adds one enrolled today, and Save and Add Another starts the next")
  func addsStudents() async throws {
    let page = try await PageInWindow.settings(mac, "students")
    defer { page.close() }
    let before = try await rows(page)
    try await page.shows(Labels.addStudent)
    try page.spoken.press(Labels.addStudent)
    for (first, last, button) in [("Zephyrine", "Quill", Labels.saveAndAdd), ("Barnaby", "Finch", Labels.save)] {
      try await page.type(first, into: "First name")
      try await page.type(last, into: "Last name")
      try page.spoken.press(button)
      try await until { try await rows(page).contains { $0.firstName == first && $0.lastName == last } }
    }
    #expect(try await rows(page).count == before.count + 2)
    let enrolled = try await page.desk.door.engine.value(
      Bool.self,
      """
      getStudents('\(try page.classId.rawValue)').filter(s => s.lastName === 'Quill' || s.lastName === 'Finch')
        .every(s => s.enrolledDate === courseToday('\(try page.classId.rawValue)'))
      """)
    #expect(enrolled == true)
  }

  @Test("Add Student: first names typed fast, each with Return, are saved whole", arguments: [0, 15, 60])
  func addsStudentsTypedFast(gap: Int) async throws {
    let page = try await PageInWindow.settings(mac, "students")
    defer { page.close() }
    let before = Set(try await rows(page).map(\.id))
    try await TypingTurn.take(page.spoken.window)
    try await page.shows(Labels.addStudent)
    try page.spoken.press(Labels.addStudent)
    try await until { page.box("First name") != nil && page.isIn("First name") }
    let names = ["Tamara", "Zephyrine", "Barnaby"]
    try await page.spoken.typeFast(names.map { $0 + "\r" }.joined(), every: gap)
    func added() async throws -> [String] {
      try await rows(page).filter { !before.contains($0.id) }.map(\.firstName).sorted()
    }
    try? await until { try await added().count == names.count }
    #expect(try await added() == names.sorted())
  }

  @Test("D9 D10 D11: ELL is ticked, a designation is added from the list, and × takes it off")
  func givesDesignations() async throws {
    let page = try await PageInWindow.settings(mac, "students")
    defer { page.close() }
    let row = try #require(try await rows(page).first { $0.designations.isEmpty && !$0.ell })
    let at = try #require(try await rows(page).firstIndex { $0.id == row.id })
    func now() async throws -> Door.StudentRow? { try await rows(page).first { $0.id == row.id } }
    let ell = "\(Labels.englishLearner), \(row.fullName)"
    try await until { page.spoken.canPress(ell) }
    try page.spoken.press(ell)
    try await until { try await now()?.ell == true }
    let codes = try await page.desk.door.readDesignations().filter { $0.code != "ELL" }
    let one = try #require(codes.first)
    let has = try await rows(page).prefix(at).filter { $0.designations.contains { $0.code == one.code } }.count
    try page.choose("\(one.code) \(one.name)", at: at - has)
    try await until { try await now()?.designations.map(\.code) == [one.code] }
    let off = "\(Labels.remove) \(one.code) \(one.name)"
    try await until { page.spoken.canPress(off) }
    #expect(try await now()?.designations.count == 1)
  }
}
