import Foundation
import TeacherKit

/// A question a menu asks first, and what Yes does.
struct MenuQuestion {
  let question: Rules.Question
  let yes: @MainActor () async -> Void
}

/// The menus on a score and on a title. Their lines, and what a line does, are the page rules' (model/menuActs.ts).
extension GradebookModel {
  /// The menu on a score, as the cell is now.
  func cellMenu(at score: ScoreAt) async -> MenuAsked {
    guard let groups = try? await desk.door.rules.cellMenuAt(score.cell) else { return MenuAsked() }
    return MenuAsked(groups)
  }

  func choose(_ action: Rules.CellAction, at score: ScoreAt) {
    inTurn { [self] in
      guard let shown, let chose = try? await desk.door.rules.cellChose(score.cell, action: action) else { return }
      if !chose.words.isEmpty { say(chose.words, at: score, isRefusal: true) }
      if let told = chose.told { tell(told) }
      if chose.observes {
        observe(score.cell.classId, [score.cell.studentId], score.cell.assessmentId, isList: false)
      }
      guard chose.opensBox, let view = choices?.view,
        let pressed = try? await desk.door.rules.keyPressed(view, cell: score.cell, rowId: score.rowId, key: nil)
      else { return }
      await took(pressed, score, on: shown)
    }
  }

  /// A Class Average was pressed: its Class Results open, or close again.
  func pressAverage(_ column: Int) {
    guard let work = shown?.work(under: column) else { return }
    inTurn { [self] in await results.toggle(work) }
  }

  /// Mark Missing or Mark Excused in Class Results, on everyone listed as Unmarked: the title menu's own marking, for
  /// those students. A score still being typed is saved first, so it is left alone.
  func markUnmarked(_ action: Rules.TitleAction) {
    leaveBox()
    inTurn { [self] in
      guard let work = results.work, let list = results.shown?.lists.first(where: \.hasMarking) else { return }
      let unmarked = Rules.Work(
        classId: work.classId, assessmentId: work.assessmentId, shown: list.students.map(\.student.id))
      _ = await choose(action, on: unmarked)
    }
  }

  /// Record an Observation for These, under a list in Class Results.
  func observeListed(_ students: [Door.StudentId]) {
    guard let work = results.work else { return }
    observe(work.classId, students, work.assessmentId, isList: true)
  }

  /// The card on the average under a column. None where the results are open.
  func averageCard(_ column: Int) async -> Rules.AverageCardShown? {
    guard let work = shown?.work(under: column), work.assessmentId != results.openOn else { return nil }
    return try? await desk.door.rules.averageCardAt(work.classId, assessmentId: work.assessmentId)
  }

  /// The menu on a title, with the class's average by View Class Results.
  func titleMenu(_ work: Rules.Work) async -> MenuAsked {
    guard let menu = try? await desk.door.rules.titleMenuAt(work) else { return MenuAsked() }
    let average = menu.average.isEmpty ? "" : "\(Rules.GradebookLabels.averageShort) \(menu.average)"
    return MenuAsked(menu).with(average, beside: Rules.TitleAction.results.rawValue)
  }

  /// Return 3 Graded, under a title in Competencies. Its words name no one, so it asks first and says who.
  func askReturn(_ work: Rules.Work) {
    inTurn { [self] in
      guard let question = try? await desk.door.rules.returnAsked(work) else { return }
      asked = MenuQuestion(question: question) { [desk] in _ = try? await desk.door.rules.returnConfirmed(work) }
    }
  }

  /// Does a line of a title's menu. Answers the page of today's FullVision it opens: Edit Assessment Details
  /// and Print.
  func choose(_ action: Rules.TitleAction, on work: Rules.Work) async -> URL? {
    guard let chose = try? await desk.door.rules.titleChose(work, action: action) else { return nil }
    if let told = chose.told { tell(told) }
    if let question = chose.question {
      asked = MenuQuestion(question: question) { [self] in
        if let told = try? await desk.door.rules.titleConfirmed(work, action: action) { tell(told) }
      }
    }
    switch chose.opens {
    case .grade: gradeFromTop(work.assessmentId)
    case .results: await results.open(work)
    case .edit: return work.details
    case .print: return work.printed
    case nil: break
    }
    return nil
  }
}

extension Rules.Work {
  /// Its own page, in today's FullVision.
  var page: URL { inAssignments("open") }
  /// Its Edit Assessment Details there.
  var details: URL { inAssignments("edit") }
  /// Its own print box there.
  var printed: URL { inAssignments("print") }

  fileprivate func inAssignments(_ ask: String) -> URL {
    Today.at(
      "/assignments",
      [URLQueryItem(name: "course", value: classId.rawValue), URLQueryItem(name: ask, value: assessmentId.rawValue)])
  }
}
