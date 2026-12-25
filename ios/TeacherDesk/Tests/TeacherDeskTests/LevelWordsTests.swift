import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// What a level means is said in the competency's own words: on the student's page, and in a rubric made from it, whose
/// words the student reads.
@MainActor @Suite(.inTime)
struct LevelWordsTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  private static let general = "understanding of the concepts and competencies relevant"

  @Test func aStudentsCompetencyHasItsOwnWords() async throws {
    let page = try await PageInWindow.student(mac)
    defer { page.close() }
    let (id, rules) = (try await page.studentShown().student.id, page.desk.door.rules)
    let cid = PageInWindow.studentClass
    let all = try await rules.readCompetenciesOpen(
      cid, studentId: id, sort: .map, open: [], uncovered: [], isWhole: true
    ).tab.groups.flatMap(\.rows)
    let row = try #require(all.first { $0.name == "Sustained Inquiry" })
    try #require(row.badge.level > 0)
    try await page.open(studentTab: "Competencies")
    var name: String?
    try await until {
      name = page.spoken.words.first { $0.hasPrefix(row.name) && $0.contains(" scores") }
      return name != nil
    }
    try page.spoken.press(try #require(name))
    try await until { page.spoken.words.contains { $0.contains("curiosity") } }
    #expect(!page.spoken.words.contains { $0.contains(Self.general) })
  }

  @Test func aRubricMadeFromACompetencyKeepsItsOwnWords() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let (classId, rules) = (try #require(desk.classId), desk.door.rules)
    // As soon as the form's window is there: nothing has been waited for.
    _ = try #require(try await rules.newRubricOpened(classId, style: .standard, guide: nil))
    let groups = try await rules.rubricTagGroups(true, row: "new", search: "Sustained")
    let one = try #require(groups.flatMap(\.tags).first)
    _ = try await rules.rubricWindowDid(.fromCompetency(one.id))
    _ = try await rules.rubricWindowDid(.name("Lab Rubric"))
    #expect(await Talking(desk).follow { try await $0.formWindowSaved() } == "saved")
    let kept = try #require(
      try await desk.door.engine.call(
        "JSON.stringify(getRubrics('\(classId.rawValue)').find(one => one.name === 'Lab Rubric'))"))
    #expect(kept.contains("curiosity"))
    #expect(!kept.contains(Self.general))
  }
}
