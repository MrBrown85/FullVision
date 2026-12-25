import AppKit
import SwiftUI
import Testing

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.StudentLabels

/// A newer copy comes from another device while a box is open: what is being typed stays, and a box saved with nothing
/// changed in it puts nothing old over the newer one (docs/plans/student-parity.md, W and P).
@MainActor
struct StudentNewerCopyTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  private static let sci8 = Door.ClassId(rawValue: "sci8")

  /// The Goals of the Learner Profile, read again as the class changes.
  private struct Goals: View {
    let model: StudentModel
    @State private var goals: Rules.GoalsShown?

    var body: some View {
      ScrollView { if let goals { GoalsPart(goals: goals, model: model) } }
        .task(id: model.desk.version) { goals = try? await StudentNewerCopyTests.goals(model) }
    }
  }

  private static func goals(_ model: StudentModel) async throws -> Rules.GoalsShown {
    try await model.desk.door.rules.readProfileTab(
      sci8, studentId: try #require(model.student?.id),
      asked: .init(
        shortName: model.name, term: nil, filter: .all, isNoteShown: false,
        sent: Door.SentLoads(work: .here, feedback: .here, answers: .here))
    ).goals
  }

  private func model() async throws -> StudentModel {
    let desk = try await PageInWindow.demoDesk(mac)
    let student = try await desk.door.readStudents(Self.sci8, order: .lastName)[0]
    desk.place = .student(student.id)
    let model = StudentModel(desk, Self.sci8)
    try await model.read(.init(student: student.id, tab: model.tab, version: desk.version))
    try #require(model.student?.id == student.id)
    return model
  }

  /// As a save on another device arrives: straight into the class, past the page.
  private func arrives(_ model: StudentModel, goal: String, for id: Door.CompetencyId) async throws {
    let student = try #require(model.student?.id)
    _ = try await model.desk.door.rules.goalSaved(Self.sci8, studentId: student, id: id, typed: goal)
  }

  // W5 W6: saved unchanged, a goal's box only closes, and the newer goal stays.
  @Test func aGoalOnlyLookedAtLeavesTheNewerOne() async throws {
    let model = try await model()
    let card = try #require(try await Self.goals(model).cards.first)
    try await arrives(model, goal: "Old goal", for: card.id)
    let page = PageInWindow(model.desk, showing: Goals(model: model))
    defer { page.close() }
    let edit = "\(Labels.edit) \(Labels.goal): \(card.name)"
    try await page.shows(edit)
    try page.spoken.press(edit)
    try await until { model.visit.typing[.goal(card.id)] != nil }
    try await arrives(model, goal: "Newer goal", for: card.id)
    try page.spoken.press(Labels.save)
    try await until { model.visit.typing[.goal(card.id)] == nil }
    try await Task.sleep(for: .milliseconds(300))
    #expect(try await Self.goals(model).cards.first { $0.id == card.id }?.goal == "Newer goal")
  }

  // W5 X7: a reflection the same.
  @Test func aReflectionOnlyLookedAtLeavesTheNewerOne() async throws {
    let model = try await model()
    let student = try #require(model.student?.id)
    let card = try #require(try await Self.goals(model).cards.first)
    func arrives(_ words: String, _ confidence: Double) async throws {
      _ = try await model.desk.door.rules.reflectionSaved(
        Self.sci8, studentId: student, id: card.id, words: words, confidence: confidence)
    }
    try await arrives("Old words", 1)
    let page = PageInWindow(model.desk, showing: Goals(model: model))
    defer { page.close() }
    let edit = "\(Labels.edit) \(Labels.reflections): \(card.name)"
    try await page.shows(edit)
    try page.spoken.press(edit)
    try await until { model.visit.typing[.reflection(card.id)] != nil }
    try await arrives("Newer words", 4)
    try page.spoken.press(Labels.save)
    try await until { model.visit.typing[.reflection(card.id)] == nil }
    try await Task.sleep(for: .milliseconds(300))
    let now = try await Self.goals(model).cards.first { $0.id == card.id }
    #expect(now?.words == "Newer words" && now?.confidence == 4)
  }

  // W4 W6: the first goal for a competency is being typed as one arrives. Its box stays where it is, with its words.
  @Test func aGoalBeingTypedStaysAsOneArrives() async throws {
    let model = try await model()
    let card = try #require(try await Self.goals(model).rest.first)
    model.visit.isRestOpen = true
    let page = PageInWindow(model.desk, showing: Goals(model: model))
    defer { page.close() }
    let new = "\(Labels.newGoal): \(card.name)"
    try await page.shows(new)
    try page.spoken.press(new)
    var box: NSTextField?
    try await until {
      box = page.spoken.window.contentView?.all(NSTextField.self).first(where: \.isEditable)
      return box != nil
    }
    try await TypingTurn.take(page.spoken.window)
    page.spoken.window.makeFirstResponder(box)
    let editor = try #require(box?.currentEditor() as? NSTextView)
    editor.insertText("Mine, half typed", replacementRange: editor.selectedRange())
    try await until { model.visit.typing[.goal(card.id)]?.text == "Mine, half typed" }
    try await arrives(model, goal: "From the phone", for: card.id)
    try await page.shows("Mine, half typed")
    try await Task.sleep(for: .milliseconds(500))
    // The same box, with the keyboard still in it.
    #expect(box?.window != nil && box?.currentEditor() === page.spoken.window.firstResponder)
    try page.spoken.press(Labels.save)
    try await until { try await Self.goals(model).set.first { $0.id == card.id }?.goal == "Mine, half typed" }
  }

  // P1 P6: Edit Override opened and saved unchanged leaves the newer level and reason.
  @Test func aLevelOnlyLookedAtLeavesTheNewerOne() async throws {
    let model = try await model()
    let student = try #require(model.student?.id)
    func inside(_ at: Door.CompetencyId? = nil) async throws -> Rules.OpenCompetency {
      let open = try await model.desk.door.rules.readCompetenciesOpen(
        Self.sci8, studentId: student, sort: .map, open: at.map { [$0] } ?? [], uncovered: [], isWhole: true)
      guard at == nil else { return try #require(open.inside.first) }
      return try await inside(try #require(open.tab.groups.flatMap(\.rows).first(where: \.canOpen)).id)
    }
    let id = try await inside().id
    _ = try await model.desk.door.rules.levelSaved(
      Self.sci8, studentId: student, id: id, level: 1, reason: "Old reason")
    model.openSetting(try await inside(id))
    _ = try await model.desk.door.rules.levelSaved(
      Self.sci8, studentId: student, id: id, level: 3, reason: "Newer reason")
    await model.saveLevel()
    #expect(model.visit.setting == nil)
    let set = try await inside(id).byHand.set
    #expect(set?.level == 3 && set?.reason == "Newer reason")
  }

  // Z4: Edit Student saves only what was changed in it.
  @Test func editStudentLeavesANewerNumberAlone() async throws {
    let model = try await model()
    let student = try #require(model.student?.id)
    let start = try #require(try await model.desk.door.rules.readEditStudent(Self.sci8, studentId: student))
    let edited = StudentEdited(student, start, name: model.name)
    var newer = start.details
    newer.number = "990077"
    _ = try await model.desk.door.rules.detailsSaved(Self.sci8, studentId: student, typed: newer, from: start.details)
    edited.typed.preferred = "Kiwi"
    await edited.save(Self.sci8, model.desk)
    #expect(edited.isDone)
    let now = try await model.desk.door.rules.readEditStudent(Self.sci8, studentId: student)?.details
    #expect(now?.number == "990077" && now?.preferred == "Kiwi")
  }

  // A follow-up on a note, opened and saved unchanged, leaves the newer one.
  @Test func aFollowUpOnlyLookedAtLeavesTheNewerOne() async throws {
    let (page, model) = try await PageInWindow.filtering(mac)
    defer { page.close() }
    let copy = NoteCopy(try #require(model.cards.first { $0.type != .concern }))
    let rules = model.desk.door.rules
    let had = try await rules.readOpen(copy, isShown: true, Self.sci8)?.note.followUps.count ?? 0
    func followUps() async throws -> [Door.FollowUp] {
      try await rules.readOpen(copy, isShown: true, Self.sci8)?.note.followUps ?? []
    }
    let old = Door.FollowUpWords(kind: nil, text: "Old words")
    _ = try await model.desk.door.saveFollowUp(Self.sci8, observationId: copy.id, id: nil, words: old)
    let id = try #require(try await followUps().first { $0.text == "Old words" }).id
    let box = try #require(await FollowingUp.open(copy, id, isShown: true, Self.sci8, model.desk))
    let newer = Door.FollowUpWords(kind: nil, text: "Newer words")
    _ = try await model.desk.door.saveFollowUp(Self.sci8, observationId: copy.id, id: id, words: newer)
    box.save { _ in }
    try await until { box.isDone }
    let now = try await followUps()
    #expect(now.count == had + 1 && now.first { $0.id == id }?.text == "Newer words")
  }
}
