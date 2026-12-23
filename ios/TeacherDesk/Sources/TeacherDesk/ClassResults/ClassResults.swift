import Foundation
import Observation
import TeacherKit

/// Class Results, open beside the Gradebook. What it says is the page rules' (features/class-results/model/shown.ts):
/// this keeps whose results are open, how the teacher looks at them, and what is picked.
@MainActor @Observable
final class ClassResults {
  /// The work whose results are open.
  private(set) var openOn: Door.AssessmentId?
  /// What the panel says. It stays while the panel slides away.
  private(set) var shown: Rules.ResultsShown?
  private(set) var work: Rules.Work?
  /// Goes up each time it opens: the panel starts from its title, with nothing picked.
  private(set) var opening = 0

  private var look: Rules.ResultsLook?
  private var picked: String?
  /// The same work in the teacher's other classes, once it is found.
  private var copies: [Rules.WorkCopy] = []
  /// The average that opened it, by its column.
  private var opener: Int?

  /// Gives the keyboard back to what opened it.
  @ObservationIgnored var giveBack: @MainActor () -> Void = {}

  /// Opens a piece of work's results. The average that opened them puts them away.
  func toggle(_ work: Rules.Work, from average: Int? = nil, _ desk: Desk) async {
    if openOn == work.assessmentId, average != nil, average == opener { return close() }
    // How they are looked at holds for the same work.
    let isSame = self.work?.assessmentId == work.assessmentId
    let look = isSame ? look : nil
    if !isSame { copies = [] }
    guard let now = await answer(work, look, nil, desk) else { return }
    (self.work, self.look, picked, shown) = (work, look, nil, now)
    (openOn, opener) = (work.assessmentId, average)
    opening += 1
    Task { await findCopies(work, desk) }
  }

  /// Other classes load after the rest is on screen. Offline, they are left out.
  private func findCopies(_ work: Rules.Work, _ desk: Desk) async {
    let found = try? await desk.door.findCopies(work.classId, assessmentId: work.assessmentId)
    guard let found, found != copies, self.work == work else { return }
    copies = found
    await read(desk)
  }

  func close() {
    guard openOn != nil else { return }
    openOn = nil
    giveBack()
  }

  /// Reads them as they now are. Work that has gone takes its results with it. An answer to an older question is dropped.
  func read(_ desk: Desk) async {
    guard let work, openOn != nil else { return }
    let asked = (openOn, look, picked, copies)
    let now = await answer(work, look, picked, desk)
    guard !Task.isCancelled, asked == (openOn, look, picked, copies) else { return }
    if let now { shown = now } else { openOn = nil }
  }

  private func answer(_ work: Rules.Work, _ look: Rules.ResultsLook?, _ picked: String?, _ desk: Desk) async
    -> Rules.ResultsShown?
  {
    (try? await desk.door.rules.resultsAt(
      work.classId, assessmentId: work.assessmentId, look: look, key: picked, copies: copies)) ?? nil
  }

  /// Lists the students in a part of a chart. The same again, or nil, brings Below Proficient back.
  func pick(_ part: String?, _ desk: Desk) {
    picked = part == shown?.picked ? nil : part
    Task { await read(desk) }
  }

  func look(_ next: Rules.ResultsLook, _ desk: Desk) {
    (look, picked) = (next, nil)
    Task { await read(desk) }
  }
}
