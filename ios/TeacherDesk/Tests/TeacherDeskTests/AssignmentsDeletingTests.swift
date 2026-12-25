import AppKit
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// What each delete on the Mac's Assignments takes and what it leaves, in the sample class. All of it read, for every
/// student, is tests/deletes-take-only-their-own.test.js: these hold that the Mac asks first, and calls the same.
@MainActor @Suite(.inTime, .serialized)
struct AssignmentsDeletingTests {
  private typealias Marks = [Door.AssessmentId: [Door.Mark]]
  private static let lab = Door.AssessmentId(rawValue: "sci8a1")
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  private func opened() async throws -> AssignmentsModel {
    let desk = try await PageInWindow.demoDesk(mac)
    let model = AssignmentsModel(desk, try #require(desk.classId))
    try await model.read()
    return model
  }

  private func ids(_ model: AssignmentsModel) async throws -> Set<Door.AssessmentId> {
    try await model.read()
    return Set(model.cards.map(\.id))
  }

  /// Every student's mark on each of these.
  private func marks(_ model: AssignmentsModel, _ ids: Set<Door.AssessmentId>) async throws -> Marks {
    let students = try await model.desk.door.readStudents(model.classId, order: .lastName)
    var all = Marks()
    for id in ids {
      for student in students {
        all[id, default: []].append(try await model.desk.door.readMark(model.cell(id, student.id)))
      }
    }
    return all
  }

  private func answer(_ model: AssignmentsModel, title: String, yes: Bool) async throws {
    try await until { model.asked != nil }
    let asked = try #require(model.asked)
    #expect(asked.question.title == title && asked.question.isDanger)
    model.asked = nil
    if yes { await asked.yes() }
  }

  @Test func workIsDeletedOnlyOnYesAndRestoreBringsBackItsScores() async throws {
    let model = try await opened()
    let all = try await ids(model)
    let before = try await marks(model, all)
    #expect(before[Self.lab]?.contains { !$0.levels.isEmpty } == true)
    model.delete(Self.lab)
    try await answer(model, title: "Delete “Cell Microscope Lab”?", yes: false)
    #expect(try await ids(model) == all)
    #expect(try await marks(model, all) == before)

    model.delete(Self.lab)
    try await answer(model, title: "Delete “Cell Microscope Lab”?", yes: true)
    let left = all.subtracting([Self.lab])
    #expect(try await ids(model) == left)
    #expect(try await marks(model, left) == before.filter { $0.key != Self.lab })
    let door = model.desk.door
    #expect(try await door.readDeleted(model.classId)?.map(\.id) == [Self.lab])
    #expect(try await door.restoreDeleted(model.classId, id: Self.lab))
    #expect(try await ids(model) == all)
    #expect(try await marks(model, all) == before)
  }

  @Test func undoPutsBackTheLastOneDeleted() async throws {
    let model = try await opened()
    let all = try await ids(model)
    let page = PageInWindow(model.desk, showing: AssignmentsPage(model: model))
    defer { page.close() }
    try await page.shows("Cell Microscope Lab")
    try await page.takeTheKeyboard()
    #expect(!page.undo())
    model.delete(Self.lab)
    try await answer(model, title: "Delete “Cell Microscope Lab”?", yes: true)
    try await until { try await !ids(model).contains(Self.lab) }
    try await until { page.undo() }
    try await until { try await ids(model) == all }
  }

  @Test func deleteForeverTakesOnlyTheOneChosen() async throws {
    let model = try await opened()
    let all = try await ids(model)
    let other = try #require(all.first { $0 != Self.lab })
    let (door, classId) = (model.desk.door, model.classId)
    for id in [Self.lab, other] {
      _ = try await door.rules.cardMenuChose(classId, id: id, line: "delete", isSure: true)
    }
    let rows = try #require(try await door.readDeleted(classId))
    let row = try #require(rows.first { $0.id == Self.lab })
    let question = try await door.rules.askForever(row)
    #expect(question.title == "Delete “Cell Microscope Lab” Forever?" && question.message.contains("can’t come back"))
    let list = PageInWindow(model.desk, showing: DeletedWork(classId: classId))
    defer { list.close() }
    let lab = "Delete Forever: Cell Microscope Lab"
    try await until { list.spoken.canPress(lab) }
    try list.spoken.press(lab)
    try await until { list.spoken.window.attachedSheet != nil && list.spoken.canPress("Cancel") }
    try list.spoken.press("Cancel")
    try await until { list.spoken.window.attachedSheet == nil }
    #expect(try await door.readDeleted(classId)?.count == 2)
    try await until { list.spoken.canPress(lab) }
    try list.spoken.press(lab)
    try await until { list.spoken.window.attachedSheet != nil && list.spoken.canPress("Delete Forever") }
    try list.spoken.press("Delete Forever")
    try await until { try await door.readDeleted(classId)?.count == 1 }
    #expect(try await door.readDeleted(classId)?.map(\.id) == [other])
    #expect(try await !door.restoreDeleted(classId, id: Self.lab))
    #expect(try await door.restoreDeleted(classId, id: other))
    #expect(try await ids(model) == all.subtracting([Self.lab]))
  }

  @Test func aModuleGoesAndItsWorkStays() async throws {
    let model = try await opened()
    let all = try await ids(model)
    let before = try await marks(model, all)
    let folder = try #require(model.shown?.folders.first { !$0.isUngrouped && !$0.cards.isEmpty })
    let id = Door.ModuleId(rawValue: folder.key)
    model.delete(id)
    try await until { model.asked != nil }
    try await answer(model, title: "Delete Module", yes: false)
    try await model.read()
    #expect(model.shown?.folders.contains { $0.key == folder.key } == true)
    model.delete(id)
    try await answer(model, title: "Delete Module", yes: true)
    #expect(try await ids(model) == all)
    #expect(model.shown?.folders.contains { $0.key == folder.key } == false)
    let loose = try #require(model.shown?.folders.first(where: \.isUngrouped)?.cards ?? model.shown?.loose)
    #expect(Set(folder.cards.map(\.id)).isSubset(of: Set(loose.map(\.id))))
    #expect(try await marks(model, all) == before)
  }

  @Test func aRubricGoesWithItsScoresAndRestoreBringsBothBack() async throws {
    let model = try await opened()
    let all = try await ids(model)
    let before = try await marks(model, all)
    let (door, classId) = (model.desk.door, model.classId)
    let bank = RubricBankModel(model)
    await bank.read()
    let row = try #require(bank.shown?.bank.rows.first { $0.name == "Lab Investigation Rubric" })
    bank.choose(classId, row.id)
    await bank.read()
    let asked = try #require(try await door.rules.readDeletion(classId, rubricId: row.id))
    #expect(asked.warning.contains("30 days"))
    #expect(asked.uses.contains { $0.id == Self.lab && $0.about.contains("27 Students Scored") })
    var deletes = 0
    let box = PageInWindow(
      model.desk,
      showing: DeleteRubricBox(classId: classId, id: row.id) {
        deletes += 1
        bank.delete($0)
      })
    defer { box.close() }
    try await until { box.spoken.canPress("Cancel") }
    try box.spoken.press("Cancel")
    try await Task.sleep(for: .milliseconds(300))
    #expect(deletes == 0)
    #expect(try await marks(model, all) == before)

    try box.spoken.press("Delete Rubric")
    try await until { try await door.rules.readDeletion(classId, rubricId: row.id) == nil }
    try await until { bank.chosen == nil }
    await bank.read()
    #expect(bank.shown?.bank.rows.contains { $0.id == row.id } == false)
    #expect(try await ids(model) == all)
    let others = all.subtracting(asked.uses.map(\.id))
    #expect(try await marks(model, others) == before.filter { others.contains($0.key) })
    #expect(try await marks(model, [Self.lab]) != before.filter { $0.key == Self.lab })

    let list = PageInWindow(model.desk, showing: DeletedWork(classId: classId))
    defer { list.close() }
    let restore = "Restore Lab Investigation Rubric"
    try await until { list.spoken.canPress(restore) }
    try list.spoken.press(restore)
    try await until { try await marks(model, all) == before }
    try await until { !list.spoken.canPress(restore) }
    await bank.read()
    #expect(bank.shown?.bank.rows.contains { $0.id == row.id } == true)
  }
}

extension PageInWindow {
  /// In one of the page's boxes, as when it opens. ⌘Z goes up from there, and with the keyboard nowhere it stops at the
  /// window. While another test types, this window's boxes are left without it (TypingTurn).
  func takeTheKeyboard() async throws {
    let window = spoken.window
    try await TypingTurn.take(window)
    if window.firstResponder === window {
      window.makeFirstResponder(try #require(window.contentView?.all(NSTextField.self).first { $0.isEditable }))
    }
  }

  /// ⌘Z where the Edit menu sends it: to the first that takes it from the keyboard up. False when nothing does.
  func undo() -> Bool {
    let action = Selector(("undo:"))
    let line = NSMenuItem(title: "", action: action, keyEquivalent: "")
    var next: NSResponder? = spoken.window.firstResponder
    while let one = next {
      let helper = one.supplementalTarget(forAction: action, sender: line) as? NSObject
      if let taker = one.responds(to: action) ? one : helper {
        guard (taker as? NSUserInterfaceValidations)?.validateUserInterfaceItem(line) ?? true else { return false }
        taker.perform(action, with: line)
        return true
      }
      next = one.nextResponder
    }
    return false
  }
}
