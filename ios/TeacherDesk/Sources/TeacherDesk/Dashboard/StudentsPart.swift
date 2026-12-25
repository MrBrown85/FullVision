import SwiftUI
import TeacherKit

private typealias Labels = Rules.DashboardLabels

/// The class's students, as cards or as a table, and the bar over them (features/dashboard/web/Students.tsx).
struct StudentsPart: View {
  let page: DashboardModel
  let width: CGFloat
  @State private var model: StudentsModel
  /// The pointer rests on Flagged: the rest dim.
  @State private var isPreviewing = false
  @FocusState private var isSearching: Bool

  init(page: DashboardModel, width: CGFloat) {
    (self.page, self.width) = (page, width)
    _model = State(initialValue: StudentsModel(page))
  }

  private var picks: DashboardKept.Picks { page.desk.dashboard.picks }

  var body: some View {
    let isDimming = isPreviewing && !picks.isFlaggedOnly
    VStack(spacing: Look.space3) {
      if let bar = model.bar { controls(bar) }
      if model.hasNone {
        VStack(spacing: Look.space1) {
          Text(Labels.noMatches).font(.system(size: Look.textLg, weight: .semibold)).foregroundStyle(Look.text2)
          Text(Labels.tryAdjusting).font(.system(size: Look.textMd)).foregroundStyle(Look.text3)
        }
        .padding(.vertical, 80)
      } else if model.shownAs == .grid, let grid = model.grid {
        StudentsGridPart(grid: grid, isDimming: isDimming, model: model, page: page)
      } else if let cards = model.cards {
        StudentCardsPart(cards: cards, columns: width <= 720 ? 3 : 4, isDimming: isDimming, page: page)
      }
    }
    .task(id: model.asked) { await model.read() }
    .focusedSceneValue(\.findStudents) { isSearching = true }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.students)
  }

  private func controls(_ bar: Rules.StudentsBar) -> some View {
    @Bindable var kept = page.desk.dashboard
    return Wrapping(across: 10, down: Look.space2, fillsLast: true) {
      Group {
        HStack(alignment: .firstTextBaseline, spacing: Look.space2) {
          TileTitle(words: Labels.students)
          Text("\(Int(bar.count))")
            .font(.system(size: Look.textLg, weight: .medium)).monospacedDigit().foregroundStyle(Look.text3)
        }
        .padding(.trailing, 6)
        Picker(
          Labels.showAs,
          selection: Binding {
            model.shownAs
          } set: {
            model.show(as: $0)
          }
        ) {
          Text(Labels.cards).tag(Door.StudentsAs.cards)
          Text(Labels.grid).tag(Door.StudentsAs.grid)
        }
        .pickerStyle(.segmented)
        .labelsHidden()
        .fixedSize()
        TextField(Labels.searchHint, text: $kept.picks.search)
          .textFieldStyle(.roundedBorder)
          .frame(width: 220)
          .focused($isSearching)
          .onExitCommand { kept.picks.search = "" }
          .accessibilityLabel(Labels.search)
        show(bar)
        HousePicker(Labels.sort, selection: $kept.picks.sort) {
          ForEach(bar.sorts) { Text($0.name).tag($0.id) }
        }
        .labelsHidden()
        .fixedSize()
        .frame(maxWidth: .infinity, alignment: .trailing)
      }
      .frame(minHeight: 26)
    }
    .padding(EdgeInsets(top: 10, leading: Look.space5, bottom: 10, trailing: 10))
    .frame(maxWidth: .infinity, alignment: .leading)
    .modifier(Paper())
  }

  /// All, or those flagged. A second press on Flagged lets go.
  private func show(_ bar: Rules.StudentsBar) -> some View {
    HStack(spacing: Look.space1) {
      choice(Labels.all, isOn: !picks.isFlaggedOnly) { false }
      choice(Labels.flagged, count: Int(bar.flagged), isOn: picks.isFlaggedOnly) { !picks.isFlaggedOnly }
        .onHover { isPreviewing = $0 }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.show)
  }

  private func choice(_ name: String, count: Int = 0, isOn: Bool, next: @escaping () -> Bool) -> some View {
    Toggle(
      isOn: Binding {
        isOn
      } set: { _ in
        page.desk.dashboard.picks.isFlaggedOnly = next()
      }
    ) {
      HStack(spacing: 6) {
        Text(name)
        if count > 0 {
          Text("\(count)")
            .font(.system(size: Look.textXs, weight: .bold))
            .monospacedDigit()
            .foregroundStyle(Look.onFill)
            .padding(.horizontal, 5)
            .frame(minWidth: 18, minHeight: 18)
            .background(Look.activeFill, in: .capsule)
        }
      }
    }
    .toggleStyle(.button)
  }
}
