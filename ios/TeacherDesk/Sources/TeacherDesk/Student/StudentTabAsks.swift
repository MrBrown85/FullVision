import Foundation
import TeacherKit

/// What one tab is read for, and the read. It is asked again when what it is asked for changes.
struct StudentTabAsk<Answer> {
  let asked: [AnyHashable]
  let read: @MainActor () async throws -> Answer
}

/// The first answer of a tab, which came with the page's own, so the two are drawn at once.
struct StudentTabFirst {
  struct Asked: Equatable {
    let version: Int
    let student: Door.StudentId
    let of: [AnyHashable]
  }

  let asked: Asked
  let answer: Any
}

/// Each tab is one answer of the page rules'.
extension StudentModel {
  private var rules: Rules { desk.door.rules }

  func overview(of id: Door.StudentId, _ visit: StudentVisit, _ isWhole: Bool) -> StudentTabAsk<Rules.OverviewTab> {
    let (filter, picked) = (visit.filter, visit.competency)
    return StudentTabAsk(asked: [filter, picked, isWhole]) { [rules, classId] in
      try await rules.readOverviewTab(
        classId, studentId: id, filter: filter, competency: picked?.rawValue ?? "", isWhole: isWhole)
    }
  }

  func competencies(
    of id: Door.StudentId, _ visit: StudentVisit, _ isWhole: Bool
  ) -> StudentTabAsk<Rules.CompetenciesOpen> {
    let (sort, open, uncovered) = (choices.sort, visit.open, visit.uncovered)
    return StudentTabAsk(asked: [sort, open, uncovered, isWhole]) { [rules, classId] in
      try await rules.readCompetenciesOpen(
        classId, studentId: id, sort: sort, open: open, uncovered: Array(uncovered), isWhole: isWhole)
    }
  }

  func grades(of id: Door.StudentId, _ visit: StudentVisit, _ isWhole: Bool) -> StudentTabAsk<Rules.GradesOpen> {
    let (by, filter, withClass) = (choices.groupBy, choices.filter, choices.withClass)
    let open = visit.openPiece
    return StudentTabAsk(asked: [by, filter, withClass, open, isWhole]) { [rules, classId] in
      try await rules.readGradesOpen(
        classId, studentId: id, by: by, filter: filter, withClass: withClass, open: open, isWhole: isWhole)
    }
  }

  func work(of id: Door.StudentId, _ visit: StudentVisit) -> StudentTabAsk<Rules.WorkTab> {
    let picks = visit.picks
    return StudentTabAsk(asked: [picks]) { [rules, classId] in
      try await rules.readWorkPicked(classId, studentId: id, picks: picks)
    }
  }

  func notes(of id: Door.StudentId, _ visit: StudentVisit, _ isWhole: Bool) -> StudentTabAsk<NotesRead> {
    let (asks, uncovered) = (visit.asks, visit.acts.uncovered)
    return StudentTabAsk(asked: [asks, uncovered, isWhole]) { [rules, classId] in
      await visit.acts.followNames()
      let shown = try await rules.readNotesShown(
        classId, studentId: id, asks: asks, isWhole: isWhole, uncovered: Array(uncovered))
      // Every note of theirs as the Observations page has it, by its key.
      var asked = try await rules.openFeed()
      (asked.limit, asked.uncovered, asked.filters.students) = (100_000, Array(uncovered), [id])
      let feed = try await rules.readObservations(classId, asked: asked).feed
      let cards = Dictionary(feed.days.flatMap(\.cards).map { ($0.key, $0) }) { first, _ in first }
      return NotesRead(shown: shown, cards: cards)
    }
  }

  func profile(of shown: Rules.StudentPageShown, _ visit: StudentVisit) -> StudentTabAsk<Rules.ProfileTab> {
    let id = shown.student.id
    let asked = Rules.ProfileAsked(
      shortName: shown.student.shortName, term: visit.term, filter: choices.said, isNoteShown: visit.isNoteShown,
      sent: shown.figures.sent)
    return StudentTabAsk(asked: [asked]) { [rules, classId] in
      try await rules.readProfileTab(classId, studentId: id, asked: asked)
    }
  }

  /// The open tab's first answer. Nil when it can't be read: the tab then asks for itself, and says so.
  func firstOfTab(_ shown: Rules.StudentPageShown, _ visit: StudentVisit, _ isWhole: Bool) async -> StudentTabFirst? {
    let (id, version) = (shown.student.id, desk.version)
    func first<Answer>(_ ask: StudentTabAsk<Answer>) async -> StudentTabFirst? {
      guard let answer = try? await ask.read() else { return nil }
      return StudentTabFirst(asked: .init(version: version, student: id, of: ask.asked), answer: answer)
    }
    return switch shown.tab {
    case .overview: await first(overview(of: id, visit, isWhole))
    case .comps: await first(competencies(of: id, visit, isWhole))
    case .grades: await first(grades(of: id, visit, isWhole))
    case .work: await first(work(of: id, visit))
    case .evidence: await first(notes(of: id, visit, isWhole))
    case .profile: await first(profile(of: shown, visit))
    }
  }
}
