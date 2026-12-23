import AppKit
import TeacherKit

/// What can be pressed in the Grader, and Undo. Each is the page rules' to say and to save (features/grader/model/act.ts).
extension Grader {
  /// Does what a press asks, for the student it was pressed on. The box being typed in is saved first: Missing would
  /// lock it.
  func act(_ cell: Door.Cell, _ rule: @escaping (Rules, Door.Cell) async throws -> Rules.GraderTold?) {
    leave()
    inTurn { [self] in
      tell(try? await rule(rules, cell))
      await load(place)
    }
  }

  func pick(_ level: Double, on row: Door.RowId, for cell: Door.Cell) {
    focus = .card(row)
    act(cell) { try await $0.levelPicked($1, rowId: row, key: level) }
  }

  func pick(sign: Int, on row: Door.RowId, for cell: Door.Cell) {
    focus = .card(row)
    act(cell) { try await $0.plusMinusPicked($1, rowId: row, sign: sign) }
  }

  /// The keyboard stays on the box when it was there already.
  func tick(_ check: Rules.CardCheck, on row: Door.RowId, for cell: Door.Cell) {
    if focus != .check(check.id) { focus = .card(row) }
    act(cell) { try await $0.boxTicked($1, rowId: row, checkId: check.id, isOn: !check.isTicked) }
  }

  /// The second press of a double one is not another press.
  func pick(_ status: Door.Status, for cell: Door.Cell) {
    if NSApp.isSecondClick { return }
    act(cell) { try await $0.statusPicked($1, status: status) }
  }

  func mark(isComplete: Bool, for cell: Door.Cell) {
    act(cell) { try await $0.markPicked($1, isComplete: isComplete) }
  }

  func pick(_ window: Door.WindowKey) {
    leave()
    inTurn { [self] in
      try? await desk.door.pickWindow(place.assessmentId, window: window)
      await load(place)
    }
  }

  func showLevelWords(_ isOn: Bool) {
    inTurn { [self] in
      try? await desk.door.setLevelWords(isOn ? .show : .hide)
      await load(place)
    }
  }

  /// Goes to the student before or after, once the box is saved.
  func step(_ way: KeyPath<Rules.GraderBar, Rules.GraderStep>) {
    leave()
    stepping += 1
    inTurn { [self] in
      defer { stepping -= 1 }
      guard let student = shown.bar[keyPath: way].studentId else { return }
      var next = place
      next.studentId = student
      await load(next)
    }
  }

  func close() {
    leave()
    inTurn { [self] in isDone = true }
  }

  // MARK: Undo

  /// Takes back the last change made here, and shows whose it was.
  func undo() {
    inTurn { [self] in
      // As the undo before this one left it, however fast they came.
      if hasUndo { await show(try? await desk.door.undoLast(place.classId)) }
    }
  }

  /// Does again what the last Undo took back.
  func redo() {
    inTurn { [self] in await show(try? await desk.door.redoLast(place.classId)) }
  }

  /// Undo on what is said.
  func takeBack(_ change: Door.ChangeId) {
    told = nil
    inTurn { [self] in await show(try? await desk.door.undoChange(change)) }
  }

  private func show(_ undone: Door.Undone??) async {
    var next = place
    if let cell = undone??.cell, cell.assessmentId == place.assessmentId, cell.studentId != shown.cell.studentId {
      next.studentId = cell.studentId
    }
    await load(next)
  }

  func tell(_ said: Rules.GraderTold?) {
    guard let said else { return }
    told = said
    forgetting?.cancel()
    forgetting = Task { [weak self] in
      try? await Task.sleep(for: .milliseconds(said.lasts))
      if !Task.isCancelled { self?.told = nil }
    }
  }
}

extension NSApplication {
  fileprivate var isSecondClick: Bool {
    guard let event = currentEvent, [.leftMouseDown, .leftMouseUp].contains(event.type) else { return false }
    return event.clickCount == 2
  }
}
