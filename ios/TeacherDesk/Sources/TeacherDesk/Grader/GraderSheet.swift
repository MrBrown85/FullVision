import SwiftUI
import TeacherKit

/// The Grader: one student's grade at a time, in a sheet over the page (features/grader/web). It is drawn from one
/// answer of the page rules'.
struct GraderSheet: View {
  let grader: Grader
  @Environment(Desk.self) private var desk
  @Environment(\.dismiss) private var dismiss
  @FocusState private var focus: Grader.Focus?

  private typealias Labels = Rules.GraderLabels

  var body: some View {
    let shown = grader.shown
    VStack(spacing: 0) {
      GraderTop(grader: grader)
      Divider()
      ScrollViewReader { scroll in
        ScrollView {
          VStack(alignment: .leading, spacing: Look.space3) {
            GraderHead(grader: grader)
            ForEach(shown.cards, id: \.rowId) { GraderCard(card: $0, grader: grader, focus: $focus) }
          }
          .padding(Look.space4)
          .id(Self.top)
          .modifier(FadesToNext(cell: shown.cell))
        }
        .onChange(of: shown.cell) { scroll.scrollTo(Self.top, anchor: .top) }
        .onChange(of: focus) {
          if case .card(let row) = focus { withAnimation(.easeOut(duration: Look.motionFast)) { scroll.scrollTo(row) } }
        }
      }
      .background(Look.bg)
      Divider()
      GraderFoot(grader: grader)
    }
    .frame(minWidth: 640, idealWidth: 960, maxWidth: .infinity, minHeight: 440, idealHeight: 800, maxHeight: .infinity)
    .foregroundStyle(Look.text)
    .background(Look.surface)
    .background(GraderKeys(grader: grader))
    .focusable()
    .focusEffectDisabled()
    .focused($focus, equals: .page)
    .onChange(of: focus) { grader.went(to: focus) }
    .onChange(of: grader.focus) { focus = grader.focus }
    .defaultFocus($focus, grader.focus)
    .task(id: desk.version) { await grader.read() }
    .onChange(of: grader.isDone) { dismiss() }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(shown.bar.title)
  }

  private static let top = "top"
}

/// The next student fades in where they are.
private struct FadesToNext: ViewModifier {
  let cell: Door.Cell

  func body(content: Content) -> some View {
    content.phaseAnimator([1.0, 0], trigger: cell) {
      $0.opacity($1)
    } animation: {
      $0 == 1 ? .easeOut(duration: Look.motionFast) : nil
    }
  }
}

/// ‹ and ›, whose grade it is, the work, and Done.
private struct GraderTop: View {
  let grader: Grader

  private var bar: Rules.GraderBar { grader.shown.bar }

  var body: some View {
    HStack(spacing: Look.space3) {
      HStack(spacing: Look.space3) {
        ControlGroup {
          step(bar.previous, "chevron.left", \.previous)
          step(bar.next, "chevron.right", \.next)
        }
        .fixedSize()
        Text(bar.name)
          .font(.system(size: Look.textXl, weight: .semibold))
          .lineLimit(1)
          .help(bar.name)
          .accessibilityAddTraits(.isHeader)
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      Text(bar.title).font(.system(size: Look.textMd, weight: .semibold)).lineLimit(1).help(bar.title)
      Button(Rules.GraderLabels.done) { grader.close() }
        .buttonStyle(.borderedProminent)
        .frame(maxWidth: .infinity, alignment: .trailing)
    }
    .controlSize(.large)
    .padding(.horizontal, Look.space4)
    .padding(.vertical, Look.space2)
  }

  /// They stay where they are however long the name is, so the pointer can stay on one.
  private func step(
    _ step: Rules.GraderStep, _ icon: String, _ way: KeyPath<Rules.GraderBar, Rules.GraderStep>
  ) -> some View {
    Button(step.label, systemImage: icon) { grader.step(way) }
      .labelStyle(.iconOnly)
      .help(step.label)
      .disabled(step.studentId == nil)
  }
}

/// The rubric's name.
private struct GraderHead: View {
  let grader: Grader

  var body: some View {
    HStack(spacing: Look.space3) {
      Text(grader.shown.heading).font(.system(size: Look.textBase, weight: .semibold)).accessibilityAddTraits(.isHeader)
      Spacer(minLength: 0)
    }
    .frame(minHeight: 28)
  }
}

/// The grade so far.
private struct GraderFoot: View {
  let grader: Grader

  var body: some View {
    HStack {
      if let grade = grader.shown.grade {
        Text(grade.words)
          .font(.system(size: Look.textMd, weight: .semibold))
          .foregroundStyle(colour(grade))
      }
      Spacer(minLength: 0)
    }
    .padding(Look.space4)
  }

  private func colour(_ grade: Rules.GraderGrade) -> Color {
    switch grade.tone {
    case .level: Look.level(grade.level)
    case .ink: Look.text
    case .muted: Look.text2
    }
  }
}
