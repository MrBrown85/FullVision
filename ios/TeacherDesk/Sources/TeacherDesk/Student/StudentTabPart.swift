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
    TabRead(model.competencies(of: id, model.visit, model.isWhole), of: id, model: model) {
      CompetenciesPart(shown: $0, model: model)
    }
  }

  private var grades: some View {
    TabRead(model.grades(of: id, model.visit, model.isWhole), of: id, model: model) {
      GradesPart(shown: $0, model: model, studentId: id)
    }
  }

  private var work: some View {
    TabRead(model.work(of: id, model.visit), of: id, model: model) {
      WorkPart(tab: $0, model: model, studentId: id)
    }
  }

  private var notes: some View {
    TabRead(model.notes(of: id, model.visit, model.isWhole), of: id, model: model) {
      NotesPart(read: $0, model: model, studentId: id) { id in withAnimation { scroll.scrollTo(id, anchor: .center) } }
    }
    .task(id: model.isWhole) { if model.isWhole { try? await model.desk.door.askForOlder(model.classId) } }
  }

  private var profile: some View {
    TabRead(model.profile(of: shown, model.visit), of: id, model: model) {
      ProfilePart(tab: $0, model: model, sent: shown.figures.sent)
    }
  }
}

/// The Overview's answer, for the page and for Full Screen.
struct OverviewRead<Shown: View>: View {
  let model: StudentModel
  let studentId: Door.StudentId
  @ViewBuilder let shown: (Rules.OverviewTab) -> Shown

  var body: some View {
    TabRead(model.overview(of: studentId, model.visit, model.isWhole), of: studentId, model: model) { shown($0) }
  }
}

/// Reads what a tab shows. What was on screen stays until the next answer is here. When it can't be read the page says
/// so, and can be tried again.
private struct TabRead<Answer, Shown: View>: View {
  let ask: StudentTabAsk<Answer>
  let model: StudentModel
  let shown: (Answer) -> Shown
  private let asked: StudentTabFirst.Asked
  @State private var held: (of: Door.StudentId, answer: Answer)?

  init(
    _ ask: StudentTabAsk<Answer>, of student: Door.StudentId, model: StudentModel,
    @ViewBuilder shown: @escaping (Answer) -> Shown
  ) {
    (self.ask, self.model, self.shown) = (ask, model, shown)
    asked = .init(version: model.desk.version, student: student, of: ask.asked)
  }

  /// What came with the page, or what was last read of this student.
  private var answer: Answer? {
    if model.first?.asked == asked, let first = model.first?.answer as? Answer { return first }
    return held?.of == asked.student ? held?.answer : nil
  }

  var body: some View {
    VStack(spacing: 0) {
      if let answer { shown(answer) } else { ProgressView().frame(maxWidth: .infinity, minHeight: 240) }
    }
    .padding(.top, Look.space4)
    .frame(maxWidth: .infinity, alignment: .topLeading)
    .reads(asked) {
      // It came with the page's.
      if let answer, model.first?.asked == asked { return held = (asked.student, answer) }
      let now = try await ask.read()
      if !Task.isCancelled { held = (asked.student, now) }
    }
  }
}
