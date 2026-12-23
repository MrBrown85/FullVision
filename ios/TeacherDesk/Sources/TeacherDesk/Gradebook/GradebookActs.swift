import Foundation
import TeacherKit

/// The box a score is being typed in, and the cell it is over.
struct OpenBox: Equatable {
  let place: Rules.Place
  let cell: Door.Cell
  let box: Rules.Box
}

/// What is said beside a cell.
struct CellSaid: Equatable {
  let words: String
  let place: Rules.Place
  /// A score that was not saved. It is said over its cell, and stays a while whatever is chosen next.
  let isRefusal: Bool
}

/// A score's cell: whose it is, on what work, and its column's row in Competencies.
struct ScoreAt {
  let cell: Door.Cell
  let rowId: Door.RowId?
}

/// Typing and undo. What a key does is the page rules' to say and to save (model/act.ts): this carries the answer to the
/// screen.
extension GradebookModel {
  func score(at place: Rules.Place, _ desk: Desk) -> ScoreAt? {
    let (row, column) = (Int(place.row), Int(place.column))
    guard let shown, let classId = desk.classId, shown.sheet.rows.indices.contains(row),
      shown.layout.columns.indices.contains(column)
    else { return nil }
    let at = shown.layout.columns[column]
    let piece = shown.sheet.pieces[at.piece]
    let cell = Door.Cell(
      classId: classId, studentId: shown.sheet.rows[row].student.id, assessmentId: piece.assessment.id)
    return ScoreAt(cell: cell, rowId: piece.columns[at.within].row?.rowId)
  }

  /// What lies over the sheet.
  var over: GridOver {
    GridOver(
      place: place, box: box, said: said, openOn: results.openOn, preview: view == .scores ? preview : .all)
  }

  /// A cell was clicked.
  func choose(_ place: Rules.Place) {
    inTurn { [self] in
      isTypingDown = false
      go(to: place)
    }
  }

  /// Chooses a cell. What was said beside the last one goes, unless it was a refusal.
  func go(to place: Rules.Place) {
    self.place = place
    if said?.isRefusal != true { said = nil }
  }

  /// Says a few words beside a cell. A refusal goes by itself after six seconds, as on the web (web/useTip.ts).
  func say(_ words: String, at place: Rules.Place, isRefusal: Bool) {
    let saying = CellSaid(words: words, place: place, isRefusal: isRefusal)
    said = saying
    quieting?.cancel()
    guard isRefusal else { return }
    quieting = Task { [weak self] in
      try? await Task.sleep(for: .seconds(6))
      if !Task.isCancelled, self?.said == saying { self?.said = nil }
    }
  }

  /// A key that is not for moving, on the chosen cell. Escape lets go of what is said, then of the cell.
  func type(_ key: String, _ desk: Desk) {
    inTurn { [self] in
      guard let place, box == nil else { return }
      if key == "Escape" {
        isTypingDown = false
        return said != nil ? (said = nil) : (self.place = nil)
      }
      if isTypingDown, key == "Enter" || key == " ", let next = await below(place, desk) {
        return await goDown(to: next, desk)
      }
      guard let at = score(at: place, desk), let view = choices?.view else { return }
      guard let pressed = try? await desk.door.rules.keyPressed(view, cell: at.cell, rowId: at.rowId, key: key)
      else { return }
      await took(pressed, at, place, desk)
    }
  }

  /// Carries what a key did to the screen: the box, the words beside the cell, the cell below, and what to offer back.
  func took(_ pressed: Rules.Pressed, _ at: ScoreAt, _ place: Rules.Place, _ desk: Desk) async {
    guard pressed.isTaken else { return }
    if !pressed.words.isEmpty { say(pressed.words, at: place, isRefusal: pressed.isRefusal) }
    if let box = pressed.box { self.box = OpenBox(place: place, cell: at.cell, box: box) }
    if pressed.goesDown, let shown {
      let step = try? await desk.door.rules.stepped(
        shown.layout.view, at: place, key: "ArrowDown", hasShift: false, rows: Double(shown.layout.rows),
        columns: Double(shown.layout.columns.count))
      if let next = step?.place { go(to: next) }
    }
    if let told = pressed.told { tell(told) }
  }

  /// The box is done with: `key` is Enter, Tab or Escape, or "" when the teacher clicked somewhere else.
  func endBox(_ text: String, isTyped: Bool, key: String, shift: Bool, _ desk: Desk) {
    inTurn { [self] in
      guard let open = box, let shown else { return }
      box = nil
      let rules = desk.door.rules
      guard
        let left = try? await rules.boxLeft(
          shown.layout.view, at: open.place, key: isTypingDown && key == "Tab" ? "Enter" : key, hasShift: shift,
          rows: Double(shown.layout.rows),
          columns: Double(shown.layout.columns.count))
      else { return }
      var words = ""
      if left.saves {
        words =
          (try? await rules.boxDone(open.cell, text: text, isTyped: isTyped, scoring: open.box.scoring)) ?? ""
      }
      if left.place == nil { isTypingDown = false }
      if let next = left.place {
        isTypingDown ? await goDown(to: next, desk) : await went(on: next, opens: left.opensNext, desk)
      }
      // Over the cell it was typed in, clear of the box that has opened after it. Named, because Return has moved on
      // to the next student by the time it is read.
      if !words.isEmpty { say(words, at: open.place, isRefusal: true) }
    }
  }

  /// Going on from a box in Scores opens the next one, where it takes a typed score.
  private func went(on next: Rules.Place, opens: Bool, _ desk: Desk) async {
    go(to: next)
    guard opens, let at = score(at: next, desk), let view = choices?.view,
      let box = try? await desk.door.rules.keyPressed(view, cell: at.cell, rowId: at.rowId, key: nil).box
    else { return }
    self.box = OpenBox(place: next, cell: at.cell, box: box)
  }

  /// A double-click on a title: its column is typed from the top, and each score goes on to the next student's.
  func typeDown(_ column: Int, _ desk: Desk) {
    inTurn { [self] in
      isTypingDown = true
      await goDown(to: Rules.Place(row: 0, column: Double(column)), desk)
    }
  }

  /// Opens the box there, or says why there is none: Missing, Excused, or work the grader marks. Return goes on past it.
  private func goDown(to next: Rules.Place, _ desk: Desk) async {
    await went(on: next, opens: true, desk)
    guard box == nil, let at = score(at: next, desk), let view = choices?.view,
      let pressed = try? await desk.door.rules.keyPressed(view, cell: at.cell, rowId: at.rowId, key: "Enter")
    else { return }
    await took(pressed, at, next, desk)
  }

  private func below(_ place: Rules.Place, _ desk: Desk) async -> Rules.Place? {
    guard let layout = shown?.layout else { return nil }
    return try? await desk.door.rules.boxLeft(
      layout.view, at: place, key: "Enter", hasShift: false, rows: Double(layout.rows),
      columns: Double(layout.columns.count)
    ).place
  }

  /// What points being typed would come to, for the % beside the box.
  func percent(_ text: String, _ desk: Desk) async -> Door.PointsShown? {
    guard let cell = box?.cell else { return nil }
    return (try? await desk.door.pointsTyped(cell, text: text)).flatMap { $0 }
  }

  /// Export: the whole class as a spreadsheet, whatever is filtered (model/exportFile.ts), with the score still being
  /// typed. The page goes on while the panel is open.
  func export(_ desk: Desk, in panel: SavePanel) {
    leaveBox()
    inTurn { [self] in
      guard let classId = desk.classId, let file = try? await desk.door.rules.exportFile(classId) else { return }
      Task { await panel.save(file.name, Data(file.text.utf8)) }
    }
  }

  /// Print Grades, with the score still being typed.
  func openPrint(_ desk: Desk) {
    leaveBox()
    inTurn { [self] in
      if let classId = desk.classId { printing = PrintGradesModel(classId, shown: sheet?.filtered) }
    }
  }

  // MARK: Undo

  /// Shows what was done, with its Undo, for ten seconds (ui/UndoMessage.tsx).
  func tell(_ told: Rules.Told) {
    self.told = told
    forgetting?.cancel()
    forgetting = Task { [weak self] in
      try? await Task.sleep(for: .seconds(10))
      if !Task.isCancelled, self?.told == told { self?.told = nil }
    }
  }

  /// Undo on the message.
  func takeBack(_ desk: Desk) {
    guard let told else { return }
    self.told = nil
    inTurn { [self] in
      if let undone = try? await desk.door.rules.toldBack(told) { show(undone) }
    }
  }

  /// ⌘Z: the last change to this class's scores.
  func undo(_ desk: Desk) {
    inTurn { [self] in
      guard let classId = desk.classId, box == nil else { return }
      if let undone = try? await desk.door.undoLast(classId) { show(undone) }
    }
  }

  /// ⌘⇧Z: does again what the last ⌘Z took back.
  func redo(_ desk: Desk) {
    inTurn { [self] in
      guard let classId = desk.classId, box == nil else { return }
      if let redone = try? await desk.door.redoLast(classId) { show(redone) }
    }
  }

  /// Chooses the cell an undo or a redo changed, if it was one and is on screen: its own column, or its assessment's
  /// first when it was typed in the other view (as web/useChosen.ts does).
  private func show(_ undone: Door.Undone) {
    guard let cell = undone.cell, let shown,
      let row = shown.sheet.rows.firstIndex(where: { $0.student.id == cell.studentId })
    else { return }
    let own = shown.layout.columns.indices.filter {
      shown.sheet.pieces[shown.layout.columns[$0].piece].assessment.id == cell.assessmentId
    }
    let exact = own.first { index in
      let at = shown.layout.columns[index]
      let rowId = shown.sheet.pieces[at.piece].columns[at.within].row?.rowId
      return rowId != nil && rowId == cell.rowId
    }
    if let column = exact ?? own.first { go(to: Rules.Place(row: Double(row), column: Double(column))) }
  }
}
