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
            Text(shown.heading).font(.system(size: Look.textBase, weight: .semibold)).accessibilityAddTraits(.isHeader)
          }
          Spacer(minLength: 0)
          if !shown.statuses.isEmpty { statuses }
        }
      }
      if !shown.note.isEmpty { GraderNote(words: shown.note) }
      if let revision = shown.revision { RevisionCard(revision: revision) }
      // In a group, each member's own.
      ForEach(shown.reflections) { ReflectionCard(said: $0, grader: grader, focus: focus) }
      if !shown.separateFrom.isEmpty { SeparateFrom(words: shown.separateFrom, grader: grader) }
      if shown.notHere.isEmpty { grading } else { GraderNote(words: shown.notHere) }
      if let group = shown.group { GroupMembers(group: group, grader: grader) }
      if let note = shown.reportNote { ReportNoteLine(note: note, grader: grader, focus: focus).id(shown.cell) }
      // Under the cards, so it moves none of them as it comes and goes.
      if !shown.workFailed.isEmpty { WorkSaid(words: shown.workFailed, again: grader.work.tryAgain) }
    }
    .padding(Look.space4)
    .onGeometryChange(for: CGFloat.self) {
      $0.size.width - 2 * Look.space4
    } action: {
      grader.width = $0
    }
    .modifier(FadesToNext(cell: shown.cell))
  }

  /// The time of year, where a rubric has its name.
  @ViewBuilder private func windows(_ benchmark: Rules.GraderBenchmark) -> some View {
    Picker(
      Labels.benchmarkWindow,
      selection: Binding {
        benchmark.window
      } set: {
        grader.pick($0)
      }
    ) {
      ForEach(benchmark.windows, id: \.key) { Text($0.name).tag($0.key) }
    }
    .pickerStyle(.segmented)
    .labelsHidden()
    .fixedSize()
    Text(Labels.noGrade).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
  }

  private var statuses: some View {
    QuietBar(name: Labels.status) { [cell = shown.cell] in
      ForEach(shown.statuses, id: \.status) { each in
        QuietButton(name: each.label, isOn: each.isOn, colour: Self.colour(each.status)) {
          grader.pick(each.status, for: cell)
        }
      }
    }
  }

  static func colour(_ status: Door.Status) -> Color {
    switch status {
    case .missing: Look.score1Dark
    case .excused: Look.accentPurple
    case .late: Look.markLate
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
  static let pale = 0.65
  let isLocked: Bool

  func body(content: Content) -> some View { content.disabled(isLocked).opacity(isLocked ? Self.pale : 1) }
}

/// A plain button that is no paler than its card when it is off.
struct OnLockedCard: ButtonStyle {
  func makeBody(configuration: Configuration) -> some View {
    configuration.label.opacity(configuration.isPressed ? 0.75 : 1)
  }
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

  func body(content: Content) -> some View {
    content
      .padding(Look.space4)
      .frame(maxWidth: .infinity, alignment: .leading)
      .background(Look.surface, in: .rect(cornerRadius: Look.radiusLg))
      .overlay {
        RoundedRectangle(cornerRadius: Look.radiusLg).strokeBorder(
          isIn ? Look.active : Look.dividerMedium, lineWidth: isIn ? 2 : 1)
      }
      .shadow(color: .black.opacity(0.06), radius: 1, y: 1)
  }
}

/// A few choices in one quiet group, as the levels are: only the one that is on has weight and colour.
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
  var icon: String?
  let isOn: Bool
  let colour: Color
  let press: () -> Void

  var body: some View {
    Button(action: press) {
      // As wide in bold as not, so nothing beside it moves.
      words.fontWeight(.bold).hidden()
        .overlay { words.fontWeight(isOn ? .bold : .medium).fixedSize() }
        .font(.system(size: Look.textBase))
        .foregroundStyle(isOn ? Look.onMark : Look.text)
        .padding(.horizontal, Look.space3)
        .frame(minHeight: 26)
        .background { if isOn { RoundedRectangle(cornerRadius: 6).fill(colour) } }
        .contentShape(.rect)
    }
    .buttonStyle(OnLockedCard())
    .accessibilityLabel(name)
    .accessibilityAddTraits(isOn ? .isSelected : [])
  }

  private var words: some View {
    HStack(spacing: Look.space1) {
      if let icon { Image(systemName: icon) }
      Text(name)
    }
  }
}

/// What is being scored and how, with the box or the buttons beside it.
private struct Asks: View {
  let name: String
  let hint: String

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      Text(name).font(.system(size: Look.textMd, weight: .semibold)).accessibilityAddTraits(.isHeader)
      Text(hint).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
        .fixedSize(horizontal: false, vertical: true)
    }
    .frame(minWidth: 110, maxWidth: 236, alignment: .leading)
  }
}

private struct ScoreCard: View {
  let score: Rules.GraderScore
  let grader: Grader
  let focus: FocusState<Grader.Focus?>.Binding

  var body: some View {
    let isIn = focus.wrappedValue == .box(.score)
    HStack(spacing: Look.space4) {
      Asks(name: Labels.score, hint: Labels.scoreHint)
      TextField("", text: grader.binding(to: .score))
        .textFieldStyle(.plain)
        .font(.system(size: 30, weight: .bold))
        .multilineTextAlignment(.trailing)
        .focused(focus, equals: .box(.score))
        .padding(.horizontal, Look.space4)
        .frame(width: 120, height: 56)
        .background(isIn ? Look.surface : Look.controlFill, in: .rect(cornerRadius: 12))
        .overlay { RoundedRectangle(cornerRadius: 12).strokeBorder(isIn ? Look.active : .clear, lineWidth: 2) }
        .keptClear(grader.focus == .box(.score))
        .accessibilityLabel(score.spoken)
      Text("/ \(score.outOf)").font(.system(size: 30, weight: .light)).accessibilityHidden(true)
      if !score.percent.isEmpty { Chip(words: score.percent) }
      if !score.factored.isEmpty { Text(score.factored).font(.system(size: Look.textSm)).foregroundStyle(Look.text2) }
    }
    .modifier(OnCard())
  }
}

private struct CompleteCard: View {
  let complete: Rules.MarkOn
  let grader: Grader

  var body: some View {
    HStack(spacing: Look.space4) {
      Asks(name: Labels.mark, hint: Labels.markHint)
      QuietBar(name: Labels.mark) { [cell = grader.shown.cell] in
        QuietButton(name: Labels.complete, icon: "checkmark", isOn: complete == .complete, colour: Look.level(3)) {
          grader.mark(isComplete: true, for: cell)
        }
        QuietButton(name: Labels.incomplete, icon: "xmark", isOn: complete == .incomplete, colour: Look.level(1)) {
          grader.mark(isComplete: false, for: cell)
        }
      }
    }
    .modifier(OnCard())
  }
}

private struct BenchmarkCards: View {
  let benchmark: Rules.GraderBenchmark
  let grader: Grader
  let focus: FocusState<Grader.Focus?>.Binding

  var body: some View {
    ForEach(benchmark.measures, id: \.name) { measure in
      // Beside a student's work the numbers go under what they are.
      ViewThatFits(in: .horizontal) {
        HStack(spacing: Look.space4) {
          Asks(name: measure.name, hint: measure.hint).frame(width: 236)
          numbers(measure)
        }
        VStack(alignment: .leading, spacing: Look.space2) {
          Asks(name: measure.name, hint: measure.hint)
          HStack(spacing: Look.space4) { numbers(measure) }
        }
      }
      .modifier(OnCard())
    }
  }

  @ViewBuilder private func numbers(_ measure: Rules.Measure) -> some View {
    ForEach(measure.boxes, id: \.field) { box($0) }
    ForEach(measure.figures, id: \.label) { figure in
      under(figure.label) {
        Text(figure.text)
          .font(.system(size: Look.textLg, weight: .semibold))
          .foregroundStyle(figure.level == 0 ? Look.text : Look.level(figure.level))
          .frame(minWidth: 72, minHeight: 40, alignment: .leading)
      }
      .accessibilityElement(children: .combine)
    }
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
        .frame(width: 84, height: 40)
        .background(Look.controlFill, in: .rect(cornerRadius: Look.radius))
        .overlay {
          RoundedRectangle(cornerRadius: Look.radius)
            .strokeBorder(focus.wrappedValue == at ? Look.active : .clear, lineWidth: 2)
        }
        .keptClear(grader.focus == at)
        .accessibilityLabel(box.spoken)
    }
  }

  private func under(_ label: String, @ViewBuilder _ what: () -> some View) -> some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      Text(label).font(.system(size: Look.textXs)).foregroundStyle(Look.text2)
      what()
    }
  }
}
