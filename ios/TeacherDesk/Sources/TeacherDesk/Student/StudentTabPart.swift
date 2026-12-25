import SwiftUI
import TeacherKit

/// What the open tab holds (features/student/web/TabPart.tsx). How the teacher has each tab is kept on the visit, so
/// another tab and back changes nothing. Each tab is one answer of the page rules', read again whenever what it asks
/// for changes.
struct StudentTabPart: View {
  let shown: Rules.StudentPageShown
  let model: StudentModel
  let scroll: ScrollViewProxy
  let fullScreen: () -> Void

  private var rules: Rules { model.desk.door.rules }
  private var id: Door.StudentId { shown.student.id }

  var body: some View {
    VStack(spacing: 0) {
      switch shown.tab {
      case .overview: overview
      case .comps: competencies
      case .grades: grades
      case .work: work
      case .evidence: notes
      case .profile: profile
      }
    }
    // What says no size of its own is the web's, not the Mac's 13.
    .font(.system(size: Look.textMd))
    .task(id: shown.figures.work) { await askForFirstPictures() }
  }

  /// The first screen of the Work tab's pictures are here before it is opened, unless the Mac is saving power.
  private func askForFirstPictures() async {
    guard shown.figures.work != nil, !ProcessInfo.processInfo.isLowPowerModeEnabled,
      let tab = try? await rules.readWorkPicked(model.classId, studentId: id, picks: StudentVisit.allWork)
    else { return }
    for card in tab.cards.prefix(18) where card.handIn.writing.isEmpty {
      guard let page = card.handIn.pages.first, page.hasThumb else { continue }
      let cell = Door.Cell(classId: model.classId, studentId: id, assessmentId: card.id)
      model.pictures.ask(.init(cell: cell, id: page.id, size: .thumb))
    }
  }

  private var overview: some View {
    OverviewRead(model: model, studentId: id) { tab in
      OverviewPart(
        tab: tab, model: model, studentId: id,
        scroll: { place, at in withAnimation { scroll.scrollTo(place, anchor: at) } },
        fullScreen: fullScreen)
    }
  }

  private var competencies: some View {
    let (sort, open, uncovered) = (model.choices.sort, model.visit.open, model.visit.uncovered)
    return TabRead(asked: [sort, open, uncovered, model.isWhole] as [AnyHashable], model: model) {
      try await rules.readCompetenciesOpen(
        model.classId, studentId: id, sort: sort, open: open, uncovered: Array(uncovered), isWhole: model.isWhole)
    } shown: {
      CompetenciesPart(shown: $0, model: model)
    }
  }

  private var grades: some View {
    let (choices, open) = (model.choices, model.visit.openPiece)
    let asked: [AnyHashable] = [choices.groupBy, choices.filter, choices.withClass, open, model.isWhole]
    return TabRead(asked: asked, model: model) {
      try await rules.readGradesOpen(
        model.classId, studentId: id, by: choices.groupBy, filter: choices.filter, withClass: choices.withClass,
        open: open, isWhole: model.isWhole)
    } shown: {
      GradesPart(shown: $0, model: model, studentId: id)
    }
  }

  private var work: some View {
    let picks = model.visit.picks
    return TabRead(asked: [picks], model: model) {
      try await rules.readWorkPicked(model.classId, studentId: id, picks: picks)
    } shown: {
      WorkPart(tab: $0, model: model, studentId: id)
    }
  }

  private var notes: some View {
    let (asks, uncovered) = (model.visit.asks, model.visit.acts.uncovered)
    return TabRead(asked: [asks, uncovered, model.isWhole], model: model) {
      await model.visit.acts.followNames()
      let shown = try await rules.readNotesShown(
        model.classId, studentId: id, asks: asks, isWhole: model.isWhole, uncovered: Array(uncovered))
      return NotesRead(shown: shown, cards: try await cards(uncovered))
    } shown: {
      NotesPart(read: $0, model: model, studentId: id) { id in withAnimation { scroll.scrollTo(id, anchor: .center) } }
    }
    .task(id: model.isWhole) { if model.isWhole { try? await model.desk.door.askForOlder(model.classId) } }
  }

  /// Every note of theirs as the Observations page has it, by its key.
  private func cards(_ uncovered: Set<String>) async throws -> [String: Rules.NoteCard] {
    var asked = try await rules.openFeed()
    (asked.limit, asked.uncovered, asked.filters.students) = (100_000, Array(uncovered), [id])
    let feed = try await rules.readObservations(model.classId, asked: asked).feed
    return Dictionary(feed.days.flatMap(\.cards).map { ($0.key, $0) }) { first, _ in first }
  }

  private var profile: some View {
    let (visit, sent) = (model.visit, shown.figures.sent)
    let asked = Rules.ProfileAsked(
      shortName: shown.student.shortName, term: visit.term, filter: model.choices.said,
      isNoteShown: visit.isNoteShown, sent: sent)
    return TabRead(asked: [asked], model: model) {
      try await rules.readProfileTab(model.classId, studentId: id, asked: asked)
    } shown: {
      ProfilePart(tab: $0, model: model, sent: sent)
    }
  }
}

/// The Overview's answer, for the page and for Full Screen.
struct OverviewRead<Shown: View>: View {
  let model: StudentModel
  let studentId: Door.StudentId
  @ViewBuilder let shown: (Rules.OverviewTab) -> Shown

  var body: some View {
    let visit = model.visit
    TabRead(asked: [visit.filter, visit.competency, model.isWhole], model: model) {
      try await model.desk.door.rules.readOverviewTab(
        model.classId, studentId: studentId, filter: visit.filter, competency: visit.competency?.rawValue ?? "",
        isWhole: model.isWhole)
    } shown: {
      shown($0)
    }
  }
}

/// Reads what a tab shows. What was on screen stays until the next answer is here. When it can't be read the page says
/// so, and can be tried again.
private struct TabRead<Answer, Shown: View>: View {
  struct Asked: Equatable {
    let version: Int
    let of: [AnyHashable]
  }

  let asked: [AnyHashable]
  let model: StudentModel
  let read: () async throws -> Answer
  let shown: (Answer) -> Shown
  @State private var answer: Answer?

  init(
    asked: [AnyHashable], model: StudentModel, read: @escaping () async throws -> Answer,
    @ViewBuilder shown: @escaping (Answer) -> Shown
  ) {
    (self.asked, self.model, self.read, self.shown) = (asked, model, read, shown)
  }

  var body: some View {
    VStack(spacing: 0) {
      if let answer { shown(answer) } else { ProgressView().frame(maxWidth: .infinity, minHeight: 240) }
    }
    .padding(.top, Look.space4)
    .frame(maxWidth: .infinity, alignment: .topLeading)
    .reads(Asked(version: model.desk.version, of: asked)) {
      let now = try await read()
      if !Task.isCancelled { answer = now }
    }
  }
}
