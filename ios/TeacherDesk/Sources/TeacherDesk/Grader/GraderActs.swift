import TeacherKit

/// What can be pressed in the Grader, and Undo. Each is the page rules' to say and to save (features/grader/model/act.ts).
extension Grader {
  /// Does what a press asks, for the student it was pressed on. The box being typed in is saved first: Missing would
  /// lock it.
  func act(_ cell: Door.Cell, _ rule: @escaping (Rules, Door.Cell) async throws -> Rules.GraderTold?) {
    leave()
    change { [self] in
      tell(try? await rule(rules, cell))
      await readAgain()
    }
  }

  func change(_ work: @escaping @MainActor () async -> Void) {
    changing += 1
    inTurn { [self] in
      defer { changing -= 1 }
      await work()
    }
  }

  private func press(on row: Door.RowId, for cell: Door.Cell) {
    let isLine = card(row)?.own?.lines.contains { $0.studentId == cell.studentId } == true
    focus = isLine ? .line(row, cell.studentId) : .card(row)
    pressed = Pressed(row: row, cell: cell, times: (pressed?.times ?? 0) + 1)
  }

  func pick(_ level: Double, on row: Door.RowId, for cell: Door.Cell) {
    press(on: row, for: cell)
    // A level given while a recording plays marks that moment on the criterion.
    let isGiven = card(row)?.levels.contains { $0.key == level && $0.isChosen } == false
    let given = Given(level: level, row: row, cell: cell)
    show(given)
    act(cell) { [self] in
      do {
        let told = try await $0.levelPicked($1, rowId: row, key: level)
        settled(given)
        if told == nil { await work.listening.hears(levelOn: row, isGiven: isGiven) }
        return told
      } catch {
        // It comes off again, and the page says so.
        settled(given)
        return try await $0.notSaved()
      }
    }
  }

  func pick(sign: Int, on row: Door.RowId, for cell: Door.Cell) {
    press(on: row, for: cell)
    act(cell) { try await $0.plusMinusPicked($1, rowId: row, sign: sign) }
  }

  /// The keyboard stays on the box when it was there already.
  func tick(_ check: Rules.CardCheck, on row: Door.RowId, for cell: Door.Cell) {
    if focus != .check(check.id) { focus = .card(row) }
    act(cell) { try await $0.boxTicked($1, rowId: row, checkId: check.id, isOn: !check.isTicked) }
  }

  func pick(_ status: Door.Status, for cell: Door.Cell) {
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

  /// Goes to a student named on the page: a member graded separately, one whose work waits, or one with the same photo.
  func go(to student: Door.StudentId) {
    leave()
    inStep { [self] in await open(on: student) }
  }

  /// Another member's own work, or the first try's, beside the same grade.
  func showWork(of student: Door.StudentId) { change(place: \.studentId, to: student) }
  func showWork(isFirst: Bool) { change(place: \.isFirst, to: isFirst) }

  private func change<Part: Sendable>(
    place part: WritableKeyPath<Rules.GraderPlace, Part> & Sendable, to now: Part
  ) {
    leave()
    inTurn { [self] in
      var next = place
      next[keyPath: part] = now
      await load(next)
    }
  }

  /// ‹ or › clicked. Keys pressed before it go first: they are for the student it leaves. The arrows don't take the
  /// keyboard: when a box loses it straight after a key, SwiftUI puts back what the box held before that.
  func click(_ way: KeyPath<Rules.GraderBar, Rules.GraderStep> & Sendable) {
    if let keys { keys.click { [self] in step(way) } } else { step(way) }
  }

  /// Goes to the student before or after, once the box is saved.
  func step(_ way: KeyPath<Rules.GraderBar, Rules.GraderStep>) {
    countsTwice = true
    leave()
    inStep { [self] in if let elsewhere = await read(way == \.next ? 1 : -1) { await go(elsewhere) } }
  }

  /// In a run through the Inbox it goes on into the next piece, or back into the one before, and ends in All Caught Up.
  private func go(_ step: Rules.GraderStep) async {
    if step.isFinish {
      caughtUp = try? await rules.caughtUp(place)
    } else if let piece = step.piece {
      for way in [1, -1] {
        guard let beside = (try? await rules.pieceBeside(place, way: way)) ?? nil, beside.assessmentId == piece else {
          continue
        }
        // Mark Up is away on another piece, and its work is seen afresh.
        work.beginPiece()
        return await load(beside)
      }
    } else if let student = step.studentId {
      await open(on: student)
    }
  }

  /// Return N Graded there: every grade waiting on the run's pieces, the whole class's. Then the Grader closes.
  func returnRun() {
    guard let question = caughtUp?.question else { return close() }
    asked = MenuQuestion(grader: question) { [self] in
      try? await rules.runReturned(place)
      caughtUp = nil
      close()
    }
  }

  /// Show: ‹ and › go through these from now on. A student who isn't one of them gives way to the first who is.
  func go(through choice: Rules.WhoChoice) {
    leave()
    inStep { [self] in await open(on: choice.opens, show: choice.show) }
  }

  /// What may bring another student: the keys wait for it.
  private func inStep(_ work: @escaping @MainActor () async -> Void) {
    stepping += 1
    inTurn { [self] in
      await work()
      stepping -= 1
      if isBehind { await readAgain() }
      if !isBehind { letGo() }
    }
  }

  /// Unsubmit asks first, and then puts back the work it asked about.
  func unsubmit(_ cell: Door.Cell) {
    leave()
    inTurn { [self] in
      // It reads the comments pinned to the writing first: they go for good.
      guard let asks = (try? await rules.unsubmitAsked(cell)) ?? nil else { return }
      let words = MenuQuestion.Words(
        title: asks.title, message: asks.message, yes: Rules.GraderLabels.unsubmit, isDanger: asks.isDanger,
        no: Rules.GraderLabels.keepIt)
      asked = MenuQuestion(question: words) { [self] in
        try? await desk.door.unsubmit(cell)
        await read()
      }
    }
  }

  // MARK: Return

  /// Return, Return & Next, Return N Graded or Take Back, for the page it was pressed on. Some ask first.
  func give(_ action: Rules.ReturnAction, on page: Rules.GraderPlace) {
    leave()
    inStep { [self] in
      if action == .revise || action == .takeBackRevision { return await revise(action, on: page) }
      guard let done = try? await rules.returnChose(page, action: action) else { return }
      guard let question = done.question else { return await gave(done) }
      asked = MenuQuestion(grader: question) { [self] in
        inStep { [self] in if let done = try? await rules.returnAgreed(page, action: action) { await gave(done) } }
      }
    }
  }

  /// Ask for the File: Return for Revision with What to Fix filled in, to change.
  func revise(asking whatToFix: String) {
    leave()
    inStep { [self] in await revise(.revise, on: place, asking: whatToFix) }
  }

  /// Return for Revision asks what to fix first. Its Take Back goes at once.
  private func revise(
    _ action: Rules.ReturnAction, on page: Rules.GraderPlace, asking whatToFix: String = ""
  ) async {
    guard let cell = (try? await rules.cellNow(page)) ?? nil else { return }
    if action == .revise {
      revising = Revising(cell: cell, whatToFix: whatToFix, choices: (try? await rules.reviseChoices(cell)) ?? [])
    } else {
      let said = (try? await desk.door.takeBackRevision(cell)) ?? ""
      tell((try? await rules.told(said)) ?? nil)
      await load(place)
    }
  }

  private func gave(_ done: Rules.GraderReturned) async {
    tell(done.told)
    if isInComment { focus = .page }
    if let next = done.opens { await go(next) } else { await load(place) }
  }

  func close() {
    leave()
    inTurn { [self] in isDone = true }
  }

  // MARK: Undo

  var canUndo: Bool { hasUndo || changing > 0 || typed != nil || isInComment }

  /// Takes back the last change made here, and shows whose it was. Or does again what the last Undo took back. A box
  /// being typed in has its own, and the comment's always.
  func undo(again isRedo: Bool = false) {
    // With no editor of the grades', it is a note on the work that is typed in.
    if isTyped || isInComment || editor == nil, let box = typedIn?.undoManager {
      return isRedo ? box.redo() : box.undo()
    }
    change { [self] in
      let (door, classId) = (desk.door, place.classId)
      await show(
        try? await (isRedo ? door.redoSince(classId, since: since) : door.undoSince(classId, since: since)))
    }
  }

  /// Undo on what is said.
  func takeBack(_ change: Door.ChangeId) {
    leave()
    self.change { [self] in await show(try? await desk.door.undoChange(change)) }
  }

  private func show(_ undone: Door.Undone??) async {
    let undone = undone ?? nil
    if undone != nil { told = nil }
    if let student = try? await rules.shownAfter(place, undone: undone) {
      await open(on: student)
    } else {
      await load(place)
    }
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
