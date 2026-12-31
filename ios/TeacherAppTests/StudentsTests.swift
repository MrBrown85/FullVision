import Foundation
import FullVisionKit
import Testing

@testable import TeacherApp
@testable import TeacherKit

/// The Students tab against the door's own answers, for every student of the Demo Mode class in each grading style,
/// and the changes it makes (Return, Follow Up, Delete) kept in the data layer.
@MainActor
@Suite(.serialized, .noInternet)
struct StudentsTests {
  /// What the door answers for one student, asked apart from the phone's page rules.
  struct Truth: Decodable {
    let word: String
    let pills: [String]
    let levels: [String: Int]
    let work: [String: String]
  }

  static func truth(_ style: Door.GradingStyle) -> String {
    """
    (() => {
      const door = FullVisionDoor, cid = 'sci8';
      const names = '\(style.rawValue)' === 'letter' ? null : ['', 'Emerging', 'Developing', 'Proficient', 'Extending'];
      const works = door.readAssessments(cid);
      const totals = Object.fromEntries(works.map(({ id, outOf }) => [id, outOf]));
      const work = works.map(({ id }) => id);
      return Object.fromEntries(door.readStudents(cid, 'lastName').map(({ id }) => {
        const { grades } = door.readOverall(cid, id);
        const cells = work.map(one => [one, door.readCellShown(cid, id, one)]);
        // The profile says points in full, "65/80 · 81%", where the cell says "65".
        const inFull = (one, { kind, text, outOf }) => {
          if (kind !== 'points') return text;
          const most = outOf ?? totals[one] ?? 100;
          const percent = Math.round(+(100 * text / most).toPrecision(12)); // a half goes up
          return `${formatPoints(+text)}/${formatPoints(most)} · ${percent}%`;
        };
        return [id, {
          word: names ? names[grades[0]?.level ?? 0] : door.readGrade(cid, id).text,
          pills: grades.map(({ text }) => text),
          levels: Object.fromEntries(cells.map(([one, { level }]) => [one, level])),
          work: Object.fromEntries(cells.map(([one, cell]) => [one, inFull(one, cell)])),
        }];
      }));
    })()
    """
  }

  func openDemo() async throws -> Teacher {
    let account = Account.nobody()
    let store = Store(url: FileManager.default.temporaryDirectory.appending(path: "\(UUID().uuidString)/store.sqlite"))!
    let teacher = Teacher(account: account, store: store)
    await teacher.startDemo()
    try #require(teacher.phase == .open)
    return teacher
  }

  /// The app opened the first time with no internet has no class to open: one opens once there are classes.
  @Test func classesThatArriveLaterOpenOne() async throws {
    let store = Store(url: FileManager.default.temporaryDirectory.appending(path: "\(UUID().uuidString)/store.sqlite"))!
    let teacher = Teacher(account: .nobody(), store: store)
    #expect(teacher.classID == nil)
    try await teacher.engine.beginDemo()
    await teacher.read()
    #expect(teacher.classID == "sci8")
  }

  @Test(arguments: ["proficiency", "letter", "both"])
  func everyStudentShowsTheDoorsAnswers(style: String) async throws {
    let teacher = try await openDemo()
    let science = Door.ClassId(rawValue: "sci8")
    let grading = try #require(Door.GradingStyle(rawValue: style))
    try await teacher.door.saveGradingStyle(science, style: grading)
    let truth = try #require(try await teacher.engine.value([String: Truth].self, Self.truth(grading)))
    let model = StudentsModel()
    await model.read(teacher)
    let cards = try #require(model.list?.cards)
    #expect(cards.count == truth.count)

    for card in cards {
      let want = try #require(truth[card.id.rawValue])
      #expect((card.standing?.word ?? "") == want.word, "\(card.name)")
      #expect(card.grades.map(\.text) == want.pills, "\(card.name)")
      // A Complete or Incomplete piece has no level of its own; every other piece shows the engine's.
      for piece in card.results where !["Complete", "Incomplete"].contains(piece.text) {
        #expect(Int(piece.level) == want.levels[piece.id.rawValue], "\(card.name) \(piece.title)")
      }

      let profile = try #require(await model.profile(teacher, card.id)?.student, "\(card.name)")
      #expect(!profile.work.isEmpty)
      for row in profile.work { #expect(row.score == want.work[row.id.rawValue], "\(card.name) \(row.title)") }
      // The Competencies tab's own rules say each competency their way (features/student/mac).
      let shown = profile.folders.flatMap(\.competencies)
      #expect(!shown.isEmpty)
      let mac = try await teacher.door.rules.readCompetenciesOpen(
        science, studentId: card.id, sort: .map, open: shown.map(\.id), uncovered: [], isWhole: true)
      for section in shown {
        let same = try #require(mac.tab.groups.flatMap(\.rows).first { $0.id == section.id }, "\(section.name)")
        // Their badge says the level's name too: "2.5 Proficient".
        let badge = [section.text, same.word].filter { !$0.isEmpty }.joined(separator: " ")
        #expect(badge == same.badge.text, "\(card.name) \(section.name)")
        // The sparkline draws the newest five of the section's own scores.
        let all = mac.inside.first { $0.id == section.id }?.evidence.filter { !$0.isNote }.map(\.score) ?? []
        #expect(section.scores.map(\.score) == all.prefix(5).reversed(), "\(card.name) \(section.name)")
      }
    }
    teacher.account.signOutHere()
  }

  @Test func aReturnAFollowUpAndADeleteAreKept() async throws {
    let teacher = try await openDemo()
    let model = StudentsModel()
    await model.read(teacher)
    let card = try #require(model.list?.cards.first { !$0.drafts.isEmpty })
    let draft = card.drafts[0]
    await model.returnGrades(teacher, draft.id, for: card.id)
    await model.read(teacher)
    let after = try #require(model.list?.cards.first { $0.id == card.id })
    #expect(!after.drafts.contains { $0.id == draft.id })

    let watched = try #require(await model.profile(teacher, card.id)?.seen.notes.first?.card)
    func note() async -> Rules.NoteCard? {
      await model.profile(teacher, card.id)?.seen.notes.map(\.card).first { $0.id == watched.id }
    }
    await model.saveFollowUp(teacher, on: watched, id: nil, kind: .calledHome, text: "Spoke to Mum")
    let added = try #require(await note()?.followUps.list.last)
    #expect((added.name, added.text) == ("Called Home", "Spoke to Mum"))
    await model.saveFollowUp(teacher, on: watched, id: added.id, kind: .resolved, text: "Sorted")
    let changed = try #require(await note()?.followUps.list.last)
    #expect((changed.kind, changed.text) == (.resolved, "Sorted"))
    await model.deleteFollowUp(teacher, on: watched, id: added.id)
    #expect(await note()?.followUps.list.count == watched.followUps.list.count)

    // Deleted then Undone: off the Profile while it waits, and there again after.
    await model.undo.delete(watched, teacher)
    #expect(await note() == nil)
    await model.undo.undo(teacher)
    #expect(await note() != nil)

    // Deleted and the app leaves the screen: it stands from then, not six seconds later, and Undo has nothing to undo.
    await model.undo.delete(watched, teacher)
    await model.undo.end(teacher)
    await model.undo.undo(teacher)
    #expect(await note() == nil)
    teacher.account.signOutHere()
  }
}
