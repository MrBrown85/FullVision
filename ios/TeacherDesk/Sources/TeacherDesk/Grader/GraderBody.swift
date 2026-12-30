import SwiftUI
import TeacherKit

private typealias Labels = Rules.GraderLabels

/// Between the bar and the foot: the status, and the grading, which differs from one kind of work to the next.
struct GraderBody: View {
  let grader: Grader
  let focus: FocusState<Grader.Focus?>.Binding

  private var shown: Rules.GraderShown { grader.shown }

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      if let benchmark = shown.benchmark {
        ViewThatFits(in: .horizontal) {
          HStack(spacing: Look.space3) {
            windows(benchmark)
            Spacer(minLength: 0)
            statuses.fixedSize()
          }
          VStack(alignment: .leading, spacing: Look.space3) {
            HStack(spacing: Look.space3) { windows(benchmark) }
            statuses.fixedSize()
          }
        }
      } else {
        HStack(spacing: Look.space3) {
          if !shown.heading.isEmpty {
            Text(shown.heading).font(.system(size: Look.textMd, weight: .semibold)).lineLimit(1).help(shown.heading)
              .accessibilityAddTraits(.isHeader)
          }
          Spacer(minLength: 0)
          if !shown.statuses.isEmpty { statuses.fixedSize() }
        }
        // A group has no statuses, and keeps their room.
        .frame(minHeight: Look.controlH)
      }
      if !shown.note.isEmpty { GraderNote(words: shown.note) }
      if let revision = shown.revision { RevisionCard(revision: revision) }
      // In a group, each member's own.
      ForEach(shown.reflections) { ReflectionCard(said: $0, grader: grader, focus: focus) }
      if !shown.separateFrom.isEmpty { SeparateFrom(words: shown.separateFrom, grader: grader) }
      if shown.notHere.isEmpty { grading } else { GraderNote(words: shown.notHere) }
      if let group = shown.group { GroupMembers(group: group, grader: grader, focus: focus) }
      if let note = shown.reportNote { ReportNoteLine(note: note, grader: grader, focus: focus).id(shown.cell) }
      // Under the cards, so it moves none of them as it comes and goes.
      if !shown.workFailed.isEmpty { WorkSaid(words: shown.workFailed, again: grader.work.tryAgain) }
    }
    .padding(.vertical, Look.space4)
    .padding(.horizontal, grader.side)
    .environment(\.graderSide, grader.side)
    .onGeometryChange(for: CGFloat.self) { [side = grader.side] in
      $0.size.width - 2 * side
    } action: {
      grader.width = $0
    }
    .modifier(FadesToNext(cell: shown.cell))
  }

  /// The time of year, where a rubric has its name.
  @ViewBuilder private func windows(_ benchmark: Rules.GraderBenchmark) -> some View {
    Segments(
      Labels.benchmarkWindow,
      selection: Binding {
        benchmark.window
      } set: {
        grader.pick($0)
      }
    ) {
      ForEach(benchmark.windows, id: \.key) { Text($0.name).tag($0.key) }
    }
    .labelsHidden()
    .fixedSize()
    Text(Labels.noGrade).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
  }

  private var statuses: some View {
    QuietBar(name: Labels.status) { [cell = shown.cell] in
      ForEach(shown.statuses, id: \.status) { each in
        QuietButton(name: each.label, isOn: each.isOn) {
          grader.pick(each.status, for: cell)
        }
      }
    }
  }

  @ViewBuilder private var grading: some View {
    ForEach(shown.cards, id: \.rowId) { GraderCard(card: $0, grader: grader, focus: focus) }
    Group {
      if let score = shown.score { ScoreCard(score: score, grader: grader, focus: focus) }
      if let complete = shown.complete { CompleteCard(complete: complete, grader: grader) }
      if let benchmark = shown.benchmark { BenchmarkCards(benchmark: benchmark, grader: grader, focus: focus) }
    }
    .modifier(Locks(isLocked: shown.isLocked))
  }
}

/// Missing or Excused: the grading is pale all over, with its words still easy to read, and takes nothing.
struct Locks: ViewModifier {
  static let pale = 0.45
  let isLocked: Bool

  func body(content: Content) -> some View { content.disabled(isLocked).opacity(isLocked ? Self.pale : 1) }
}

/// From the page's edge to what is on it.
extension EnvironmentValues { @Entry var graderSide = Look.space4 }

/// A plain button that is no paler than its card when it is off.
struct OnLockedCard: ButtonStyle {
  func makeBody(configuration: Configuration) -> some View {
    configuration.label.opacity(configuration.isPressed ? 0.75 : 1)
  }
}

/// The next student fades in where they are.
private struct FadesToNext: ViewModifier {
  let cell: Door.Cell
  @Environment(\.accessibilityReduceMotion) private var isStill

  func body(content: Content) -> some View {
    content.phaseAnimator([1.0, 0], trigger: cell) {
      $0.opacity($1)
    } animation: {
      $0 == 1 && !isStill ? Look.easeOut(Look.motionFast) : nil
    }
  }
}

/// Why something can't be graded here.
private struct GraderNote: View {
  let words: String

  var body: some View {
    Text(words)
      .font(.system(size: Look.textBase))
      .foregroundStyle(Look.noticeText)
      .padding(Look.space3)
      .frame(maxWidth: .infinity, alignment: .leading)
      .background(Look.noticeBg, in: .rect(cornerRadius: Look.radius))
  }
}

struct OnCard: ViewModifier {
  /// The keys 1 to 4 are this card's.
  var isIn = false
  var least: CGFloat = 0
  @Environment(\.graderSide) private var side

  func body(content: Content) -> some View {
    let shape = RoundedRectangle(cornerRadius: Look.radiusLg)
    content
      .padding(.vertical, Look.space4)
      .padding(.horizontal, side)
      .frame(maxWidth: .infinity, minHeight: least, alignment: .leading)
      .onSurface(Look.radiusLg, Look.shadowSm)
      .overlay {
        shape.stroke(isIn ? Look.active : Look.dividerMedium, lineWidth: isIn ? 2 : 0.5).allowsHitTesting(false)
      }
  }
}

/// A few choices in one quiet group. The one that is on is white (ui/Segments.module.css).
struct QuietBar<Buttons: View>: View {
  let name: String
  @ViewBuilder let buttons: () -> Buttons

  var body: some View {
    HStack(spacing: 2) { buttons() }
      .padding(2)
      .background(Look.segTrack, in: .rect(cornerRadius: Look.radiusSm))
      .accessibilityElement(children: .contain)
      .accessibilityLabel(name)
  }
}

struct QuietButton: View {
  let name: String
  let isOn: Bool
  let press: () -> Void

  var body: some View {
    Button(action: press) {
      Text(name)
        .font(.system(size: Look.textBase, weight: .semibold))
        .foregroundStyle(Look.text)
        .padding(.horizontal, Look.space3)
        .frame(height: 28)
        .background {
          if isOn { RoundedRectangle(cornerRadius: 6).fill(Look.segThumb).shaded(Look.shadowSm) }
        }
        .contentShape(.rect)
    }
    .buttonStyle(OnLockedCard())
    .accessibilityLabel(name)
    .accessibilityAddTraits(isOn ? .isSelected : [])
  }
}

/// What is being scored and how, with the box or the buttons beside it.
private struct Asks: View {
  let name: String
  let hint: String

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      Text(name).font(.system(size: Look.textMd, weight: .semibold)).frame(minHeight: 24).accessibilityAddTraits(
        .isHeader)
      Text(hint).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
        .fixedSize(horizontal: false, vertical: true)
    }
    .frame(minWidth: 110, alignment: .leading)
  }
}

private struct ScoreCard: View {
  let score: Rules.GraderScore
  let grader: Grader
  let focus: FocusState<Grader.Focus?>.Binding

  var body: some View {
    let isIn = focus.wrappedValue == .box(.score)
    HStack(spacing: Look.space3) {
      Asks(name: Labels.score, hint: Labels.scoreHint)
      Spacer(minLength: 0)
      TextField("", text: grader.binding(to: .score))
        .textFieldStyle(.plain)
        .font(.system(size: Look.text3xl, weight: .bold))
        .monospacedDigit()
        .multilineTextAlignment(.trailing)
        .focused(focus, equals: .box(.score))
        .padding(.horizontal, Look.space3)
        .frame(width: 120, height: 56)
        .modifier(TypedIn(isIn: isIn, radius: Look.radius) { grader.pressedBeside(.score) })
        .keptClear(grader.focus == .box(.score))
        .accessibilityLabel(score.spoken)
      Text("/ \(score.outOf)").font(.system(size: Look.textXl)).foregroundStyle(Look.text2).accessibilityHidden(true)
      // It holds its room, so a score's first digit moves nothing.
      Text(score.percent).font(.system(size: Look.textXl, weight: .semibold)).monospacedDigit()
        .frame(minWidth: 54, alignment: .trailing)
      if !score.factored.isEmpty { Text(score.factored).font(.system(size: Look.textSm)).foregroundStyle(Look.text2) }
    }
    .modifier(OnCard(least: 96))
  }
}

private struct CompleteCard: View {
  let complete: Rules.MarkOn
  let grader: Grader

  var body: some View {
    HStack(spacing: Look.space3) {
      Asks(name: Labels.mark, hint: Labels.markHint)
      Spacer(minLength: 0)
      HStack(spacing: Look.space3) { [cell = grader.shown.cell] in
        MarkButton(name: Labels.complete, icon: "checkmark", isOn: complete == .complete, colour: Look.mark(3)) {
          grader.mark(isComplete: true, for: cell)
        }
        MarkButton(name: Labels.incomplete, icon: "xmark", isOn: complete == .incomplete, colour: Look.mark(1)) {
          grader.mark(isComplete: false, for: cell)
        }
      }
      .frame(maxWidth: 628)
      .accessibilityElement(children: .contain)
      .accessibilityLabel(Labels.mark)
    }
    .modifier(OnCard())
  }
}

/// Complete or Incomplete, large. On, its two colours change places.
private struct MarkButton: View {
  let name: String
  let icon: String
  let isOn: Bool
  let colour: Color
  let press: () -> Void

  var body: some View {
    Button(action: press) {
      HStack(spacing: Look.space3) {
        Image(systemName: icon)
          .font(.system(size: 11, weight: .bold))
          .foregroundStyle(isOn ? colour : Look.onMark)
          .frame(width: 20, height: 20)
          .background(isOn ? Look.onMark : colour, in: .circle)
        Text(name).lineLimit(1)
      }
      .font(.system(size: Look.textLg, weight: .semibold))
      .foregroundStyle(isOn ? Look.onMark : Look.text)
      .frame(minWidth: 128, maxWidth: .infinity, minHeight: 64)
      .background(isOn ? colour : Look.segTrack, in: .rect(cornerRadius: Look.radiusLg))
      .contentShape(.rect)
      .animation(Look.easeOut(Look.durationMicro), value: isOn)
    }
    .buttonStyle(OnLockedCard())
    .accessibilityLabel(name)
    .accessibilityAddTraits(isOn ? .isSelected : [])
  }
}

private struct BenchmarkCards: View {
  let benchmark: Rules.GraderBenchmark
  let grader: Grader
  let focus: FocusState<Grader.Focus?>.Binding

  var body: some View {
    ForEach(benchmark.measures, id: \.name) { measure in
      VStack(alignment: .leading, spacing: Look.space2) {
        Asks(name: measure.name, hint: measure.hint)
        ViewThatFits(in: .horizontal) {
          HStack(alignment: .bottom, spacing: Look.space4) { numbers(measure) }
          VStack(alignment: .leading, spacing: Look.space3) {
            HStack(spacing: Look.space4) { ForEach(measure.boxes, id: \.field) { box($0) } }
            HStack(spacing: Look.space4) { ForEach(measure.figures, id: \.label) { figure($0) } }
          }
        }
      }
      .modifier(OnCard())
    }
  }

  @ViewBuilder private func numbers(_ measure: Rules.Measure) -> some View {
    ForEach(measure.boxes, id: \.field) { box($0) }
    HStack(spacing: Look.space6) { ForEach(measure.figures, id: \.label) { figure($0) } }
      .padding(.leading, Look.space2)
  }

  private func figure(_ figure: Rules.MeasureFigure) -> some View {
    HStack(spacing: Look.space2) {
      Text(figure.label).foregroundStyle(Look.text2)
      Text(figure.text).fontWeight(.semibold)
        .foregroundStyle(figure.level == 0 ? Look.text : Look.markWords(figure.level))
    }
    .font(.system(size: Look.textBase))
    .frame(minHeight: 40)
    .accessibilityElement(children: .combine)
  }

  private func box(_ box: Rules.MeasureBox) -> some View {
    let at = Grader.Focus.box(.number(benchmark.window, box.field))
    return under(box.label) {
      TextField("", text: grader.binding(to: .number(benchmark.window, box.field)))
        .textFieldStyle(.plain)
        .font(.system(size: Look.textXl, weight: .semibold))
        .multilineTextAlignment(.trailing)
        .focused(focus, equals: at)
        .padding(.horizontal, Look.space3)
        .frame(width: 120, height: 40)
        .modifier(
          TypedIn(isIn: focus.wrappedValue == at, radius: 10) {
            grader.pressedBeside(.number(benchmark.window, box.field))
          }
        )
        .keptClear(grader.focus == at)
        .accessibilityLabel(box.spoken)
    }
  }

  private func under(_ label: String, @ViewBuilder _ what: () -> some View) -> some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      Text(label).font(.system(size: Look.textSm, weight: .medium))
      what()
    }
  }
}
