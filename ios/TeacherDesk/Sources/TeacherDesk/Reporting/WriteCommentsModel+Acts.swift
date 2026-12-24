import Foundation
import SwiftUI
import TeacherKit

// What the page's buttons do (features/reporting/web/WritingPage.tsx).
extension WriteCommentsModel {
  private var isEarlier: Bool { card?.earlier.isEmpty == false }

  /// Nothing is left to approve: the button goes on to Print Reports.
  var isDone: Bool { page?.ready?.isAll == true && shown?.isStopped == false }

  /// ⌘ Return on an earlier report's comment does nothing: it is not the one that would be approved.
  var canApproveByKey: Bool { !isEarlier && shown != nil }

  func approve() {
    if isDone { return desk.isPrintingReports = true }
    does { [self] rules, place in
      guard let answer = try await rules.commentApproved(place) else { return }
      if !answer.stoppedBy.isEmpty { return settle(answer.stoppedBy) }
      if let next = answer.next { desk.commentOn = next } else if answer.offers { sheet = .review }
    }
  }

  /// Goes to what stops an approval, and rings it.
  private func settle(_ what: String) {
    (tab, visit.settling) = ("", what)
    let visit = visit
    Task {
      try? await Task.sleep(for: .milliseconds(1600))
      visit.settling = ""
    }
  }

  /// Suggested for Your Bank, on coming back to a class whose comments are all approved.
  func offerReview() async {
    guard sheet == nil, let report = page?.report,
      (try? await rules.readOffersReview(classId, report: report)) == true
    else { return }
    sheet = .review
  }

  func step(isDown: Bool) {
    guard let id = student?.id else { return }
    Task {
      let next = try? await rules.studentBeside(classId, studentId: id, isDown: isDown, isNarrowed: isNarrowed)
      if let next { desk.commentOn = next } else if isDown { desk.isPrintingReports = true }
    }
  }

  func openBank() {
    let (caret, picked) = (visit.typing?.caret ?? visit.caret, visit.picked)
    does { [self] rules, place in
      guard let start = try await rules.readBankStart(place, caret: Double(caret), box: picked) else { return }
      visit.caret = -1
      sheet = .bank(start.part, gap: start.gap)
    }
  }

  func openBank(on part: Rules.BankPart, for step: String = "") { sheet = .bank(part, gap: -1, step: step) }

  /// The Grader on one piece, for this student only.
  func grade(_ piece: String) {
    guard !isOpening, grading == nil, let id = student?.id else { return }
    isOpening = true
    Task {
      defer { isOpening = false }
      await leaveTyping()
      let place = Rules.GraderPlace(
        classId: classId, assessmentId: Door.AssessmentId(rawValue: piece), studentId: id, order: [id], byGroup: false,
        opened: nil, show: .all)
      guard let grader = await Grader.open(place, desk), student?.id == id else { return }
      grading = grader
      desk.finish = { [weak grader] in await grader?.finish() }
    }
  }

  func graded(_ grader: Grader) async {
    await grader.finish()
    guard let said = grader.told else { return }
    guard let change = said.change else { return told = Told(words: said.words, undo: nil) }
    told = Told(words: said.words) { grader.takeBack(change) }
  }

  func edit() {
    guard let student, editing == nil else { return }
    Task {
      await endTyping(isKept: true)
      guard let read = try? await rules.readEditStudent(classId, studentId: student.id), self.student?.id == student.id
      else { return }
      editing = StudentEdited(student.id, read, name: student.shortName)
    }
  }

  /// Whether a box shows as the one the teacher is in.
  func pick(_ box: Rules.BoxKey?) { if visit.picked != box { visit.picked = box } }

  func toggle(_ box: Rules.BoxKey) { if open.contains(box) { open.remove(box) } else { open.insert(box) } }
}
