import SwiftUI
import TeacherKit

private typealias Labels = Rules.DashboardLabels

/// What the class's work has covered: Curricular and Core, two pages in one tile (features/dashboard/web/Competencies.tsx).
struct DashboardCompetenciesPart: View {
  let page: DashboardModel
  @State private var tile: Rules.CompetenciesTile?
  @Environment(\.accessibilityReduceMotion) private var isStill

  init(page: DashboardModel) {
    self.page = page
    _tile = State(initialValue: page.desk.dashboard.last(in: page.classId)?.competencies)
  }

  private var desk: Desk { page.desk }

  var body: some View {
    DashboardTile(height: nil) {
      if let tile {
        VStack(alignment: .leading, spacing: 10) {
          head(tile)
          pages(tile)
        }
      }
    }
    .accessibilityLabel(Labels.competencies)
    .task(id: desk.version) { await read() }
    // What the bank says to do next, for the list of students at one level.
    .task { try? await desk.door.lookForNextSteps() }
  }

  private func read() async {
    guard !desk.isLocked, let now = try? await desk.door.rules.readCompetenciesTile(page.classId), !Task.isCancelled
    else { return }
    if tile != now { tile = now }
    desk.dashboard.keep(in: page.classId) { $0.competencies = now }
    page.has(.competencies)
  }

  private func keep(_ kind: Door.ClassChoiceKind, _ choice: String) {
    Task { try? await desk.door.keepClassChoice(kind, classId: page.classId, choice: choice) }
  }

  private func head(_ tile: Rules.CompetenciesTile) -> some View {
    let title = TileTitle(words: Labels.competencies)
    let pick = Picker(
      Labels.competencies,
      selection: Binding {
        tile.page
      } set: {
        keep(.compPage, $0.rawValue)
      }
    ) {
      Text(Labels.curricular).tag(Rules.CompetenciesTile.Page.curricular)
      Text(Labels.core).tag(Rules.CompetenciesTile.Page.core)
    }
    .pickerStyle(.segmented)
    .labelsHidden()
    .fixedSize()
    .onKeyPress(keys: [.home, .end]) {
      keep(.compPage, ($0.key == .home ? Rules.CompetenciesTile.Page.curricular : .core).rawValue)
      return .handled
    }
    return ViewThatFits(in: .horizontal) {
      HStack(spacing: Look.space2) {
        title
        Spacer(minLength: 0)
        pick
      }
      VStack(alignment: .leading, spacing: 6) {
        title
        pick
      }
    }
  }

  /// Side by side, and the one picked slides into view. With Reduce Motion they fade in place.
  private func pages(_ tile: Rules.CompetenciesTile) -> some View {
    GeometryReader { room in
      let width = room.size.width
      ZStack(alignment: .topLeading) {
        onePage(tile, .curricular, away: -width) { CurricularRows(tile: tile, page: page) }
        onePage(tile, .core, away: width) { CoreRows(tile: tile, page: page) }
      }
      .frame(width: width, height: room.size.height)
      .animation(.easeOut(duration: Look.motionBase), value: tile.page)
    }
    // A tick's ring is never cut by the edge.
    .padding(.horizontal, -6)
    .clipped()
  }

  private func onePage(
    _ tile: Rules.CompetenciesTile, _ own: Rules.CompetenciesTile.Page, away: CGFloat,
    @ViewBuilder rows: () -> some View
  ) -> some View {
    let isOn = tile.page == own
    return VStack(alignment: .leading, spacing: Look.space2) {
      HStack(spacing: Look.space3) {
        if !tile.term.isEmpty { span(tile) }
        if own == .core {
          Way(Labels.toAssignments, size: Look.textBase) { page.openAssignments() }
        } else {
          Way(Labels.toGradebook, size: Look.textBase) { page.openGradebook() }
        }
        Spacer(minLength: 0)
        Text(own == .core ? Labels.tagged : Labels.assessed)
          .font(.system(size: Look.textSm, weight: .bold))
          .fixedSize()
      }
      .padding(.horizontal, 6)
      FadingList { rows().padding(.horizontal, 6) }
    }
    .offset(x: isOn || isStill ? 0 : away)
    .opacity(isOn || !isStill ? 1 : 0)
    // The page out of sight takes no keys and says nothing.
    .disabled(!isOn)
    .allowsHitTesting(isOn)
    .accessibilityHidden(!isOn)
  }

  /// The term by its own name, or the year.
  private func span(_ tile: Rules.CompetenciesTile) -> some View {
    Picker(
      Labels.countedOver,
      selection: Binding {
        tile.span
      } set: {
        keep(.compSpan, $0.rawValue)
      }
    ) {
      Text(tile.term).tag(Rules.CoveredSpan.term)
      Text(Labels.year).tag(Rules.CoveredSpan.year)
    }
    .pickerStyle(.segmented)
    .labelsHidden()
    .fixedSize()
  }
}

/// A list that scrolls inside its tile, with a fade at its foot while there is more below.
private struct FadingList<Rows: View>: View {
  @ViewBuilder let rows: Rows
  @State private var hasMore = false

  var body: some View {
    ScrollView { rows.padding(.bottom, 18) }
      .onScrollGeometryChange(for: Bool.self) {
        $0.contentOffset.y + $0.containerSize.height < $0.contentSize.height - 2
      } action: {
        hasMore = $1
      }
      .overlay(alignment: .bottom) {
        LinearGradient(colors: [Look.surface.opacity(0), Look.surface], startPoint: .top, endPoint: .bottom)
          .frame(height: 44)
          .opacity(hasMore ? 1 : 0)
          .allowsHitTesting(false)
      }
  }
}

/// Each Core Competency tagged, the most first, with a bar against the most tagged.
private struct CoreRows: View {
  let tile: Rules.CompetenciesTile
  let page: DashboardModel

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      if !tile.noCore.isEmpty { NothingListed(words: tile.noCore) }
      ForEach(tile.core, id: \.name) { row in
        VStack(spacing: 5) {
          HStack(spacing: Look.space3) {
            Text(row.name).fontWeight(.semibold).lineLimit(1).help(row.name)
            Spacer(minLength: 0)
            Text("\(Int(row.count))").fontWeight(.bold).monospacedDigit()
          }
          .font(.system(size: Look.textMd))
          GeometryReader { room in
            Capsule().fill(Look.dividerSubtle)
            Capsule().fill(Look.text).frame(width: room.size.width * row.fill / 100)
          }
          .frame(height: 10)
          .accessibilityHidden(true)
        }
        .padding(.vertical, 7)
        .accessibilityElement(children: .combine)
      }
      NotCovered(key: "core", says: tile.notTagged, page: page) { index in
        Text(tile.notTagged.names[index])
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

struct NothingListed: View {
  let words: String

  var body: some View { Text(words).font(.system(size: Look.textMd)).padding(.top, Look.space3) }
}

/// One quiet line for those with nothing yet, which opens to their names.
struct NotCovered<Name: View>: View {
  let key: String
  let says: Rules.NotCovered
  let page: DashboardModel
  @ViewBuilder let name: (Int) -> Name

  var body: some View {
    let isOpen = page.desk.dashboard.isUnfolded(key, in: page.classId)
    if !says.names.isEmpty {
      ScrollViewReader { scroll in
        VStack(alignment: .leading, spacing: 0) {
          Look.dividerSubtle.frame(height: 1)
          HStack(spacing: 6) {
            Text(says.words).fontWeight(.semibold)
            Image(systemName: "chevron.right")
              .font(.system(size: 11, weight: .semibold))
              .rotationEffect(.degrees(isOpen ? 90 : 0))
          }
          .padding(.top, Look.space3)
          .padding(.bottom, 2)
          .frame(maxWidth: .infinity, alignment: .leading)
          .accessibilityHidden(true)
          .overlay {
            FoldButton(name: says.words, isOpen: isOpen) { page.desk.dashboard.fold(key, in: page.classId) }
          }
          if isOpen {
            ForEach(says.names.indices, id: \.self) { name($0).fontWeight(.medium).padding(.vertical, 5) }
            Color.clear.frame(height: 1).id(key)
          }
        }
        .font(.system(size: Look.textBase))
        .onChange(of: isOpen) { if isOpen { scroll.scrollTo(key, anchor: .bottom) } }
      }
      .padding(.top, Look.space2)
    }
  }
}
