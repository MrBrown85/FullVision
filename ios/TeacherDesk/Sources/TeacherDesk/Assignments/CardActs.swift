import TeacherKit

/// What is pressed in an open card. Each is the page rules' (features/assignments/mac/acts.ts), in the order asked.
extension AssignmentsModel {
  /// The card is read again at once, ahead of the page and all the rest that hears of a change.
  private func mark(_ id: Door.AssessmentId, _ act: @escaping @MainActor (Rules) async throws -> Rules.WorkTold?) {
    inTurn { [self] in
      let told = (try? await act(rules)) ?? nil
      await readGrading(id)
      if let told { tell(told) }
    }
  }

  /// The card shows its competencies in place of its rubric, or the row is of one the rubric doesn't score. It goes by the
  /// card on screen: the page hears of Grade by Competencies a moment before the card does.
  private func isByCompetency(_ row: Door.RowId, _ cell: Door.Cell) -> Bool {
    guard let open = grading[cell.assessmentId] else { return false }
    return open.fills.isEmpty || open.blocks.contains { $0.extra.contains { $0.rowId == row } }
  }

  func pick(_ level: Double, on row: Door.RowId, for cell: Door.Cell) {
    let isBy = isByCompetency(row, cell)
    mark(cell.assessmentId) { try await $0.cardLevelPicked(cell, rowId: row, key: level, byCompetency: isBy) }
  }

  func pick(sign: Int, on row: Door.RowId, for cell: Door.Cell) {
    let isBy = isByCompetency(row, cell)
    mark(cell.assessmentId) { try await $0.cardSignPicked(cell, rowId: row, sign: sign, byCompetency: isBy) }
  }

  func clear(_ row: Door.RowId, for cell: Door.Cell) {
    let isBy = isByCompetency(row, cell)
    mark(cell.assessmentId) { try await $0.cardLevelCleared(cell, rowId: row, byCompetency: isBy) }
  }

  func tick(_ check: Door.CheckId, _ isOn: Bool, on row: Door.RowId, for cell: Door.Cell) {
    mark(cell.assessmentId) { try await $0.cardBoxTicked(cell, rowId: row, checkId: check, isOn: isOn) }
  }

  func setStatus(_ status: Door.Status, on cell: Door.Cell) {
    mark(cell.assessmentId) { try await $0.cardStatusPicked(cell, status: status) }
  }

  func complete(_ isComplete: Bool, on cell: Door.Cell) {
    mark(cell.assessmentId) { try await $0.cardMarkPicked(cell, isComplete: isComplete) }
  }

  func fill(_ cell: Door.Cell, _ level: Double?) {
    mark(cell.assessmentId) { try await $0.cardRowFilled(cell, key: level) }
  }

  /// Return for the one student picked, which asks where a partner's draft goes too. A comment still being typed is saved
  /// first, and goes with the grade.
  func returnOne(_ id: Door.AssessmentId) {
    guard let student else { return }
    act { [classId, boxes] in
      await boxes.finish()
      return try await $0.cardOneReturned(classId, assessmentId: id, studentId: student, isSure: $1)
    }
  }

  /// A block's own Return. A comment still being typed is saved first, and goes with the grade.
  func giveBack(_ cell: Door.Cell, _ called: String) {
    mark(cell.assessmentId) { [boxes] in
      await boxes.finish()
      return try await $0.cardBlockReturned(cell, called: called)
    }
  }

  func gradeSeparately(_ cell: Door.Cell) { inTurn { [self] in try? await rules.cardGradeSeparately(cell) } }
}
