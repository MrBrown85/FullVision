import Foundation
import Observation
import TeacherKit

/// Bulk Edit's list, what was asked of it, and the ways to change it (features/assignments/mac/bulk.ts). Its filters, its
/// sort and its ticks are let go when the view is left.
@MainActor @Observable
final class BulkModel {
  let page: AssignmentsModel
  private(set) var table: Rules.BulkTable?
  private(set) var wanted: Rules.BulkWanted?
  /// Goes up at each No, so a box shows again what is saved.
  private(set) var refused = 0
  private(set) var presses = 0
  @ObservationIgnored private var waiting: [Change] = []
  @ObservationIgnored private var reading: Task<Void, Never>?

  typealias Change = @MainActor (Rules, Rules.WorkAsked, Rules.BulkWanted) async throws -> Rules.BulkWanted

  init(_ page: AssignmentsModel) { self.page = page }

  private var rules: Rules { page.rules }

  /// One at a time: a row ticked while the last tick was still being read once took that tick off again.
  func read() async {
    let last = reading
    let now = Task {
      await last?.value
      await readNow()
    }
    reading = now
    await now.value
  }

  private func readNow() async {
    guard let asked = page.page?.asked else { return }
    do {
      var next: Rules.BulkWanted
      if let wanted { next = wanted } else { next = try await rules.firstBulk() }
      while !waiting.isEmpty { next = try await waiting.removeFirst()(rules, asked, next) }
      let now = try await rules.readBulkTable(page.classId, asked: asked, wanted: next)
      wanted = next
      if table != now { table = now }
    } catch {}  // The engine has stopped: the page is going.
  }

  func ask(_ change: @escaping Change) {
    waiting.append(change)
    presses += 1
  }

  func set<Value>(_ path: WritableKeyPath<Rules.BulkWanted, Value>, _ value: Value) {
    ask { _, _, now in
      var next = now
      next[keyPath: path] = value
      return next
    }
  }

  func sort(_ column: String) {
    ask { [classId = page.classId] in try await $0.bulkSorted(classId, wanted: $2, column: column) }
  }

  func unsort() {
    ask { _, _, now in
      var next = now
      (next.sort, next.isDown) = ("", false)
      return next
    }
  }

  func keepOrder() {
    guard let wanted else { return }
    page.inTurn { [self] in try? await rules.bulkOrderKept(page.classId, wanted: wanted) }
    unsort()
  }

  func tick(_ id: Door.AssessmentId?, _ isOn: Bool, isRun: Bool) {
    ask { [classId = page.classId] in
      try await $0.bulkTicked(classId, asked: $1, wanted: $2, id: id, isOn: isOn, isRun: isRun)
    }
  }

  func clearTicks() {
    ask { _, _, now in
      var next = now
      (next.ticked, next.last) = ([], nil)
      return next
    }
  }

  /// The list's own filters go. The sort and the ticks stay.
  func clearFilters() {
    ask { rules, _, now in
      var next = try await rules.firstBulk()
      (next.sort, next.isDown, next.ticked, next.last) = (now.sort, now.isDown, now.ticked, now.last)
      return next
    }
  }

  /// One box of a row, or with no row all the ticked ones shown.
  func change(_ id: Door.AssessmentId?, _ field: Rules.BulkBox, to value: String) {
    guard let asked = page.page?.asked, let wanted else { return }
    refused += 1
    page.act { [classId = page.classId] in
      try await $0.bulkChanged(
        classId, asked: asked, wanted: wanted, id: id, field: field, value: value, isSure: $1)
    }
  }

  /// Assign, on the ticked Drafts, or Reopen, on the closed ones.
  func press(isAssign: Bool) {
    guard let asked = page.page?.asked, let wanted else { return }
    page.act { [classId = page.classId] rules, _ in
      try await rules.bulkPressed(classId, asked: asked, wanted: wanted, isAssign: isAssign)
    }
  }

  func step(_ row: Rules.BulkLine, by: Int) {
    Task {
      if let factor = try? await rules.bulkFactorStepped(row.factor, by: by) { change(row.id, .factor, to: factor) }
    }
  }

  func typed(_ text: String, factorOf row: Rules.BulkLine) {
    Task {
      let factor = (try? await rules.bulkFactorTyped(text, was: row.factor)) ?? ""
      if factor.isEmpty { refused += 1 } else { change(row.id, .factor, to: factor) }
    }
  }

  /// Beside the row it was dropped on, or the one above or below.
  func move(_ id: Door.AssessmentId, beside: Door.AssessmentId, isAfter: Bool) {
    page.inTurn { [self] in
      try? await page.desk.door.moveRow(page.classId, id: id, beside: beside, isAfter: isAfter)
    }
  }
}
