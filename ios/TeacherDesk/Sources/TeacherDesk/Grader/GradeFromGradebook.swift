import TeacherKit

extension Rules.GraderPlace {
  /// Where a page asks the Grader to open.
  init(
    classId: Door.ClassId, assessmentId: Door.AssessmentId, studentId: Door.StudentId, order: [Door.StudentId],
    byGroup: Bool, opened: Door.GradeUnit?, show: Rules.WhoShown
  ) {
    self.init(
      classId: classId, assessmentId: assessmentId, studentId: studentId, order: order, byGroup: byGroup,
      opened: opened, show: show, run: nil, isFirst: false)
  }
}

/// The Gradebook opens the Grader on a score, and has the student it ended on when it closes.
extension GradebookModel {
  /// Opens it to step through the students on screen, once the score still being typed is saved.
  func grade(_ at: ScoreAt, fromResults: Bool = false) {
    guard early == nil, grading == nil else { return }
    gradedFrom = (at.rowId, !fromResults)
    (early, isTypingDown) = ([], false)
    leaveBox()
    inTurn { [self] in
      defer { early = nil }
      guard let rows = shown?.sheet.rows else { return }
      let quizFor = fromResults ? nil : at.cell.studentId
      desk.besideQuiz.column = at.rowId
      if await desk.opensQuiz(at.cell.classId, at.cell.assessmentId, on: quizFor) { return }
      let place = Rules.GraderPlace(
        classId: at.cell.classId, assessmentId: at.cell.assessmentId, studentId: at.cell.studentId,
        order: rows.map(\.student.id), byGroup: false, opened: nil, show: .all, run: nil, isFirst: false)
      let grader = await Grader.open(place, desk)
      grader?.early = early ?? []
      grader?.from = fromResults ? nil : onScreen(.score(at))
      if let grader { starts.start(grader) }
      grading = grader
    }
  }

  /// Grade This Assessment, on its title or in its Class Results: the first student on screen. Class Results leaves the
  /// chosen score alone, here and when the Grader closes.
  func gradeFromTop(_ assessmentId: Door.AssessmentId, fromResults: Bool = false) {
    guard let sheet = shown?.sheet, let classId = desk.classId, let first = sheet.rows.first else { return }
    let columns = sheet.pieces.first { $0.assessment.id == assessmentId }?.columns
    let cell = Door.Cell(classId: classId, studentId: first.student.id, assessmentId: assessmentId)
    let at = ScoreAt(cell: cell, rowId: columns?.first?.row?.rowId)
    if !fromResults { go(to: .score(at)) }
    grade(at, fromResults: fromResults)
  }

  /// Back from a quiz's page: the score of the student it ended on is chosen, where they are on the page.
  func backFromQuiz() {
    guard let back = desk.besideQuiz.back else { return }
    desk.besideQuiz.back = nil
    if shown?.place(of: .score(back)) != nil { go(to: .score(back)) }
  }

  /// A key pressed after the score was, and before the Grader is up, is for the Grader: typed in the grid it would be
  /// saved as a score of its own.
  func isForGrader(_ key: GridKey) -> Bool {
    if let grading { grading.early.append(key) } else { early?.append(key) }
    return grading != nil || early != nil
  }

  /// It has closed: the score of the student it ended on is chosen, in the column it opened from. Where their grade has
  /// taken them off the page, the score it opened from stays chosen.
  func graded(_ grader: Grader) {
    inTurn { [self] in
      // Another page may have taken this one's place: the box is saved all the same.
      await grader.finish()
      let place = grader.place
      await read()
      guard desk.classId == place.classId else { return }
      let cell = Door.Cell(classId: place.classId, studentId: grader.shown.endsOn, assessmentId: place.assessmentId)
      let at = ScoreAt(cell: cell, rowId: gradedFrom.rowId)
      if gradedFrom.isChosen, shown?.place(of: .score(at)) != nil { go(to: .score(at)) }
      guard let told = grader.told else { return }
      if let change = told.change {
        tell(Rules.Told(words: told.words, undoes: Rules.Undoes(change: change, takingBack: nil)))
      } else {
        say(told.words, at: at, isRefusal: true)
      }
    }
  }
}
