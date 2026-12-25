import Observation
import TeacherKit

/// How the teacher has the tabs for every student, until FullVision is closed.
@MainActor @Observable
final class StudentChoices {
  var sort = Rules.CompetencySort.map
  var groupBy = Rules.GradesGrouping.category
  var filter = Rules.PieceFilter.all
  var withClass = false
  var said = Rules.SaidFilter.all
}

/// One visit to one student. The next one starts with every row closed, nothing narrowed, and every private word hidden.
@MainActor @Observable
final class StudentVisit {
  // The Overview.
  var filter = Rules.PieceFilter.all
  var competency: Door.CompetencyId?
  /// The piece a day led to, for a moment.
  var flashing: Door.AssessmentId?

  // Competencies.
  var open: [Door.CompetencyId] = []
  /// The boxes open in them to write an observation in.
  var notes: [Door.CompetencyId: Observing] = [:]
  /// The one whose level is being set by hand, and what is typed for it.
  var setting: LevelTyped?

  // Grades: one row is open at a time.
  var openPiece: Door.AssessmentId?

  // Work.
  static let allWork = Rules.WorkPicks(competency: "", category: "", show: .all, sort: .new)
  var picks = allWork

  // Observations: what narrows them, what is done to one and which private ones show, and the box for the next.
  var asks = Rules.NoteAsks(type: .all, line: "", search: "")
  let acts: NoteActs
  var note: Observing?

  // The Learner Profile.
  /// Nil for the term today is in.
  var term: Double?
  var isNoteShown = false
  /// The boxes open in it, with what is typed.
  var typing: [WordsTyped.Box: WordsTyped] = [:]
  /// The one closed last, whose Edit takes the keyboard.
  var left: WordsTyped.Box?
  var selfTyped: SelfTyped?
  var isRestOpen = false
  var isUnratedOpen = false

  /// The private notes showing, by key, on Competencies.
  private(set) var uncovered: Set<String> = []

  init(_ desk: Desk, _ classId: Door.ClassId) { acts = NoteActs(desk, classId) }

  /// A goal, a reflection, a level or a self-assessment typed and not saved. An observation is kept as it is typed.
  var isUnsaved: Bool {
    typing.values.contains(where: \.isChanged) || setting?.isChanged == true
      || selfTyped.map { $0.said != $0.start } == true
  }

  func toggle(note key: String) { uncovered.formSymmetricDifference([key]) }
  func toggle(row id: Door.CompetencyId) {
    if let at = open.firstIndex(of: id) { open.remove(at: at) } else { open.append(id) }
  }
}

/// A level being set by hand.
struct LevelTyped {
  let id: Door.CompetencyId
  var level: Int?
  var reason: String
  var problem: Rules.LevelProblem?
  private let was: (level: Int?, reason: String)
  var isChanged: Bool { level != was.level || reason != was.reason }
  /// There was one already, and it was only looked at.
  var isLeftAsItWas: Bool { was.level != nil && !isChanged }

  init(id: Door.CompetencyId, level: Int?, reason: String) {
    (self.id, self.level, self.reason, was) = (id, level, reason, (level, reason))
  }
}

/// A goal or a reflection being written.
struct WordsTyped {
  enum Box: Hashable { case goal(Door.CompetencyId), reflection(Door.CompetencyId) }

  var text: String
  var confidence: Double
  /// The list its competency was in as the box opened: with a goal or a reflection, or without.
  let isInSet: Bool
  private let was: (text: String, confidence: Double)
  var isChanged: Bool { text != was.text || confidence != was.confidence }

  init(text: String, confidence: Double = 0, isInSet: Bool = false) {
    (self.text, self.confidence, self.isInSet, was) = (text, confidence, isInSet, (text, confidence))
  }
}

/// A Core Competency's self-assessment being entered.
struct SelfTyped {
  let core: String
  let start: Door.SelfSaid
  var said: Door.SelfSaid
}
