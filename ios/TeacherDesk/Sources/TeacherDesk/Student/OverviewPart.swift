import SwiftUI
import TeacherKit

private typealias Labels = Rules.StudentLabels

/// How large the Overview's words are. In Full Screen they are read from across a desk
/// (features/student/web/Overview.module.css).
struct OverviewSizes {
  let isFull: Bool

  var read: CGFloat { isFull ? 19 : Look.textMd }
  var huge: CGFloat { isFull ? 76 : 48 }
  var big: CGFloat { isFull ? 34 : 22 }
  var room: CGFloat { isFull ? Look.space6 : Look.space4 }
}

extension EnvironmentValues {
  @Entry var overviewSizes = OverviewSizes(isFull: false)
}

/// What is pointed at on the Overview: a day, a competency or a level. The others that go with it stay bright.
enum Pointed: Equatable {
  case day(String), competency(Door.CompetencyId), level(Double)
}

/// How the student is doing, in words written to them: the teacher may turn the screen their way
/// (features/student/web/Overview.tsx).
struct OverviewPart: View {
  let tab: Rules.OverviewTab
  let model: StudentModel
  let studentId: Door.StudentId
  /// Scrolls the page to a part of it.
  let scroll: (OverviewPlace, UnitPoint) -> Void
  /// Opens Full Screen, or leaves it.
  let fullScreen: () -> Void

  @Environment(\.overviewSizes) private var sizes

  var body: some View {
    VStack(spacing: sizes.room) {
      HStack(spacing: Look.space4) {
        PartTitle("\(model.name)’s Overview", size: Look.text3xl)
        Spacer(minLength: 0)
        Toggle(
          Labels.fullScreen,
          isOn: Binding {
            sizes.isFull
          } set: { _ in
            fullScreen()
          }
        )
        .toggleStyle(.housePress)
      }
      GradeNowPart(
        overview: tab.overview, picked: model.visit.competency, showMissing: showMissing, showPiece: showPiece,
        showCompetency: showCompetency, showAll: showAll)
      YourWorkPart(tab: tab, model: model, studentId: studentId, grade: leaving(model.grade)).id(OverviewPlace.work)
      PartFoot(words: Labels.overviewFoot)
    }
  }

  private func showMissing() {
    (model.visit.filter, model.visit.competency) = (.missing, nil)
    scroll(.work, .top)
  }

  /// A press on a day goes to its first piece, clearing whatever hides it, and flashes it.
  private func showPiece(_ id: Door.AssessmentId) {
    let visit = model.visit
    if !tab.work.contains(where: { $0.piece.id == id }) { (visit.filter, visit.competency) = (.all, nil) }
    visit.flashing = id
    Task {
      // The list may have to be read again before the piece is in it.
      try? await Task.sleep(for: .milliseconds(120))
      scroll(.piece(id), .center)
      try? await Task.sleep(for: .milliseconds(1200))
      if visit.flashing == id { visit.flashing = nil }
    }
  }

  private func showCompetency(_ id: Door.CompetencyId) {
    let isOn = model.visit.competency == id
    model.visit.competency = isOn ? nil : id
    if !isOn { scroll(.work, .top) }
  }

  private func showAll() {
    if sizes.isFull { fullScreen() }
    model.choose(.comps)
  }

  /// The Grader opens over the page, which Full Screen covers.
  private func leaving(_ go: @escaping (Door.AssessmentId) -> Void) -> (Door.AssessmentId) -> Void {
    { id in
      if sizes.isFull { fullScreen() }
      go(id)
    }
  }
}

/// Where the Overview can be scrolled to.
enum OverviewPlace: Hashable { case work, piece(Door.AssessmentId) }

/// The grade with its line over the year, what is missing, and the competencies under them. Pointing at a part of one
/// lights what goes with it in the other (features/student/web/GradeNow.tsx).
struct GradeNowPart: View {
  let overview: Rules.Overview
  let picked: Door.CompetencyId?
  let showMissing: () -> Void
  let showPiece: (Door.AssessmentId) -> Void
  let showCompetency: (Door.CompetencyId) -> Void
  let showAll: () -> Void
  @State private var pointed: Pointed?
  @Environment(\.overviewSizes) private var sizes
  @Environment(\.isNarrowPage) private var isNarrow

  var body: some View {
    // Missing beside the grade where there is room, or under it.
    ViewThatFits(in: .horizontal) {
      HStack(alignment: .top, spacing: Look.space4) {
        grade.frame(minWidth: 620)
        missing.frame(width: sizes.isFull ? 300 : 230)
      }
      .fixedSize(horizontal: false, vertical: true)
      VStack(spacing: Look.space4) {
        grade
        missing
      }
    }
    if let competencies = overview.competencies {
      YourCompetenciesPart(
        competencies: competencies, chart: overview.chart, picked: picked, pointed: $pointed, pick: showCompetency,
        showAll: showAll)
    }
  }

  private var grade: some View {
    let parts =
      isNarrow
      ? AnyLayout(VStackLayout(alignment: .leading, spacing: Look.space5))
      : AnyLayout(HStackLayout(alignment: .top, spacing: Look.space6))
    return parts {
      VStack(alignment: .leading, spacing: Look.space5) {
        now
        ahead
      }
      .frame(width: sizes.isFull ? 330 : 230, alignment: .leading)
      OverYearPart(
        chart: overview.chart, competencies: overview.competencies, pointed: $pointed, showPiece: showPiece)
    }
    .padding(sizes.room)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .boxed()
  }

  private var now: some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      label(Labels.yourGradeNow)
      figures(overview.now.big, overview.now.beside, level: overview.now.level)
      if let pill = overview.now.pill { LevelPill(pill) }
    }
  }

  /// Where the grade goes with the missing work in, or that it is too soon to say.
  @ViewBuilder private var ahead: some View {
    if let all = overview.withAll {
      Divider()
      VStack(alignment: .leading, spacing: Look.space1) {
        label(Labels.ifHandedIn)
        figures(all.big, all.beside, level: 0)
        Text(all.change.isEmpty ? "\(all.note)" : "\(Text(all.change).bold().foregroundStyle(Look.text)) \(all.note)")
          .foregroundStyle(Look.text2)
      }
    } else if !overview.tooFew.isEmpty {
      Divider()
      VStack(alignment: .leading, spacing: Look.space2) {
        label(Labels.whereHeaded)
        Text(Labels.handInMore).font(.system(size: sizes.read, weight: .semibold))
        Text(overview.tooFew).foregroundStyle(Look.text2)
      }
      .fixedSize(horizontal: false, vertical: true)
    }
  }

  private func label(_ words: String) -> some View {
    PartTitle(words, size: Look.textSm, level: .h3).foregroundStyle(Look.text2)
  }

  private func figures(_ big: String, _ beside: String, level: Double) -> some View {
    let ink: Color? =
      switch level {
      case 1: Look.score1Text
      case 2: Look.score2Text
      case 3: Look.score3Text
      case 4: Look.score4Text
      default: nil
      }
    return HStack(alignment: .firstTextBaseline, spacing: Look.space4) {
      if !big.isEmpty { Text(big).font(.system(size: sizes.huge, weight: .heavy)).foregroundStyle(ink ?? Look.text) }
      Text(beside).font(.system(size: sizes.big, weight: .semibold)).foregroundStyle(ink ?? Look.text2)
    }
    .lineLimit(1)
    .minimumScaleFactor(0.6)
    .accessibilityElement(children: .combine)
  }

  /// With work missing it is a button, which shows that work.
  @ViewBuilder private var missing: some View {
    if overview.missing.count > 0 {
      Button(action: showMissing) { missingTile(Look.noticeText) }
        .buttonStyle(.bare)
        .background(Look.noticeBg, in: .rect(cornerRadius: Look.radius))
    } else {
      missingTile(Look.text2).boxed()
    }
  }

  private func missingTile(_ ink: Color) -> some View {
    let missing = overview.missing
    return VStack(alignment: .leading, spacing: Look.space2) {
      Text(Labels.missing).font(.system(size: Look.textSm, weight: .semibold))
      Text("\(Int(missing.count))")
        .font(.system(size: sizes.huge, weight: .heavy))
        .foregroundStyle(missing.count > 0 ? ink : Look.text)
      if !missing.cost.isEmpty { Text(missing.cost).font(.system(size: sizes.read, weight: .bold)) }
      if !missing.countsAs.isEmpty { Text(missing.countsAs) }
      Text(missing.handedIn)
      if missing.count > 0 { Text(Labels.showMissing).font(.system(size: Look.textSm, weight: .bold)).underline() }
    }
    .foregroundStyle(ink)
    .fixedSize(horizontal: false, vertical: true)
    .padding(sizes.room)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    .contentShape(.rect)
  }
}
