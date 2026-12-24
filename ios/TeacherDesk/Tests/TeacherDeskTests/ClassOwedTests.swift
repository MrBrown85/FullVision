import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.ClassSettingsLabels

/// What Class Settings keeps, read back from the class: a deleted category's work, the check on a student, a class list's
/// ticks, and a withdrawn student's records (docs/plans/class-settings-parity.md, E, G, T, U and W).
@MainActor
struct ClassOwedTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  private func grading() async throws -> GradingModel {
    let desk = try await PageInWindow.demoDesk(mac)
    let model = GradingModel(desk, try #require(desk.classId), SettingsTalk())
    try await model.read()
    return model
  }

  @Test("U19 U20: a category with work asks where it goes, and the work moves only on Save")
  func workMovesOnSave() async throws {
    let model = try await grading()
    let (door, id) = (model.desk.door, model.classId)
    func work(in category: Door.CategoryId) async throws -> Int {
      try await door.engine.value(
        Int.self, "getAssessments('\(id.rawValue)').filter(a => a.categoryId === '\(category.rawValue)').length") ?? -1
    }
    model.edit()
    try await until {
      try await model.read()
      return model.draft != nil && model.now?.categories.isEmpty == false
    }
    let row = try #require(model.now?.categories.first { $0.work > 0 && !$0.others.isEmpty })
    let to = try #require(row.others.first)
    let (gone, had) = (row.category.id, try await work(in: to.id))
    model.remove(row)
    try await until { model.moving != nil }
    #expect(model.moving?.says.contains("\(Int(row.work))") == true)
    model.moveAndDelete(gone, to: to.id)
    model.change { try await $0.splitWeights($1, at: 0, weight: 50) }
    await model.settled()
    try await model.read()
    #expect(try await [work(in: gone), work(in: to.id)] == [Int(row.work), had])
    // What the rest weigh is the teacher's to put right first.
    let left = try #require(model.draft?.categories)
    let each = (100 / Double(left.count)).rounded(.down)
    for (at, one) in left.enumerated() {
      model.set(one.id) { $0.weight = at == 0 ? 100 - each * Double(left.count - 1) : each }
    }
    try await model.read()
    #expect(model.now?.canSave == true)
    model.save()
    try await until { model.draft == nil || model.talk.asked != nil }
    await model.talk.asked?.yes()
    #expect(try await [work(in: gone), work(in: to.id)] == [0, had + Int(row.work)])
    #expect(try await door.rules.editPercent(id).saved.categories.contains { $0.id == gone } == false)
  }

  @Test("W7 W9: the check follows the markers being moved, and not a weight still being typed")
  func theCheckReadsTheDraft() async throws {
    let model = try await grading()
    try await model.desk.door.saveGradingStyle(model.classId, style: .letter)
    try await model.read()
    await model.readCheck()
    let before = try #require(model.check)
    #expect(before.was.isEmpty)
    model.edit()
    try await until { model.draft != nil }
    if let first = model.draft?.categories.first { model.set(first.id) { $0.weight = first.weight / 2 } }
    await model.settled()
    await model.readCheck()
    #expect(model.check?.checked == before.checked)
    model.type("3", "90")
    model.type("4", "100")
    await model.settled()
    await model.readCheck()
    #expect(model.check?.was.hasPrefix("Was ") == true && model.check?.overall != before.overall)
  }

  @Test(
    "G4 G20 G26: pronouns picked are saved, a tick stays when a column is read again, and Undo takes back only those added"
  )
  func aClassListKeepsItsTicks() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let id = try #require(desk.classId)
    let students = ClassStudentsModel(desk, id)
    try await students.read()
    let known = try #require(students.rows.first { !$0.number.isEmpty })
    let list = ClassListFile(desk, id)
    let file = Scratch.file("csv")
    try Data(
      """
      Student Number,First Name,Last Name,Gender,Usual Name
      \(known.number),Renamed,\(known.lastName),,
      99001,Zephyrine,Quill,F,Zeph
      99002,Barnaby,Finch,M,Barney
      """.utf8
    ).write(to: file)
    await list.take(file)
    let review = try #require(list.review)
    await review.read()
    let new = try #require(review.shown?.added.first { $0.firstName == "Zephyrine" })
    review.tick([try #require(review.shown?.added.first { $0.firstName == "Barnaby" }).key], false)
    review.fix(.init(line: new.line, what: .pronouns), "they/them")
    review.read(4, as: "")
    review.read(4, as: "preferred")
    try await until {
      review.shown?.added.map(\.isOn) == [true, false] && review.shown?.added.first?.preferred == "Zeph"
        && review.shown?.added.first?.pronouns == "they/them"
    }
    let done = try #require(await review.save())
    try await students.read()
    #expect(students.rows.first { $0.firstName == "Zephyrine" }?.pronouns == "they/them")
    #expect(!students.rows.contains { $0.firstName == "Barnaby" })
    await students.undoImport(done)
    #expect(!students.rows.contains { $0.firstName == "Zephyrine" })
    #expect(students.rows.first { $0.key == known.key }?.firstName == "Renamed")
  }

  @Test("E10 E11: a withdrawn student's file has their own scores and observations, points over their total")
  func recordsOfTheOneWhoLeft() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let id = try #require(desk.classId)
    let model = ClassStudentsModel(desk, id)
    try await model.read()
    let row = try #require(model.rows.first)
    let scores = try await desk.door.engine.value(
      Int.self, "(getScores('\(id.rawValue)')['\(row.id.rawValue)'] || []).length")
    model.withdraw(row)
    try await until {
      try await model.read()
      return !model.withdrawn.isEmpty
    }
    let file = try #require(try await desk.door.withdrawnRecords(id, studentId: row.id))
    let lines = file.text.replacing("\"", with: "").split(whereSeparator: \.isNewline)
    #expect(
      lines.contains("Record,Date,Assessment,Competency or Criterion,Score,Status or Type,Comment or Text"))
    #expect(lines.count { $0.hasPrefix("Score,") } == scores)
    #expect(file.text.firstMatch(of: /\d+ \/ \d+/) != nil && file.text.contains("Observation"))
  }

  @Test("A9 S21: Class Settings counts the year so far, though a report showed one term")
  func countsTheYear() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let id = try #require(desk.classId)
    try await desk.door.showTerm(id, term: 1)
    #expect(try await desk.door.readTermShown(id) == 1)
    let page = PageInWindow(desk, at: .classSettings(id, tab: "grading"))
    defer { page.close() }
    try await until { try await desk.door.readTermShown(id) == nil }
  }

  @Test("T4 T5: counting each course equally is saved only on yes, and moves no course %")
  func coursesEqually() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let classId = try #require(desk.classId)
    let model = GradingModel(desk, classId, SettingsTalk())
    try await model.read()
    let competencies = CompetenciesModel(desk, classId, SettingsTalk())
    try await competencies.read()
    competencies.addSubject()
    try await until { competencies.now?.map.subjects.count == 2 }
    let map = try #require(competencies.now?.map)
    let moved = map.competencies.prefix(1).map(\.id)
    await competencies.does(CompetenciesModel.act(.course, moved, subject: map.subjects.last?.id))
    await competencies.talk.asked?.yes()
    try await until {
      try await model.read()
      return model.now?.tab.courses.count == 2
    }
    let was = try #require(model.now?.tab.areCoursesEqual)
    let marks = "JSON.stringify([getScores('\(classId.rawValue)'), getCategories('\(classId.rawValue)')])"
    let kept = try await desk.door.engine.value(String.self, marks)
    await model.choose(Door.SetupChange(method: nil, newer: nil, recent: nil, areCoursesEqual: !was))
    if let asked = model.talk.asked {
      try await model.read()
      #expect(model.now?.tab.areCoursesEqual == was)
      await asked.yes()
    }
    try await model.read()
    #expect(model.now?.tab.areCoursesEqual == !was)
    #expect(try await desk.door.engine.value(String.self, marks) == kept)
  }
}
