import Foundation
import TeacherKit

private typealias Labels = Rules.StudentLabels

/// Where the page's tabs lead, what opens over them, and what they save.
extension StudentModel {
  private var rules: Rules { desk.door.rules }
  var student: Door.Student? { shown?.student }
  /// "Ana".
  var name: String { student?.shortName ?? "" }
  /// That there is none of something is said only of a class known to be whole.
  var isWhole: Bool { onScreen.map { $0.notice == nil } ?? false }

  // MARK: Ways

  /// An assessment's card in Assignments, at this student.
  func openAssessment(_ id: Door.AssessmentId) {
    desk.openWork(WorkLink(classId: classId, open: id, student: student?.id))
  }

  func openGradebook() {
    desk.narrowing = nil
    desk.place = .page(.gradebook)
  }

  func openSettings(_ tab: String) { desk.place = .classSettings(classId, tab: tab) }

  func writeComments() {
    desk.commentOn = student?.id
    desk.isPrintingReports = false
    desk.place = .page(.reporting)
  }

  /// Observations, at this note.
  func openNote(_ id: Door.ObservationId) {
    asked = id
    choose(.evidence)
  }

  /// The Grader on one piece, for this student only. The second click of a double can come before it is up.
  func grade(_ assessmentId: Door.AssessmentId) {
    guard !isOpening, grading == nil, let id = student?.id else { return }
    isOpening = true
    Task {
      defer { isOpening = false }
      let place = Rules.GraderPlace(
        classId: classId, assessmentId: assessmentId, studentId: id, order: [id], byGroup: false, opened: nil,
        show: .all)
      guard let grader = await Grader.open(place, desk), desk.place == .student(id) else { return }
      grading = grader
      // Quitting and signing out save the box being typed in.
      desk.finish = { [weak grader] in await grader?.finish() }
    }
  }

  /// The Grader has closed. What it says of a grade returned from it shows on the page.
  func graded(_ grader: Grader) async {
    await grader.finish()
    guard let told = grader.told else { return }
    guard let change = told.change else { return say(told.words, undo: nil) }
    say(told.words) { grader.takeBack(change) }
  }

  /// A box to write observations of this student in and, when it is given, of one competency.
  func noteBox(on line: Door.RowId? = nil) async -> Observing? {
    guard let id = student?.id else { return nil }
    let about = Rules.Subject(classId: classId, studentIds: [id], workId: nil, canChange: false)
    return await Observing.open(about, desk, staysOpen: true, on: line)
  }

  /// Opens the box in a competency's row, or puts it away. What is typed in it waits.
  func toggleBox(_ inside: Rules.OpenCompetency) async {
    let visit = visit
    if visit.notes.removeValue(forKey: inside.id) != nil { return }
    visit.notes[inside.id] = await noteBox(on: inside.mapLineId)
    visit.notes[inside.id]?.takeKeyboard()
  }

  /// Says who has been flagged from a box, with Undo.
  func tellFlagged(_ note: Observing) async {
    let flagged = note.flagged
    guard !flagged.isEmpty, let words = try? await rules.flaggedWords(flagged) else { return }
    note.forgetFlagged()
    say(words) { [desk, classId] in
      Task {
        for one in flagged { try? await desk.door.setFlagged(classId, studentId: one.id, flagged: false) }
      }
    }
  }

  func edit() {
    guard let id = student?.id, editing == nil else { return }
    Task {
      guard let read = try? await rules.readEditStudent(classId, studentId: id), desk.place == .student(id) else {
        return
      }
      editing = StudentEdited(id, read, name: name)
    }
  }

  /// Put away with changes in it, Edit Student can be brought back as it was.
  func edited(_ edited: StudentEdited) {
    guard !edited.isDone, edited.isChanged, student?.id == edited.studentId else { return }
    say("Changes to \(edited.name) not saved") { [weak self] in self?.editing = edited }
  }

  /// The student's own page, on a drawing of their phone.
  func preview() {
    guard let student, previewing == nil else { return }
    previewing = StudentPreview(desk, classId, student)
  }

  // MARK: Saving

  static let typed = "student"

  /// What is typed on the page and not saved is asked about before the page, the student or the app goes.
  func keepUnsaved(_ isUnsaved: Bool) {
    desk.keepUnsaved(Self.typed, isKept: isUnsaved)
    if isUnsaved {
      desk.mayLeave = { [weak self] was in
        guard let self, desk.placed != was, desk.unsaved.contains(Self.typed), case .student(let id) = was,
          page(of: id) != nil
        else { return }
        desk.hold(at: was, for: Self.typed)
      }
    }
  }

  private func takeBackLast() { Task { try? await rules.takeBackLast() } }

  func openSetting(_ inside: Rules.OpenCompetency) {
    let set = inside.byHand.set
    visit.setting = LevelTyped(id: inside.id, level: set?.level, reason: set?.reason ?? "")
  }

  func saveLevel() async {
    guard let typed = visit.setting, let id = student?.id else { return }
    let visit = visit
    // Saved unchanged, it only closes: a newer one may have come from another device.
    guard !typed.isLeftAsItWas else { return visit.setting = nil }
    do {
      let problem = try await rules.levelSaved(
        classId, studentId: id, id: typed.id, level: typed.level, reason: typed.reason)
      if problem == nil { visit.setting = nil } else { visit.setting?.problem = problem }
    } catch { visit.setting?.problem = .failed }
  }

  func clearLevel(_ competency: Door.CompetencyId) async {
    guard let id = student?.id else { return }
    visit.setting = nil
    if (try? await rules.levelCleared(classId, studentId: id, id: competency)) == true {
      say(Labels.clearOverride, undo: takeBackLast)
    }
  }

  func saveGoal(_ competency: Door.CompetencyId, _ text: String) async {
    guard let id = student?.id else { return }
    let (visit, typed) = (visit, visit.typing.removeValue(forKey: .goal(competency)))
    do {
      if try await rules.goalSaved(classId, studentId: id, id: competency, typed: text) {
        say(Labels.goalRemoved, undo: takeBackLast)
      }
    } catch {
      // Still in its box.
      if visit.typing[.goal(competency)] == nil { visit.typing[.goal(competency)] = typed }
    }
  }

  func saveReflection(_ competency: Door.CompetencyId, _ typed: WordsTyped) async {
    guard let id = student?.id else { return }
    let visit = visit
    visit.typing[.reflection(competency)] = nil
    do {
      _ = try await rules.reflectionSaved(
        classId, studentId: id, id: competency, words: typed.text, confidence: typed.confidence)
    } catch { if visit.typing[.reflection(competency)] == nil { visit.typing[.reflection(competency)] = typed } }
  }

  /// `said` is nil for Clear. With nothing changed there is nothing of the teacher's to save.
  func saveSelf(_ core: String, term: Double?, _ said: Door.SelfSaid?) async {
    guard let id = student?.id, let typed = visit.selfTyped else { return }
    let visit = visit
    visit.selfTyped = nil
    guard said != typed.start else { return }
    do {
      _ = try await rules.selfAssessmentSaved(classId, studentId: id, term: term, core: core, entered: said)
    } catch { if visit.selfTyped == nil { visit.selfTyped = typed } }
  }
}
