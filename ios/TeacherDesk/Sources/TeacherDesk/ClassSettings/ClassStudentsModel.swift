import Foundation
import Observation
import TeacherKit

private typealias Labels = Rules.ClassSettingsLabels

/// The Students tab: who the table shows, what is typed in it, and what was refused. The rows, their places and every
/// word are the page rules' (features/class-settings/model/students.ts).
@MainActor @Observable
final class ClassStudentsModel {
  struct Box: Hashable {
    let row: String
    let detail: Door.StudentDetail
  }

  /// What the tab is read for. Any of it changing reads it again.
  struct Asked: Equatable {
    let version: Int
    let find: String
    let order: Door.StudentSort
  }

  /// One who has left, and "Withdrawn Nov 3, 2026".
  struct Left: Equatable {
    let student: Door.Withdrawn
    let when: String
  }

  let desk: Desk
  let classId: Door.ClassId
  private(set) var withdrawn: [Left] = []
  /// What the last import did, until its panel is closed or the teacher leaves.
  var imported: Rules.ImportDone? {
    didSet {
      isOnlyBlanks = false
      undone = nil
    }
  }
  /// What Undo This Import did: how many were withdrawn, and who stays.
  private(set) var undone: String?
  /// The table shows only those the import left a blank for.
  var isOnlyBlanks = false
  /// Add Student is open.
  var isAdding = false
  /// Who is about to be withdrawn, and the question.
  var leaving: (row: Door.StudentRow, asks: Rules.SettingsQuestion)?
  /// Who has just been, while Undo is offered.
  private(set) var left: (id: Door.StudentId, says: String)?
  private(set) var columns: [Rules.StudentBox] = []
  private(set) var pronouns: [String] = []
  private(set) var shown: Rules.StudentsTab?
  private(set) var designations: [String: Rules.DesignationCell] = [:]
  /// What each row says was refused, by its key.
  private(set) var says: [String: String] = [:]
  /// A blank first name has just been refused: its box has a red edge for a moment.
  private(set) var refusedNow: Box?
  var find = "" { didSet { if find != oldValue { places = nil } } }
  var order = Door.StudentSort.lastName { didSet { if order != oldValue { places = nil } } }
  let boxes = SavedBoxes<Box>()
  private var refusals: [String: [Rules.Refused]] = [:]
  /// Rows hold their places while they are typed in. Nil puts them afresh, for a new search or order.
  @ObservationIgnored private var places: Rules.Places?

  init(_ desk: Desk, _ classId: Door.ClassId) {
    (self.desk, self.classId) = (desk, classId)
    boxes.save = { [weak self] in await self?.save($1, in: $0) ?? "" }
  }

  var asked: Asked { Asked(version: desk.version, find: find, order: order) }

  func read() async throws {
    let (rules, asked) = (desk.door.rules, asked)
    if columns.isEmpty {
      columns = try await rules.studentBoxes()
      pronouns = try await desk.door.readPronouns()
    }
    let now = try await rules.readStudentTab(
      classId, order: asked.order, all: places?.all ?? [], shown: places?.shown ?? [], find: asked.find)
    var (cells, left, words) = (designations, refusals, [String: String]())
    let had = Dictionary((shown?.rows ?? []).map { ($0.key, $0.designations) }) { first, _ in first }
    let changed = now.rows.filter { cells[$0.key] == nil || had[$0.key] != $0.designations }
    if !changed.isEmpty {
      for (row, cell) in zip(changed, try await rules.designationCells(changed)) { cells[row.key] = cell }
    }
    for row in now.rows {
      if let some = left[row.key], !some.isEmpty {
        left[row.key] = try await rules.refusalsLeft(some, row: row)
        words[row.key] = try await rules.refusalSays((left[row.key] ?? []).map(\.reason))
      }
    }
    let students = try await desk.door.readWithdrawn(classId)
    let days = students.isEmpty ? [] : try await rules.withdrawnDays(students)
    let gone = zip(students, days).map { Left(student: $0, when: $1) }
    // Typed on since, or in another order: that read has its own answer.
    guard !Task.isCancelled, asked.find == find, asked.order == order else { return }
    (shown, places, designations, refusals, says) = (now, now.places, cells, left, words)
    if withdrawn != gone { withdrawn = gone }
  }

  /// The rows of the table. A row keeps its name when the server names a new student, so an import's still finds them.
  var rows: [Door.StudentRow] {
    let all = shown?.rows ?? []
    guard isOnlyBlanks, let ids = imported?.blankIds else { return all }
    return all.filter { row in ids.contains { $0.rawValue == row.key || $0 == row.id } }
  }

  func isNew(_ row: Door.StudentRow) -> Bool {
    imported?.addedIds.contains { $0.rawValue == row.key || $0 == row.id } == true
  }

  // MARK: Leaving and coming back

  func askToWithdraw(_ row: Door.StudentRow) {
    Task {
      if let asks = try? await desk.door.rules.askWithdraw(row.fullName) { leaving = (row, asks) }
    }
  }

  func withdraw(_ row: Door.StudentRow) {
    Task {
      guard (try? await desk.door.withdraw(classId, studentId: row.id)) == true else { return }
      left = (row.id, (try? await desk.door.rules.withdrawnSays(row.fullName)) ?? "")
    }
  }

  /// Null when they aren't among the withdrawn any more.
  func askToDelete(_ id: Door.StudentId) async -> Rules.StudentDeletion? {
    (try? await desk.door.rules.askStudentDeleted(classId, studentId: id)) ?? nil
  }

  /// Everything of theirs in this class goes, for good.
  func deleteForGood(_ id: Door.StudentId) {
    Task {
      _ = try? await desk.door.deleteStudent(classId, studentId: id)
      try? await read()
    }
  }

  /// Those the import added are withdrawn, all but any with a card or work by now.
  func undoImport(_ done: Rules.ImportDone) async {
    let says = try? await desk.door.rules.importUndone(classId, added: done.addedIds)
    isOnlyBlanks = false
    undone = says
    try? await read()
  }

  func reenrol(_ id: Door.StudentId) {
    left = nil
    Task { _ = try? await desk.door.reenrol(classId, studentId: id) }
  }

  func forgetLeft() { left = nil }

  func open(_ row: Door.StudentRow) {
    Task {
      await desk.openClass(classId)
      desk.place = .student(row.id)
    }
  }

  func tryAgain() { Task { try? await desk.door.readClassAgain(classId) } }

  // MARK: Saving

  func give(_ code: String, _ has: Bool, to row: Door.StudentRow) {
    Task {
      let refusal = await refusal {
        try await self.desk.door.setDesignation(self.classId, studentId: row.id, code: code, has: has)
      }
      await heard(row, .given, refusal)
      try? await read()
    }
  }

  private func save(_ typed: String, in box: Box) async -> String {
    guard let row = shown?.rows.first(where: { $0.key == box.row }) else { return "" }
    let text = typed.trimmingCharacters(in: .whitespaces)
    var why: Door.StudentRefusal?
    if box.detail == .born, !text.isEmpty, !Self.isDay(text) {
      why = .notSaved
    } else {
      why = await refusal {
        try await self.desk.door.saveStudentDetail(self.classId, studentId: row.id, detail: box.detail, typed: typed)
      }
    }
    if let change = Rules.StudentChange(rawValue: box.detail.rawValue) { await heard(row, change, why) }
    if why == .blankFirstName { redden(box) }
    try? await read()
    // A blank first name is refused, and the saved one comes back. Other words stay to be tried again.
    return why == nil || why == .blankFirstName ? "" : Labels.notSaved
  }

  private func redden(_ box: Box) {
    refusedNow = box
    Task {
      try? await Task.sleep(for: .milliseconds(1600))
      if refusedNow == box { refusedNow = nil }
    }
  }

  /// The same box of the student after this one, or the one before, among those shown. Nil at either end.
  func next(to box: Box, by: Int) -> Box? {
    guard let at = rows.firstIndex(where: { $0.key == box.row }), rows.indices.contains(at + by) else { return nil }
    return Box(row: rows[at + by].key, detail: box.detail)
  }

  private func refusal(_ save: () async throws -> Door.StudentRefusal?) async -> Door.StudentRefusal? {
    do { return try await save() } catch { return .notSaved }
  }

  private func heard(_ row: Door.StudentRow, _ what: Rules.StudentChange, _ reason: Door.StudentRefusal?) async {
    let was = refusals[row.key] ?? []
    guard reason != nil || !was.isEmpty else { return }
    if let now = try? await desk.door.rules.refusalsAfter(was, row: row, what: what, reason: reason) {
      refusals[row.key] = now
      says[row.key] = try? await desk.door.rules.refusalSays(now.map(\.reason))
    }
  }

  /// The words about a blank first name have been read, once its box is entered again.
  func entered(_ box: Box) {
    guard let row = shown?.rows.first(where: { $0.key == box.row }),
      let change = Rules.StudentChange(rawValue: box.detail.rawValue),
      refusals[box.row]?.contains(where: { $0.what == change && $0.reason == .blankFirstName }) == true
    else { return }
    Task { await heard(row, change, nil) }
  }

  /// "2012-03-04", and a day there is.
  static func isDay(_ text: String) -> Bool {
    guard text.wholeMatch(of: /\d{4}-\d{2}-\d{2}/) != nil else { return false }
    let day = Date.ISO8601FormatStyle(timeZone: .gmt).year().month().day()
    return (try? day.parse(text)).map { day.format($0) } == text
  }
}

extension Door.StudentRow {
  func saved(_ detail: Door.StudentDetail) -> String {
    switch detail {
    case .lastName: lastName
    case .firstName: firstName
    case .preferred: preferred
    case .pronouns: pronouns
    case .number: number
    case .born: born
    }
  }
}
