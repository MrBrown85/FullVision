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

  let desk: Desk
  let classId: Door.ClassId
  private(set) var columns: [Rules.StudentBox] = []
  private(set) var pronouns: [String] = []
  private(set) var shown: Rules.StudentsTabShown?
  private(set) var designations: [String: Rules.DesignationCell] = [:]
  /// What each row says was refused, by its key.
  private(set) var says: [String: String] = [:]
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
    for row in now.rows {
      if cells[row.key] == nil || had[row.key] != row.designations {
        cells[row.key] = try await rules.designationCell(row)
      }
      if let some = left[row.key], !some.isEmpty {
        left[row.key] = try await rules.refusalsLeft(some, row: row)
        words[row.key] = try await rules.refusalSays((left[row.key] ?? []).map(\.reason))
      }
    }
    // Typed on since, or in another order: that read has its own answer.
    guard !Task.isCancelled, asked.find == find, asked.order == order else { return }
    (shown, places, designations, refusals, says) = (now, now.places, cells, left, words)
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
    try? await read()
    // A blank first name is refused, and the saved one comes back. Other words stay to be tried again.
    return why == nil || why == .blankFirstName ? "" : Labels.notSaved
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
