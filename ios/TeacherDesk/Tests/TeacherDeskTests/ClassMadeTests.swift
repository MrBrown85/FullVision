import Foundation
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Class Settings on the Mac: a class made, copied, archived, saved to a file and brought back, and a reflection built
/// (docs/plans/class-settings-parity.md).
@MainActor
struct ClassMadeTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  private func classes(_ desk: Desk) async throws -> [Rules.ClassRow] { try await desk.door.rules.readClassRows() }

  @Test("New Class is kept half made, and Create Class makes it with its courses' competencies")
  func makesAClass() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    try await desk.door.loadCurriculum()
    let model = NewClassModel(desk, SettingsTalk())
    try await model.read()
    #expect(model.now?.isBegun == false)
    model.change { try await $0.pickGrade($1, grade: "8") }
    await model.settled()
    let found = try await desk.door.rules.readCoursesNow("8", find: "", picked: [])
    let course = try #require(found.groups.first?.courses.first)
    var draft = try #require(model.draft)
    draft.courses = [course.key]
    draft.step = 2
    model.set(draft)
    try await model.read()
    #expect(model.now?.name == course.name && model.now?.canCreate == true)
    try await until { try await desk.door.rules.openNewClass().courses == [course.key] }
    let before = try await classes(desk).count
    await model.create()
    guard case .classSettings(let made, "students") = desk.place else {
      Issue.record("It didn't open the class: \(desk.place)")
      return
    }
    #expect(try await classes(desk).count == before + 1 && desk.classId == made)
    #expect(try await desk.door.rules.readMapNow(made).map.competencies.isEmpty == false)
    #expect(try await desk.door.rules.openNewClass().courses.isEmpty)
  }

  @Test("A teacher with no classes makes the first one here, and Cancel goes back to being told there are none")
  func makesTheFirstClass() async throws {
    mac.server.answer("list_teacher_courses", [Any]())
    let desk = try await mac.signedIn()
    let page = SpokenWindow(DeskWindow(desk: desk))
    defer { page.close() }
    try await until { page.canPress("Create a Class") }
    try page.press("Create a Class")
    try await until { page.words.contains(Rules.ClassSettingsLabels.whatDoYouTeach) }
    try page.press("Cancel")
    try await until { page.canPress("Create a Class") }
  }

  @Test("New Class shows its courses in Class Settings' place")
  func showsNewClass() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let page = PageInWindow(desk, at: .classSettings(try #require(desk.classId), tab: ClassSettingsList.new))
    defer { page.close() }
    try await page.shows(Rules.ClassSettingsLabels.whatDoYouTeach)
    try await page.shows(Rules.ClassSettingsLabels.yourClass)
    try await page.shows("Grade 8")
  }

  @Test("K1 A6: with no classes the first screen makes one, on its Students tab, and links to the guide")
  func theFirstClass() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let door = desk.door
    try await door.loadCurriculum()
    for row in try await classes(desk) {
      _ = try await door.setArchived(row.details.id, archived: true)
      #expect(try await door.deleteClass(row.details.id))
    }
    try await until { desk.classId == nil }
    let page = PageInWindow(desk, at: .page(.dashboard))
    defer { page.close() }
    try await page.shows("No Classes Yet")
    #expect(!page.has("Open Demo Mode"))
    try page.spoken.press("Getting Started Guide")
    try await until { page.opened == ["https://fullvision.ca/help/create-a-class"] }
    try page.spoken.press("Create a Class")
    typealias Labels = Rules.ClassSettingsLabels
    try await page.shows(Labels.whatDoYouTeach)
    try page.spoken.press(Labels.makeYourOwn)
    try await page.shows(Labels.enterName)
    var draft = try await door.rules.openNewClass()
    try await until {
      draft = try await door.rules.openNewClass()
      return draft.step == 2
    }
    let model = NewClassModel(desk, SettingsTalk())
    try await model.read()
    model.change { try await $0.nameNewClass($1, name: "Band") }
    await model.create()
    let made = try #require(desk.classId)
    #expect(desk.place == .classSettings(made, tab: "students"))
    #expect(try await door.readClassDetails(made)?.name == "Band")
    try await page.shows(Labels.addStudent)
  }

  @Test("P5 P7 P10 P12: a copy has no students and its page off, and archiving keeps a class's students")
  func copiesAndArchives() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let (door, id) = (desk.door, try #require(desk.classId))
    let answer = try await door.duplicateClass(id, block: "")
    let copy = try #require(answer.classId)
    let made = try #require(try await door.readClassDetails(copy))
    let own = try #require(try await door.readClassDetails(id))
    #expect(made.name == "\(own.name) (Copy)" && made.students == 0)
    #expect(
      try await door.rules.readStudentPageTab(copy, cards: nil, filter: .all, opened: nil, named: []).switches.isOn
        == false)
    #expect(try await door.setArchived(id, archived: true))
    let archived = try #require(try await door.readClassDetails(id))
    #expect(archived.archived && archived.students == own.students)
    #expect(try await door.setArchived(id, archived: false))
    #expect(try await door.readClassDetails(id)?.archived == false)
  }

  @Test("A backup comes back as a new class with its students, and the first is not changed")
  func restoresABackup() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let (door, id) = (desk.door, try #require(desk.classId))
    let file = try #require(try await door.classBackup(id))
    #expect(try await door.rules.lookAtBackup("not one").read.problem != nil)
    let shown = try await door.rules.lookAtBackup(file.text)
    let own = try #require(try await door.readClassDetails(id))
    #expect(shown.read.problem == nil && shown.read.students == own.students)
    let restored = try await door.rules.restoreBackup(file.text, typed: "Again")
    let back = try #require(restored.classId)
    #expect(try await door.readClassDetails(back)?.students == own.students && back != id)
    #expect(try await door.readClassDetails(id) == own)
  }

  @Test("A reflection is kept half built, isn't saved while something is wrong, and Undo brings a question back")
  func buildsAReflection() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let (rules, id) = (desk.door.rules, try #require(desk.classId))
    var isClosed = false
    let model = BuilderModel(desk, id, SettingsTalk(), try await rules.openBuilder(id, id: "")) { isClosed = true }
    await model.save(on: false)
    #expect(!isClosed && model.now?.title.isEmpty == false)
    model.draft.title = "How It Went"
    await model.press(.add, 1, kind: .text)
    model.draft.cards[0].words = "Pick one"
    model.draft.cards[0].choices = ["Yes", "No"]
    model.draft.cards[1].words = "Say why"
    try await model.read()
    #expect(try await rules.halfBuilt(id)?.title == "How It Went")
    await model.press(.remove, 1)
    #expect(model.draft.cards.count == 1)
    model.undo()
    #expect(model.draft.cards.map(\.words) == ["Pick one", "Say why"])
    await model.save(on: false)
    #expect(isClosed)
    try await until {
      try await rules.readReflectTab(id, grade: nil)?.cards.contains { $0.title == "How It Went" && !$0.isOn } == true
    }
  }
}
