import SwiftUI
import TeacherKit

/// Class Results beside the Gradebook: how the class did on one piece of work, and whom to follow up with. Its words,
/// figures and lists are the page rules', in the web panel's order (features/class-results/web/ClassResults.tsx).
struct ResultsPanel: View {
  let results: ClassResults
  /// The page its buttons act on. SwiftUI keeps a closed panel, and the page must not stay with it.
  weak let page: (any ResultsBeside)?
  @Environment(Desk.self) private var desk
  @FocusState private var isOnTitle: Bool
  /// Wide enough for the levels' names over their counts.
  @State private var isWide = false

  typealias Labels = Rules.ClassResultsLabels

  var body: some View {
    ScrollView {
      if !results.isComing, let shown = results.shown, let work = results.work {
        VStack(alignment: .leading, spacing: 22) {
          top(shown, work)
          ResultsBand(shown: shown, isWide: isWide)
          if let rows = shown.rows { ResultsRows(rows: rows, results: results, isWide: isWide) }
          if let spread = shown.spread { ScoreSpread(spread: spread, results: results) }
          if let reading = shown.reading { ReadingWindows(reading: reading, results: results, isWide: isWide) }
          if let questions = results.questions {
            QuestionResults(shown: questions, isWide: isWide, work: work) { results.open(question: $0) }
          }
          lists(shown)
        }
        .padding(Look.space6)
        .frame(maxWidth: .infinity, alignment: .leading)
      }
    }
    // Another piece of work, or the same one opened again, starts from its title.
    .id(results.opening)
    .font(.system(size: Look.textBase))
    .foregroundStyle(Look.text)
    .background(Look.surface)
    .onGeometryChange(for: Bool.self) {
      $0.size.width >= 640
    } action: {
      isWide = $0
    }
    .onKeyPress(.escape) {
      results.close()
      return .handled
    }
    // The title takes the keyboard once it is there.
    .task(id: Here(opening: results.opening, isEmpty: results.isComing || results.shown == nil)) {
      isOnTitle = results.openOn != nil && !results.isComing && results.shown != nil
    }
  }

  private struct Here: Equatable {
    let opening: Int
    let isEmpty: Bool
  }

  /// Whom to follow up with on the left, and what has been written on the right (web/Lists.tsx, BenchmarkResults.tsx).
  /// For work that is done or not, a list for each way of not having done it, side by side, and the rest under a line.
  @ViewBuilder private func lists(_ shown: Rules.ResultsShown) -> some View {
    let isDone = !shown.completion.isEmpty
    let isReading = shown.reading != nil
    if isDone {
      InColumns(isWide: isWide, gap: shown.lists.count > 2 ? Look.space6 : Look.space8) {
        ForEach(shown.lists, id: \.key) { list($0, shown) }
      }
      if let names = shown.names { FoldedNames(names: names).underLine() }
      if let seen = shown.seen { ObservationsSeen(seen: seen).underLine() }
    } else {
      let left = shown.lists.filter { !(isReading && $0.key == "down") }
      InColumns(isWide: isWide, gap: Look.space8) {
        if !left.isEmpty {
          VStack(alignment: .leading, spacing: 22) { ForEach(left, id: \.key) { list($0, shown) } }
        }
        VStack(alignment: .leading, spacing: 22) {
          ForEach(shown.lists.filter { isReading && $0.key == "down" }, id: \.key) { list($0, shown) }
          if let names = shown.names { FoldedNames(names: names) }
          if let seen = shown.seen { ObservationsSeen(seen: seen) }
        }
        if isWide, left.isEmpty { Color.clear.frame(height: 0) }
      }
    }
  }

  private func list(_ list: Rules.StudentsListed, _ shown: Rules.ResultsShown) -> some View {
    ResultsList(
      list: list, clear: list.key == shown.picked ? { results.pick(nil) } : nil,
      mark: { page?.markUnmarked($0) }, observe: { page?.observeListed($0) })
  }

  private func top(_ shown: Rules.ResultsShown, _ work: Rules.Work) -> some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      HStack(alignment: .top, spacing: Look.space4) {
        VStack(alignment: .leading, spacing: Look.space1) {
          Text(shown.title)
            .font(.system(size: 20, weight: .bold))
            .accessibilityAddTraits(.isHeader)
            .focusable()
            .focused($isOnTitle)
            .focusEffectDisabled()
          Text(shown.about).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
        }
        .fixedSize(horizontal: false, vertical: true)
        Spacer(minLength: 0)
        Button(Labels.close, systemImage: "xmark") { results.close() }
          .labelStyle(.iconOnly)
          .buttonStyle(.more)
          .help(Labels.close)
      }
      Wrapping(across: Look.space2, down: Look.space2) {
        Button(Labels.grade) { page?.gradeFromTop(work.assessmentId, fromResults: true) }
          .buttonStyle(WayButton(isMain: true))
          .disabled(page?.canGradeFromResults != true)
        Button(Labels.edit) { desk.editAssessment(work.assessmentId) }
        if !shown.prints.isEmpty {
          Button(shown.prints) { desk.openWork(WorkLink(classId: work.classId, print: work.assessmentId)) }
        }
      }
      .buttonStyle(WayButton())
    }
  }
}

/// Grade, Edit and Print under the title (features/class-results/web/Header.module.css).
private struct WayButton: ButtonStyle {
  var isMain = false

  func makeBody(configuration: Configuration) -> some View {
    Face(isMain: isMain, isPressed: configuration.isPressed, label: configuration.label)
  }

  private struct Face: View {
    let isMain: Bool
    let isPressed: Bool
    let label: Configuration.Label
    @Environment(\.isEnabled) private var isEnabled
    @State private var isUnderPointer = false

    private var fill: Color {
      let isOver = isUnderPointer && isEnabled
      return isMain
        ? isOver ? Look.btnHoverBlue : Look.activeFill : isOver ? Look.overlayPressed : Look.overlayHover
    }

    var body: some View {
      label
        .font(.system(size: Look.textBase, weight: .semibold))
        .foregroundStyle(isMain ? Look.onFill : Look.text)
        .lineLimit(1)
        .padding(.horizontal, 14)
        .frame(height: 36)
        .background(fill, in: .rect(cornerRadius: Look.radiusSm))
        .contentShape(.rect(cornerRadius: Look.radiusSm))
        .opacity(isEnabled ? isPressed ? 0.7 : 1 : 0.45)
        .animation(Look.easeOut(Look.durationMicro), value: isPressed)
        .onHover { isUnderPointer = $0 }
    }
  }
}

/// Side by side where there is room, each as wide as the next, or one under another (web/Section.tsx, Columns).
struct InColumns<Content: View>: View {
  let isWide: Bool
  let gap: CGFloat
  @ViewBuilder let content: Content

  var body: some View {
    let layout =
      isWide
      ? AnyLayout(HStackLayout(alignment: .top, spacing: gap))
      : AnyLayout(VStackLayout(alignment: .leading, spacing: 22))
    layout {
      Group { content }.frame(maxWidth: .infinity, alignment: .topLeading)
    }
  }
}

extension View {
  fileprivate func underLine() -> some View {
    padding(.top, 18).overlay(alignment: .top) { Look.dividerSubtle.frame(height: 1) }
  }
}

/// A heading, how many are under it, and what can be chosen or done there (web/Section.tsx).
struct ResultsSection<By: View, Aside: View, Content: View>: View {
  let title: String
  var count: String?
  @ViewBuilder let by: By
  @ViewBuilder let aside: Aside
  @ViewBuilder let content: Content

  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      HStack(alignment: .firstTextBaseline, spacing: Look.space2) {
        HStack(alignment: .firstTextBaseline, spacing: 6) {
          Text(title)
            .font(.system(size: Look.textMd, weight: .bold))
            .fixedSize(horizontal: false, vertical: true)
            .accessibilityAddTraits(.isHeader)
          if let count {
            Text(verbatim: "· \(count)").font(.system(size: Look.textMd, weight: .semibold)).foregroundStyle(Look.text2)
          }
        }
        .layoutPriority(1)
        by
        Spacer(minLength: 0)
        aside
      }
      .frame(minHeight: 28)
      content
    }
  }
}

/// Something small to do in a section: Clear, or Show All 12.
struct TextButton: ButtonStyle {
  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .font(.system(size: Look.textSm, weight: .semibold))
      .foregroundStyle(Look.mark4Words.opacity(configuration.isPressed ? 0.6 : 1))
      .contentShape(.rect)
  }
}

/// "by Rubric" or "as Bars", beside a heading: a menu of the ways to see what is under it.
struct WayMenu<Way: Hashable>: View {
  let heading: String
  let name: String
  let ways: [(id: Way, name: String)]
  let chosen: Way
  let choose: (Way) -> Void

  var body: some View {
    HouseMenu {
      Picker(
        heading,
        selection: Binding {
          chosen
        } set: {
          choose($0)
        }
      ) {
        ForEach(ways, id: \.id) { Text($0.name).tag($0.id) }
      }
      .pickerStyle(.inline)
      .labelsHidden()
    } label: {
      Text(name).font(.system(size: Look.textMd, weight: .semibold)).foregroundStyle(Look.text2)
    }
    .menuKind(.quiet)
    .fixedSize()
    // The words' own line, not its arrow's.
    .alignmentGuide(.firstTextBaseline) { $0[.lastTextBaseline] }
    .accessibilityLabel("\(heading) \(name)")
  }
}

/// A part of a chart that lists its students. The one picked has an outline.
struct PartButton: ButtonStyle {
  let isPicked: Bool
  var radius: CGFloat = 6

  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .contentShape(.rect(cornerRadius: radius))
      .overlay {
        RoundedRectangle(cornerRadius: radius)
          .strokeBorder(Look.text.opacity(isPicked ? 1 : configuration.isPressed ? 0.35 : 0), lineWidth: 2)
      }
      .accessibilityAddTraits(isPicked ? .isSelected : [])
  }
}
