import Foundation
import TeacherKit

/// The box a score is being typed in, and the score it is over.
struct OpenBox: Equatable {
  let at: ScoreAt
  let box: Rules.Box
  /// What was typed in it and couldn't be saved: it opens again on that.
  var unsaved: String?
  /// How many times that has happened, so it opens afresh each time.
  var failures = 0
}

/// What is said beside a cell.
struct CellSaid: Equatable {
  let words: String
  let at: ScoreAt
  /// A score that was not saved. It is said over its cell, and stays a while whatever is chosen next.
  let isRefusal: Bool
}

/// Typing and undo. What a key does is the page rules' to say and to save (model/act.ts): this carries the answer to the
/// screen.
extension GradebookModel {
  /// What lies over the sheet.
  var over: GridOver {
    GridOver(
      chosen: chosen, box: box, said: said, openOn: results.openOn, preview: view == .scores ? preview : .all)
  }

  /// A cell was clicked.
  func choose(_ cell: Chosen) {
    inTurn { [self] in
      isTypingDown = false
      go(to: cell)
    }
  }

  /// Chooses a cell. What was said beside the last one goes, unless it was a refusal.
  func go(to cell: Chosen) {
    chosen = cell
    if said?.isRefusal != true { said = nil }
  }

  /// Says a few words beside a cell. A refusal goes by itself after `saysFor`.
  func say(_ words: String, at score: ScoreAt, isRefusal: Bool) {
    let saying = CellSaid(words: words, at: score, isRefusal: isRefusal)
    said = saying
    quieting?.cancel()
    guard isRefusal else { return }
    quieting = Task { [weak self, saysFor] in
      try? await Task.sleep(for: saysFor)
      if !Task.isCancelled, self?.said == saying { self?.said = nil }
    }
  }

  /// A key that is not for moving, on the chosen cell. Escape lets go of what is said, then of the cell.
  func type(_ key: String) {
    inTurn { [self] in
      guard let shown, let place, box == nil else { return }
      if key == "Escape" {
        isTypingDown = false
        return said != nil ? (said = nil) : (chosen = nil)
      }
      guard case .score(let at)? = chosen, let view = choices?.view else { return }
      if key == "Enter" || key == " " {
        // Typing down a column goes on past a score that can't be typed, unless its work is the Grader's.
        let edit = try? await desk.door.rules.keyPressed(view, cell: at.cell, rowId: at.rowId, key: nil)
        guard isTypingDown, let edit, !edit.opensGrader else { return grade(at) }
        guard let next = await below(place, on: shown) else { return isTypingDown = false }
        return await goDown(to: next)
      }
      guard
        let pressed = try? await desk.door.rules.keyPressed(view, cell: at.cell, rowId: at.rowId, key: key)
      else { return say(Rules.GradebookLabels.notSavedTip, at: at, isRefusal: true) }
      await took(pressed, at, on: shown)
    }
  }

  /// Carries what a key did to the screen: the box, the words beside the cell, the cell below, and what to offer back.
  /// Below is as the key found the sheet: what it saved may since have taken this student off the page.
  func took(_ pressed: Rules.Pressed, _ at: ScoreAt, on shown: GridShown) async {
    guard pressed.isTaken else { return }
    if pressed.opensGrader { grade(at) }
    if !pressed.words.isEmpty { say(pressed.words, at: at, isRefusal: pressed.isRefusal) }
    if let box = pressed.box { self.box = OpenBox(at: at, box: box) }
    if pressed.goesDown {
      let step = try? await desk.door.rules.stepped(
        shown.layout.view, at: shown.place(of: .score(at)), key: "ArrowDown", hasShift: false,
        rows: Double(shown.layout.rows), columns: Double(shown.layout.columns.count))
      if let next = step?.place.flatMap(shown.chosen(at:)) { go(to: next) }
    }
    if let told = pressed.told { tell(told) }
  }

  /// The box is done with: `key` is Enter, Tab or Escape, or "" when the teacher clicked somewhere else.
  func endBox(_ text: String, isTyped: Bool, key: String, shift: Bool) {
    inTurn { [self] in
      guard let open = box, let shown else { return }
      box = nil
      let rules = desk.door.rules
      // A box whose student has left the page saves too, and goes nowhere.
      var left: Rules.BoxLeft?
      if let place = shown.place(of: .score(open.at)) {
        left = try? await rules.boxLeft(
          shown.layout.view, at: place, key: isTypingDown && key == "Tab" ? "Enter" : key, hasShift: shift,
          rows: Double(shown.layout.rows),
          columns: Double(shown.layout.columns.count))
      }
      var words = ""
      if left?.saves ?? (key != "Escape") {
        do {
          words = try await rules.boxDone(open.at.cell, text: text, isTyped: isTyped, scoring: open.box.scoring)
        } catch {
          return couldNotSave(text, isTyped: isTyped, from: open)
        }
      }
      if let left, let next = left.place.flatMap(shown.chosen(at:)) {
        isTypingDown ? await goDown(to: next) : await went(on: next, opens: left.opensNext)
      } else {
        isTypingDown = false
      }
      // Over the cell it was typed in, clear of the box that has opened after it. Named, because Return has moved on
      // to the next student by the time it is read.
      if !words.isEmpty { say(words, at: open.at, isRefusal: true) }
    }
  }

  /// The box is open again on what was typed in it, and says so. One whose student has left the page only says so.
  private func couldNotSave(_ text: String, isTyped: Bool, from open: OpenBox) {
    isTypingDown = false
    guard isTyped else { return }
    if let place = shown?.place(of: .score(open.at)), let cell = shown?.chosen(at: place) {
      go(to: cell)
      box = OpenBox(at: open.at, box: open.box, unsaved: text, failures: open.failures + 1)
    }
    say(Rules.GradebookLabels.notSavedTip, at: open.at, isRefusal: true)
  }

  /// Going on from a box in Scores opens the next one, where it takes a typed score.
  private func went(on next: Chosen, opens: Bool) async {
    go(to: next)
    guard opens, case .score(let at) = next, let view = choices?.view,
      let box = try? await desk.door.rules.keyPressed(view, cell: at.cell, rowId: at.rowId, key: nil).box
    else { return }
    self.box = OpenBox(at: at, box: box)
  }

  /// A double-click on a title: its column is typed from the top, and each score goes on to the next student's.
  func typeDown(_ column: Int) {
    guard let top = shown?.chosen(at: Rules.Place(row: 0, column: Double(column))) else { return }
    inTurn { [self] in
      isTypingDown = true
      await goDown(to: top)
    }
  }

  /// Opens the box there, or says why there is none: Missing, Excused, or work the grader marks. Return goes on past it.
  private func goDown(to next: Chosen) async {
    await went(on: next, opens: true)
    guard box == nil, let shown, case .score(let at) = next, let view = choices?.view,
      let pressed = try? await desk.door.rules.keyPressed(view, cell: at.cell, rowId: at.rowId, key: "Enter")
    else { return }
    await took(pressed, at, on: shown)
  }

  private func below(_ place: Rules.Place, on shown: GridShown) async -> Chosen? {
    let layout = shown.layout
    let left = try? await desk.door.rules.boxLeft(
      layout.view, at: place, key: "Enter", hasShift: false, rows: Double(layout.rows),
      columns: Double(layout.columns.count))
    return left?.place.flatMap(shown.chosen(at:))
  }

  /// What points being typed would come to, for the % beside the box.
  func percent(_ text: String) async -> Door.PointsShown? {
    guard let cell = box?.at.cell else { return nil }
    return (try? await desk.door.pointsTyped(cell, text: text)).flatMap { $0 }
  }

  /// Export: the whole class as a spreadsheet, whatever is filtered (model/exportFile.ts), with the score still being
  /// typed. The page goes on while the panel is open.
  func export(in panel: SavePanel) {
    leaveBox()
    inTurn { [self] in
      guard let classId = desk.classId, let file = try? await desk.door.rules.exportFile(classId) else { return }
      Task { await panel.save(file.name, Data(file.text.utf8)) }
    }
  }

  /// Print Grades, with the score still being typed.
  func openPrint() {
    leaveBox()
    inTurn { [self] in
      if let classId = desk.classId { printing = PrintGradesModel(classId, shown: sheet?.filtered) }
    }
  }

  /// Add Observation about these students, with the score still being typed. `isList` when they are a list to start from.
  func observe(
    _ classId: Door.ClassId, _ students: [Door.StudentId], _ workId: Door.AssessmentId?, isList: Bool
  ) {
    leaveBox()
    inTurn { [self] in
      let about = Rules.Subject(classId: classId, studentIds: students, workId: workId, canChange: isList)
      observing = await Observing.open(about, desk)
    }
  }

  /// Add Observation has closed: who was flagged from it is said, with an Undo.
  func observed(_ note: Observing) {
    let (flagged, classId) = (note.flagged, note.draft.about.classId)
    guard !flagged.isEmpty else { return }
    inTurn { [self] in
      guard let words = try? await desk.door.rules.flaggedWords(flagged) else { return }
      tell(Rules.Told(words: words, undoes: nil)) { [desk] in
        for student in flagged { try? await desk.door.setFlagged(classId, studentId: student.id, flagged: false) }
      }
    }
  }

  // MARK: Undo

  /// Shows what was done, with its Undo, for as long as `tellsFor`.
  func tell(_ told: Rules.Told, undo: (@MainActor () async -> Void)? = nil) {
    (self.told, undoTold) = (told, undo)
    forgetting?.cancel()
    forgetting = Task { [weak self, tellsFor] in
      try? await Task.sleep(for: tellsFor)
      if !Task.isCancelled, self?.told == told { self?.told = nil }
    }
  }

  /// Undo on the message.
  func takeBack() {
    guard let told else { return }
    self.told = nil
    inTurn { [self] in
      if let undoTold { return await undoTold() }
      if let undone = try? await desk.door.rules.toldBack(told) { show(undone) }
    }
  }

  /// ⌘Z: the last change to this class's scores.
  func undo() {
    inTurn { [self, asked = desk.classId] in
      guard let classId = desk.classId, classId == asked, box == nil else { return }
      if let undone = try? await desk.door.undoLast(classId) { show(undone) }
    }
  }

  /// ⌘⇧Z: does again what the last ⌘Z took back.
  func redo() {
    inTurn { [self, asked = desk.classId] in
      guard let classId = desk.classId, classId == asked, box == nil else { return }
      if let redone = try? await desk.door.redoLast(classId) { show(redone) }
    }
  }

  /// Chooses the cell an undo or a redo changed, if it was one and is on screen: its own column, or its assessment's
  /// first when it was typed in the other view (as web/useChosen.ts does).
  private func show(_ undone: Door.Undone) {
    guard let cell = undone.cell, let sheet = shown?.sheet,
      sheet.rows.contains(where: { $0.student.id == cell.studentId }),
      let own = sheet.pieces.first(where: { $0.assessment.id == cell.assessmentId })?.columns.map({ $0.row?.rowId }),
      let first = own.first
    else { return }
    let rowId = own.contains(cell.rowId) ? cell.rowId : first
    let its = Door.Cell(classId: cell.classId, studentId: cell.studentId, assessmentId: cell.assessmentId)
    go(to: .score(ScoreAt(cell: its, rowId: rowId)))
  }
}
