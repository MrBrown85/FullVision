import Foundation
import FullVisionKit
import Testing

@testable import TeacherApp
@testable import TeacherKit

/// The Students tab against the engine's own answers, for every student of the Demo Mode class in each grading style,
/// and the changes it makes (Return, Follow Up, Delete) kept in the data layer.
@MainActor
@Suite(.serialized)
struct StudentsTests {
  /// Demo Mode has no session to keep.
  struct NothingKept: SessionKeeper {
    func read() -> TeacherSession? { nil }
    func write(_ session: TeacherSession?) {}
  }

  /// What the engine's own functions answer for one student, asked apart from the Students module and with nothing
  /// worked out here: the same grade-math and phone-page functions, called by name.
  struct Truth: Decodable {
    let word: String
    let pills: [String]
    let levels: [String: Int]
    let work: [String: String]
    let sections: [String: String]
    let points: [String: [Double]]
  }

  static let truth = """
    (() => Object.fromEntries(getStudents('sci8').map(s => {
      const cid = 'sci8', badges = studentGradeBadges(cid, s.id);
      const cells = getAssignedAssessments(cid).map(a => [a, assessmentCellValue(cid, s.id, a)]);
      const sections = getSections(cid);
      return [s.id, {
        word: courseGradeMode(cid) === 'letter'
          ? studentGradeSummary(cid, s.id).text || '' : levelWord(cid, getOverallProficiency(cid, s.id)),
        pills: [badges.prof, badges.letter].filter(Boolean).map(b => b.text),
        levels: Object.fromEntries(cells.map(([a, c]) => [a.id, c.level || 0])),
        work: Object.fromEntries(cells.map(([a, c]) => [a.id, MStudentDetail.cellText(c, a)])),
        sections: Object.fromEntries(
          sections.map(x => [x.id, formatLevel(cid, getSectionProficiency(cid, s.id, x.id))])),
        points: Object.fromEntries(sections.map(x => [x.id, x.tags.flatMap(t => getTagScores(cid, s.id, t.id))
          .filter(e => e.score > 0).map(e => Number(e.score))])),
      }];
    })))()
    """

  func openDemo() async throws -> Teacher {
    let account = Account(keeper: NothingKept())
    let store = Store(url: FileManager.default.temporaryDirectory.appending(path: "\(UUID().uuidString)/store.sqlite"))!
    let teacher = Teacher(account: account, store: store)
    await teacher.startDemo()
    try #require(teacher.phase == .open)
    return teacher
  }

  /// The app opened the first time with no internet has no class to open: one opens once there are classes.
  @Test func classesThatArriveLaterOpenOne() async throws {
    let store = Store(url: FileManager.default.temporaryDirectory.appending(path: "\(UUID().uuidString)/store.sqlite"))!
    let teacher = Teacher(account: Account(), store: store)
    try await teacher.engine.start()
    #expect(teacher.classID == nil)
    _ = try await teacher.engine.call("FullVisionTeacher.startDemo()")
    await teacher.read()
    #expect(teacher.classID == "sci8")
  }

  @Test(arguments: ["proficiency", "letter", "both"])
  func everyStudentShowsTheEnginesAnswers(style: String) async throws {
    let teacher = try await openDemo()
    _ = try await teacher.engine.call("(updateCourse('sci8', { gradingSystem: '\(style)' }), clearProfCache())")
    let truth = try #require(try await teacher.engine.value([String: Truth].self, Self.truth))
    let model = StudentsModel()
    await model.read(teacher)
    let cards = try #require(model.list?.students)
    #expect(cards.count == truth.count)

    for card in cards {
      let want = try #require(truth[card.id])
      #expect((card.level?.word ?? "") == want.word, "\(card.name)")
      #expect(card.gradePills.map(\.text) == want.pills, "\(card.name)")
      // A Complete or Incomplete piece has no level of its own; every other piece shows the engine's.
      for piece in card.pieces where !["Complete", "Incomplete"].contains(piece.text) {
        #expect(piece.level == want.levels[piece.aid], "\(card.name) \(piece.title)")
      }

      let profile = try #require(await model.profile(teacher, card.id), "\(card.name)")
      #expect(!profile.work.isEmpty)
      for row in profile.work { #expect(row.text == want.work[row.aid], "\(card.name) \(row.title)") }
      for section in profile.competencies.flatMap(\.sections) {
        #expect(section.text == want.sections[section.id], "\(card.name) \(section.name)")
        // The sparkline draws the newest five of the section's own scores, unrounded.
        let all = try #require(want.points[section.id])
        #expect(section.recent.count == min(5, all.count), "\(card.name) \(section.name)")
        #expect(section.recent.allSatisfy { all.contains($0.score) }, "\(card.name) \(section.name)")
      }
    }
    teacher.account.signOutHere()
  }

  @Test func aReturnAFollowUpAndADeleteAreKept() async throws {
    let teacher = try await openDemo()
    let model = StudentsModel()
    await model.read(teacher)
    let card = try #require(model.list?.students.first { !$0.drafts.isEmpty })
    let draft = card.drafts[0]
    await model.returnGrades(teacher, aid: draft.aid, sid: card.id)
    await model.read(teacher)
    let after = try #require(model.list?.students.first { $0.id == card.id })
    #expect(!after.drafts.contains { $0.aid == draft.aid })

    let watched = try #require(await model.profile(teacher, card.id)?.observations.first)
    func observation() async -> StudentProfile.Observation? {
      await model.profile(teacher, card.id)?.observations.first { $0.id == watched.id }
    }
    await model.saveFollowUp(teacher, obID: watched.id, followUp: nil, kind: "called_home", text: "Spoke to Mum")
    let added = try #require(await observation()?.follow.items.last)
    #expect((added.kindLabel, added.text) == ("Called Home", "Spoke to Mum"))
    await model.saveFollowUp(teacher, obID: watched.id, followUp: added.id, kind: "resolved", text: "Sorted")
    let changed = try #require(await observation()?.follow.items.last)
    #expect((changed.kind, changed.text) == ("resolved", "Sorted"))
    await model.deleteFollowUp(teacher, obID: watched.id, followUp: added.id)
    #expect(await observation()?.follow.items.count == watched.follow.items.count)

    // Deleted then Undone: hidden while it waits, and still there after.
    model.deleteObservation(teacher, sid: card.id, id: watched.id)
    #expect(await observation() == nil)
    model.undoDelete(teacher, id: watched.id)
    #expect(await observation() != nil)

    // Deleted and the app leaves the screen: the delete is sent then, not six seconds later, and Undo has nothing to undo.
    model.deleteObservation(teacher, sid: card.id, id: watched.id)
    await model.flush(teacher)
    model.undoDelete(teacher, id: watched.id)
    #expect(await observation() == nil)
    teacher.account.signOutHere()
  }
}
