import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.StudentLabels

/// The Student page while its class opens, and when it can't.
@MainActor @Suite(.inTime)
struct StudentOpeningTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  // Another class is open: this one opens, archived or not. Its marks are the student's in that class, and a level set by
  // hand is saved there and nowhere else. The Dashboard then has the class before it.
  @Test(arguments: [false, true]) func theClassOpensArchivedOrNot(_ isArchived: Bool) async throws {
    let (desk, id) = try await beforeAnotherClass(isArchived)
    let page = PageInWindow(desk, showing: StudentPage(desk: desk, classId: other, studentId: id))
    defer { page.close() }
    try await page.shows(Labels.writeComments)
    #expect(try await desk.door.openClassId() == other)
    // Every mark is a 1 in that class, and what the page says is worked out from them.
    let (here, before) = (try await grade(desk, other, id), try await grade(desk, PageInWindow.studentClass, id))
    #expect(here != before && page.spoken.words.contains { $0.contains(here) })

    let model = StudentModel(desk, other)
    try await model.read(.init(student: id, tab: "", version: 0))
    func rows(_ classId: Door.ClassId) async throws -> [Rules.CompetencyRow] {
      try await desk.door.rules.readCompetenciesOpen(
        classId, studentId: id, sort: .map, open: [], uncovered: [], isWhole: true
      ).tab.groups.flatMap(\.rows)
    }
    let was = try await rows(PageInWindow.studentClass)
    let one = try #require(try await rows(other).first(where: \.canOpen))
    let open = try await desk.door.rules.readCompetenciesOpen(
      other, studentId: id, sort: .map, open: [one.id], uncovered: [], isWhole: true)
    model.openSetting(try #require(open.inside.first))
    model.visit.setting?.level = 4
    model.visit.setting?.reason = "Showed it in class"
    await model.saveLevel()
    let set = try #require(try await rows(other).first { $0.id == one.id })
    #expect(set.isOverridden && set.badge.level == 4)
    #expect(try await rows(PageInWindow.studentClass) == was)

    guard isArchived else { return }
    let dashboard = PageInWindow(desk, at: .page(.dashboard))
    defer { dashboard.close() }
    try await until { try await desk.door.openClassId() == PageInWindow.studentClass }
  }

  private func grade(_ desk: Desk, _ classId: Door.ClassId, _ id: Door.StudentId) async throws -> String {
    try await desk.door.readOverall(classId, studentId: id).grades.map(\.text).joined(separator: " ")
  }

  private let other = Door.ClassId(rawValue: "sci8b")

  /// Demo Mode's class is open, and `other` has the same students. The first of them is picked.
  private func beforeAnotherClass(_ isArchived: Bool = false) async throws -> (Desk, Door.StudentId) {
    let desk = try await PageInWindow.demoDesk(
      mac,
      setUp: """
        saveCourses({ ...COURSES, sci8b: { ...COURSES.sci8, id: 'sci8b', name: 'Block B', archived: \(isArchived) } }),
        saveStudents('sci8b', getStudents('sci8')), saveAssessments('sci8b', getAssessments('sci8')),
        saveLearningMap('sci8b', getLearningMap('sci8')),
        saveScores('sci8b', Object.fromEntries(Object.entries(getScores('sci8')).map(([id, all]) =>
          [id, all.map(one => ({ ...one, score: 1, mod: 0 }))])))
        """)
    let id = try await PageInWindow.students(desk)[0].id
    desk.place = .student(id)
    return (desk, id)
  }

  private func first(of one: OneClassChanged) throws -> Door.StudentId {
    Door.StudentId(rawValue: try #require(one.list("students").first?["enrollment_id"] as? String))
  }
}
