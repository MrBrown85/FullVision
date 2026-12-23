import Foundation
import StudentAPI

/// One class, as the server sent it. Results arrive worked out and worded: nothing here works out a grade.
struct ClassPage {
  let reply: PageReply
  let today: Day
  /// What each piece takes and what is in, and what the teacher wants revised. nil when the server did not say.
  let work: WorkReply?
  let feedback: FeedbackReply?
  /// The pieces the student's group does One per Group.
  let groups: GroupWorkReply?
  var isIn: WhatIsIn { WhatIsIn(work: work, feedback: feedback, groups: groups) }

  var enrollment: String { reply.student.enrollment_id }
  var name: String { reply.course.name }
  /// The pieces another app can share photos or PDFs onto, for FullVision's share sheet.
  var shareable: [Shelf.Piece] {
    pieces.filter {
      $0.takesWork && ($0.takes.photos || $0.takes.files) && [.toDo, .missing, .revise].contains($0.stand)
    }
    .map {
      Shelf.Piece(
        id: $0.id, title: $0.title, course: name, enrollment: enrollment,
        due: $0.due.map { "Due " + $0.withWeekday } ?? "", revise: $0.stand == .revise, photos: $0.takes.photos,
        files: $0.takes.files)
    }
  }
  var block: String { Self.blockWords(reply.course.block) }
  var learning: Learning? { reply.results?.learning }
  /// Missing work counts as 0 in a class with a course %; a Proficiency class leaves it out of a level.
  var missingCountsAsZero: Bool { reply.course.grading_system != "proficiency" }
  /// The teacher turned on Reflect on Feedback for this class.
  var reflectOn: Bool { feedback?.reflect_on_feedback == true }

  /// The work still to hand in.
  var toDoCount: Int { toDo.filter { $0.stand != .handedIn }.count }
  var comingUpCount: Int { comingUp.filter { $0.stand != .handedIn }.count }

  /// Every piece the server worked out, newest first, as the web page lists them.
  let pieces: [Piece]

  init(reply: PageReply, today: Day, work: WorkReply? = nil, feedback: FeedbackReply? = nil) {
    self.init(reply: reply, today: today, isIn: WhatIsIn(work: work, feedback: feedback))
  }

  init(reply: PageReply, today: Day, isIn: WhatIsIn) {
    (self.reply, self.today, work, feedback, groups) = (reply, today, isIn.work, isIn.feedback, isIn.groups)
    let taken = Dictionary((work?.send_work == true ? work?.assessments ?? [] : []).map { ($0.id, $0) }) { a, _ in a }
    let asked = Dictionary((feedback?.assessments ?? []).map { ($0.id, $0) }) { a, _ in a }
    let befores = isIn.feedback?.results?.before.additionalProperties ?? [:]
    // A group of one is no group, and a reply of the wrong shape reads as none (shared/student-view.ts, groupsBy).
    let grouped = Dictionary((groups?.assessments ?? []).filter { $0.members >= 2 }.map { ($0.id, $0) }) { a, _ in a }
    var pieces = reply.assessments
      .compactMap { a in
        reply.results?.pieces.additionalProperties[a.id].map {
          Piece(
            assessment: a, result: $0, work: taken[a.id], revision: asked[a.id]?.revision, group: grouped[a.id],
            reflection: asked[a.id]?.reflection, before: befores[a.id], marks: asked[a.id]?.marks)
        }
      }
      .enumerated()
      .sorted { x, y in
        let (a, b) = (x.element.listedOn, y.element.listedOn)
        return a == b ? x.offset < y.offset : a > b
      }
      .map(\.element)
    if let plan = Self.plan(feedback?.last_plan, pieces), let at = pieces.firstIndex(where: { $0.id == plan.piece }) {
      pieces[at].plan = plan
    }
    self.pieces = pieces
  }

  func piece(_ id: String) -> Piece? { pieces.first { $0.id == id } }

  /// Reflect on Feedback opens only on work that came back with a result, while the class has it on (s/reflect.ts).
  func canReflect(_ piece: Piece) -> Bool {
    reflectOn && piece.stand == .back && !piece.result.result.text.isEmpty
  }

  /// Your Plan From Last Time: the plan from the student's latest reflection goes on the piece still to do that is due
  /// soonest on or after the day it was made, never the piece it was made on (shared/student-view.ts, planFor).
  static func plan(_ last: LastPlan?, _ pieces: [Piece]) -> Plan? {
    let words = last?.plan?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
    guard let last, !words.isEmpty, let made = last.sent_at.map({ String($0.prefix(10)) }), !made.isEmpty else {
      return nil
    }
    let next = pieces.filter { $0.result.kind == .due && $0.id != last.assessment_id }
      .compactMap { p in (p.assessment.due_date ?? p.assessment.date).map { (p, String($0.prefix(10))) } }
      .filter { $0.1 >= made }
      .min { $0.1 < $1.1 }
    guard let next else { return nil }
    let from = pieces.first { $0.id == last.assessment_id }?.title ?? ""
    return Plan(piece: next.0.id, text: words, from: from)
  }

  /// Work due today or earlier, or with no due date, Missing, and to revise: revisions first, then the oldest due date.
  /// Work handed in stays in its place until it comes back (docs/decisions/2026-12-04-handed-in-stays.md).
  var toDo: [Piece] { onAssignments.filter { !isLater($0) } }
  /// Work due after today, soonest first.
  var comingUp: [Piece] { onAssignments.filter(isLater) }
  /// My Learning's list: what is in and waiting, then what came back, Excused and Missing.
  var listed: [Piece] {
    pieces.filter { $0.stand == .handedIn } + pieces.filter { [.back, .excused, .missing].contains($0.stand) }
  }

  /// What the teacher asked to be revised, by name.
  func toRevise(_ piece: Piece) -> [String] {
    let asked = piece.revision?.criterion_ids ?? []
    return reply.rubrics.first { $0.id == piece.assessment.rubric_id }?.criteria.filter { asked.contains($0.id) }.map(
      \.name) ?? []
  }

  private func isLater(_ piece: Piece) -> Bool {
    !piece.isMissing && piece.revision == nil && (piece.due ?? today) > today
  }
  private var onAssignments: [Piece] {
    pieces.filter { [.toDo, .missing, .revise, .handedIn].contains($0.stand) }.enumerated()
      .sorted { x, y in
        let (a, b) = (x.element, y.element)
        if (a.stand == .revise) != (b.stand == .revise) { return a.stand == .revise }
        return a.soonness == b.soonness ? x.offset < y.offset : a.soonness < b.soonness
      }
      .map(\.element)
  }

  static func blockWords(_ block: String?) -> String {
    guard let block, !block.isEmpty else { return "" }
    return block.localizedCaseInsensitiveContains("block") ? block : "Block " + block
  }
}

struct Piece: Identifiable {
  enum Stand { case toDo, missing, handedIn, revise, back, excused }

  let assessment: Assessment
  let result: PieceResult
  /// What it takes and what is in. nil when the class takes no work.
  var work: Work?
  var revision: Revision?
  /// Done One per Group: how many are in the group, and whether its work is in. Counts only, never a name.
  var group: GroupWork?
  /// The student's reflection on its feedback, and the teacher's answers.
  var reflection: Reflection?
  /// Your Plan From Last Time, on the piece it goes on.
  var plan: Plan?
  /// A returned revision's Compare Versions, as the server worked it out.
  var before: Before?
  /// How much the teacher marked on the student's pages, once the work came back.
  var marks: MarksCount?

  var id: String { assessment.id }
  var title: String { assessment.title }
  var due: Day? { Day(assessment.due_date) }
  var isMissing: Bool { stand == .missing }
  var isLate: Bool { assessment.status == "LATE" || (stand == .handedIn && work?.sent?.is_late == true) }

  /// Where it stands with the student (s/page-view.ts). Work in is Handed In until it comes back, a revision the teacher
  /// wants is the student's to do again, and Missing and Excused stay the teacher's word.
  var stand: Stand {
    // A group's work is in once anyone in it has sent it: the piece is in for every member (shared/student-view.ts).
    let sent = work?.sent != nil || group?.sent == true
    if result.kind != .missing, result.kind != .excused, let state = revision?.state {
      if state == "open" { return .revise }
      if state == "sent" { return .handedIn }
    }
    switch result.kind {
    case .due: return sent ? .handedIn : .toDo
    case .missing: return sent ? .handedIn : .missing
    case .excused: return .excused
    case .back: return .back
    }
  }

  /// The kinds of work it takes now; none once it is closed. A server that does not say takes photos and writing.
  var takes: WaysIn {
    guard let work, work.open, work.students_send != "nothing" else {
      return WaysIn(photos: false, files: false, writing: false)
    }
    guard let kinds = work.takes else {
      return WaysIn(photos: true, files: work.students_send == "photos_files", writing: true)
    }
    return WaysIn(photos: kinds.photos, files: kinds.files, writing: kinds.writing)
  }
  var takesWork: Bool { takes.photos || takes.files || takes.writing }
  /// It takes a recording or a link: Your Recording has it, open or not.
  var takesSound: Bool { work?.takes.map { $0.recording || $0.link } ?? false }
  /// Its last day to hand in has passed.
  var isClosed: Bool {
    guard let work, work.students_send != "nothing" else { return false }
    return !work.open && (stand == .toDo || stand == .missing)
  }
  var closedWords: String { Day(work?.closes_on).map { "Closed " + $0.short } ?? "Closed" }
  /// "Dec 4, 12:11 PM"
  var sentAt: String { Day.moment(work?.sent?.sent_at).map(Day.withTime) ?? "" }
  var level: Int { result.result.level ?? 0 }

  /// A comment, a result or a row with something said in it: Your Feedback has something to show.
  var hasFeedback: Bool {
    if result.kind == .missing { return false }
    if result.feedbackOnly { return stand != .revise }
    return result.kind != .due && (!result.result.text.isEmpty || !result.comment.isEmpty || result.rubric != nil)
  }

  fileprivate var listedOn: String { String((assessment.due_date ?? assessment.date ?? "").prefix(10)) }
  fileprivate var soonness: String { listedOn.isEmpty ? "9999-12-31" : listedOn }

  /// The line under its title: "Returned Dec 8 · Late".
  func standing(countsAsZero: Bool) -> String {
    if stand == .handedIn {
      return [sentAt.isEmpty ? nil : "Handed In " + sentAt, "Waiting for Feedback"].joinedByDots
    }
    switch result.kind {
    case .missing:
      return [due.map { "Due " + $0.short }, countsAsZero ? "Counts as 0 Until Handed In" : nil].joinedByDots
    case .excused where result.result.text.isEmpty:
      return ""
    default:
      return [
        cameBack, result.updated ? result.result.was.map { "was " + $0 } : nil, isLate ? "Late" : nil,
        isExcused ? "Excused" : nil,
      ]
      .joinedByDots
    }
  }

  var isExcused: Bool { result.kind == .excused }

  /// The line under the title on Your Feedback.
  var feedbackLine: String {
    result.feedbackOnly ? "No Grade Yet" : [cameBack, isExcused ? "Excused" : nil].joinedByDots
  }

  private var cameBack: String? {
    if result.updated, let day = Day(result.updatedAt) ?? Day(assessment.returned_at) { return "Updated " + day.short }
    return Day(assessment.returned_at).map { "Returned " + $0.short }
  }
}

extension [String?] {
  fileprivate var joinedByDots: String { compactMap(\.self).filter { !$0.isEmpty }.joined(separator: " · ") }
}

/// The kinds of work a piece takes: photos, files and writing.
struct WaysIn: Hashable {
  let photos: Bool
  let files: Bool
  let writing: Bool
}

/// The student's own plan from a reflection, and the title of the piece it was made on.
struct Plan: Equatable {
  let piece: String, text: String, from: String
}

/// What each piece takes and what is in, what the teacher wants revised, and the group pieces. nil: the server did not
/// say, so what was there before stays.
struct WhatIsIn {
  var work: WorkReply?
  var feedback: FeedbackReply?
  var groups: GroupWorkReply?

  func or(_ before: WhatIsIn) -> WhatIsIn {
    WhatIsIn(work: work ?? before.work, feedback: feedback ?? before.feedback, groups: groups ?? before.groups)
  }
}
