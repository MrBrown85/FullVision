import Foundation
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// What each delete in Class Settings on the Mac takes, and what it leaves: Cancel takes nothing. Everything else of the
/// class, and all of a second one made from its backup, is compared before and after. The rules' own are proved in
/// tests/class-settings-deletes.test.js.
@MainActor
struct ClassDeletesTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  /// The sample class, and another with all the same records.
  private func twoClasses() async throws -> (desk: Desk, others: [Door.ClassId]) {
    let desk = try await PageInWindow.demoDesk(mac)
    let id = try #require(desk.classId)
    let file = try #require(try await desk.door.classBackup(id))
    let other = try #require(try await desk.door.rules.restoreBackup(file.text, typed: "The Other").classId)
    return (desk, [id, other])
  }

  /// All a backup holds of a class, less what is of one student.
  private func all(_ desk: Desk, _ id: Door.ClassId, without student: Door.StudentId? = nil) async throws -> NSObject {
    let file = try #require(try await desk.door.classBackup(id))
    var held = try #require(try JSONSerialization.jsonObject(with: Data(file.text.utf8)) as? [String: Any])
    held["savedAt"] = nil
    guard let who = student?.rawValue else { return held as NSDictionary }
    func less(_ value: Any) -> Any {
      if let many = value as? [String: Any] {
        return many.filter { !$0.key.hasPrefix(who) }.mapValues(less)
      }
      if let list = value as? [Any] {
        return list.filter {
          let row = $0 as? [String: Any]
          return $0 as? String != who && row?["id"] as? String != who && row?["studentId"] as? String != who
        }.map(less)
      }
      return value
    }
    return try #require(less(held) as? NSDictionary)
  }

  private func scores(_ desk: Desk, _ id: Door.ClassId) async throws -> String {
    try #require(try await desk.door.engine.call("JSON.stringify(getScores('\(id.rawValue)'))") as? String)
  }

  @Test("P15 P16 P18: Delete Class takes an archived class once it is answered, and no other")
  func deletesAClass() async throws {
    let (desk, both) = try await twoClasses()
    let (own, going) = (both[0], both[1])
    let kept = try await all(desk, own)
    // One in use is never deleted.
    #expect(try await desk.door.deleteClass(going) == false)
    #expect(try await desk.door.setArchived(going, archived: true))
    let talk = SettingsTalk()
    await ClassActionsMenu(desk: desk, classId: going, talk: talk).delete()
    let asked = try #require(talk.asked)
    #expect(asked.isDanger && asked.asks.words.first?.contains("The Other") == true)
    // Cancel.
    talk.asked = nil
    #expect(try await desk.door.readClassDetails(going) != nil)
    await asked.yes()
    #expect(try await desk.door.readClassDetails(going) == nil && talk.told == nil)
    #expect(try await all(desk, own) == kept)
  }

  @Test("E7 E8: Delete Permanently takes one withdrawn student's records in this class, and nobody else's")
  func deletesAStudent() async throws {
    let (desk, both) = try await twoClasses()
    let (own, other) = (both[0], both[1])
    let model = ClassStudentsModel(desk, own)
    try await model.read()
    let row = try #require(model.shown?.rows.first)
    // Only the withdrawn.
    #expect(await model.askToDelete(row.id) == nil)
    #expect(try await desk.door.deleteStudent(own, studentId: row.id) == false)
    model.withdraw(row)
    try await until {
      try await model.read()
      return model.withdrawn.count == 1
    }
    let (kept, elsewhere) = (try await all(desk, own, without: row.id), try await all(desk, other))
    let asks = try #require(await model.askToDelete(row.id))
    #expect(asks.title.contains(row.fullName))
    // Asked, and not answered: they can still come back.
    try await model.read()
    #expect(model.withdrawn.count == 1)
    model.deleteForGood(row.id)
    try await until { model.withdrawn.isEmpty }
    #expect(try await desk.door.withdrawnRecords(own, studentId: row.id) == nil)
    #expect(try await !scores(desk, own).contains("\"\(row.id.rawValue)\""))
    #expect(try await all(desk, own, without: row.id) == kept)
    #expect(try await all(desk, other) == elsewhere)
  }

  @Test("Y17: Delete Subject asks, takes its competencies out and keeps every score; an empty one goes at once")
  func deletesASubject() async throws {
    let (desk, both) = try await twoClasses()
    let (own, other) = (both[0], both[1])
    let model = CompetenciesModel(desk, own, SettingsTalk())
    try await model.read()
    let map = try #require(model.now?.map)
    let subject = try #require(map.subjects.first)
    let (kept, elsewhere) = (try await scores(desk, own), try await all(desk, other))
    await model.dropping(subject.id)
    let asked = try #require(model.talk.asked)
    #expect(asked.isDanger && asked.asks.words.first?.contains(subject.name) == true)
    // Cancel.
    model.talk.asked = nil
    try await model.read()
    #expect(model.now?.map == map)
    await asked.yes()
    #expect(model.now?.map.competencies.contains { $0.subject == subject.id } == false)
    #expect(model.now?.map.subjects.contains { $0.id == subject.id && !$0.isGone } == false)
    #expect(try await scores(desk, own) == kept)
    #expect(try await all(desk, other) == elsewhere)

    model.talk.asked = nil
    model.addSubject()
    try await until { model.fresh != nil }
    guard case .subject(let empty)? = model.fresh else { return }
    await model.dropping(empty)
    #expect(model.talk.asked == nil && model.now?.map.subjects.contains { $0.id == empty } == false)
  }

  // It asks nothing, as on the web: those added are only withdrawn, and Re-enrol brings one back.
  @Test("G25: Undo This Import withdraws those it added, but one with work stays, and no one else moves")
  func undoesAnImport() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let id = try #require(desk.classId)
    let model = ClassStudentsModel(desk, id)
    try await model.read()
    let before = try #require(model.shown?.rows.map(\.id))
    let file = URL.temporaryDirectory.appending(path: "\(UUID().uuidString).csv")
    try Data("Student Number,First Name,Last Name\n99001,Zephyrine,Quill\n99002,Barnaby,Finch\n".utf8).write(to: file)
    let list = ClassListFile(desk, id)
    await list.take(file)
    let review = try #require(list.review)
    await review.read()
    let done = try #require(await review.save())
    model.imported = done
    try await model.read()
    let stays = try #require(model.shown?.rows.first { $0.firstName == "Zephyrine" }).id
    let work = try #require(try await desk.door.engine.call("getAssessments('\(id.rawValue)')[0].id") as? String)
    let cell = Door.Cell(classId: id, studentId: stays, assessmentId: Door.AssessmentId(rawValue: work))
    _ = try await desk.door.engine.call(
      "upsertScore('\(id.rawValue)', '\(stays.rawValue)', '\(cell.assessmentId.rawValue)', getSections('\(id.rawValue)')[0].tags[0].id, 3)"
    )
    await model.undoImport(done)
    let left = try #require(model.shown?.rows.map(\.id))
    #expect(Set(left) == Set(before + [stays]))
    #expect(model.withdrawn.map(\.student.name) == ["Barnaby Finch"])
    #expect(model.undone?.contains("Zephyrine Quill") == true)
  }

  @Test("L19: Delete takes a reflection nobody has answered once it is answered, and never one with answers")
  func deletesAReflection() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let id = try #require(desk.classId)
    let rules = desk.door.rules
    let model = ReflectModel(desk, id, SettingsTalk())
    try await desk.door.askForReflections(id)
    // New Reflection is offered once the class's own are read.
    try await until {
      try await model.read()
      return model.now?.cards.contains { $0.isOwn && $0.hasAnswers } == true
    }
    var draft = try await rules.openBuilder(id, id: "")
    draft.title = "Going"
    draft.cards[0].words = "Pick one"
    draft.cards[0].choices = ["Yes", "No"]
    #expect(try await rules.saveReflection(id, draft: draft, isOn: false))
    try await until {
      try await model.read()
      return model.now?.cards.contains { $0.title == "Going" } == true
    }
    let all = try #require(model.now?.cards)
    let going = try #require(all.first { $0.title == "Going" })
    let answered = try #require(all.first { $0.isOwn && $0.hasAnswers })
    await model.delete(answered)
    #expect(model.talk.asked == nil && model.said[answered.key] == Rules.ClassSettingsReflectLabels.answeredNoDelete)
    await model.delete(going)
    let asked = try #require(model.talk.asked)
    // Cancel.
    model.talk.asked = nil
    try await model.read()
    #expect(model.now?.cards == all)
    await asked.yes()
    try await until {
      try await model.read()
      return model.now?.cards == all.filter { $0.key != going.key }
    }
  }
}
