import SwiftUI
import TeacherKit

private typealias Labels = Rules.ReportingLabels

/// One student: what FullVision knows of them at the left, and their comment at the right
/// (features/reporting/web/WritingPage.tsx).
struct WritingPage: View {
  let shown: Rules.CommentStudent
  let writing: Rules.WritingShown
  let model: WriteCommentsModel
  @State private var width: CGFloat = 1400
  @Environment(\.accessibilityReduceMotion) private var isStill

  /// Narrower than this the two stand one over the other, in one scroll.
  private static let beside: CGFloat = 1040

  var body: some View {
    Group {
      if width >= Self.beside {
        HStack(spacing: Look.space5) {
          ZStack {
            ScrollViewReader { scroll in
              ScrollView { boxes.padding([.vertical, .leading], Look.space6).padding(.trailing, Look.space1) }
                .modifier(GoesToSettle(visit: model.visit, scroll: scroll))
            }
            .accessibilityHidden(model.visit.panel != nil)
            panel
          }
          ScrollViewReader { scroll in
            ScrollView { comment.padding(.vertical, Look.space6) }
              .modifier(GoesToSettle(visit: model.visit, scroll: scroll))
          }
          .frame(width: 540)
        }
        .padding(.trailing, Look.space6)
      } else {
        ZStack {
          ScrollViewReader { scroll in
            ScrollView {
              VStack(spacing: Look.space4) {
                boxes
                comment
              }
              .padding(Look.space4)
            }
            .modifier(GoesToSettle(visit: model.visit, scroll: scroll))
          }
          panel
        }
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .onGeometryChange(for: CGFloat.self) {
      $0.size.width
    } action: {
      width = $0
    }
    .contentShape(.rect)
    .onTapGesture { model.pick(nil) }
    .focusable()
    .focusEffectDisabled()
    .onKeyPress(keys: [.upArrow, .downArrow]) { press in
      guard press.modifiers.isDisjoint(with: [.command, .option, .control, .shift]) else { return .ignored }
      model.step(isDown: press.key == .downArrow)
      return .handled
    }
  }

  private var boxes: some View {
    VStack(alignment: .leading, spacing: 10) {
      StudentTop(shown: shown, model: model)
      ForEach(writing.boxes, id: \.key) { FactBox(box: $0, writing: writing, model: model) }
    }
    // A sentence moved, put in or taken out glides, and so do the boxes it shifts.
    .animation(
      isStill ? nil : .easeOut(duration: Look.durationNormal),
      value: writing.boxes.flatMap { ($0.loose + $0.facts.flatMap(\.lines)).map(\.key) }
    )
    .coordinateSpace(.named(SentenceDrag.space))
  }

  private var comment: some View {
    CommentCard(shown: shown, writing: writing, model: model)
  }

  @ViewBuilder private var panel: some View {
    if let panel = model.visit.panel, let place = model.place {
      WritingPanel(panel: panel, place: place, writing: writing, model: model)
    }
  }
}

/// Brings what stops an approval into view.
private struct GoesToSettle: ViewModifier {
  let visit: CommentVisit
  let scroll: ScrollViewProxy

  func body(content: Content) -> some View {
    content.onChange(of: visit.settling) { _, now in
      if !now.isEmpty { withAnimation { scroll.scrollTo("settle", anchor: .center) } }
    }
  }
}

/// Who it is, and a search of the boxes.
private struct StudentTop: View {
  let shown: Rules.CommentStudent
  let model: WriteCommentsModel

  var body: some View {
    @Bindable var visit = model.visit
    HStack(spacing: 14) {
      StudentPicture(student: shown.student)
      VStack(alignment: .leading, spacing: 2) {
        PartTitle(shown.student.name, level: .h1)
        HStack(spacing: 0) {
          Text(shown.facts.map { "\($0) · " }.joined()).foregroundStyle(Look.text2)
          GoButton(Labels.studentDashboard) { model.desk.place = .student(shown.student.id) }
        }
        .font(.system(size: Look.textSm))
      }
      Spacer(minLength: Look.space2)
      SearchField(label: Labels.searchLabel, hint: Labels.search, text: $visit.search).frame(maxWidth: 240)
    }
    .padding(.horizontal, Look.space1)
    .padding(.bottom, Look.space1)
  }
}

/// A box to search in, with a way to clear it.
struct SearchField: View {
  let label: String
  let hint: String
  @Binding var text: String
  var takesKeyboard = false
  @FocusState private var hasKeyboard: Bool

  var body: some View {
    TextField(hint, text: $text)
      .textFieldStyle(.roundedBorder)
      .focused($hasKeyboard)
      .accessibilityLabel(label)
      .overlay(alignment: .trailing) {
        if !text.isEmpty {
          Button(Labels.clearSearch, systemImage: "xmark.circle.fill") { text = "" }
            .labelStyle(.iconOnly)
            .buttonStyle(.plain)
            .foregroundStyle(Look.text2)
            .padding(.trailing, 6)
        }
      }
      .onExitCommand { if text.isEmpty { hasKeyboard = false } else { text = "" } }
      .onAppear { if takesKeyboard { hasKeyboard = true } }
  }
}

/// A word or a count beside something.
struct WordChip: View {
  enum Kind { case plain, own, up, done, warn }

  let words: String
  var kind = Kind.plain
  var tip = ""

  init(_ words: String, _ kind: Kind = .plain, tip: String = "") {
    (self.words, self.kind, self.tip) = (words, kind, tip)
  }

  var body: some View {
    let (ink, fill): (Color, Color) =
      switch kind {
      case .plain: (Look.text, Look.controlFill)
      case .own: (Look.btnTintText, Look.btnTint)
      case .up: (Look.okText, Look.okBg)
      case .done: (Look.score3Text, Look.score3Bg)
      case .warn: (Look.score2Text, Look.score2Bg)
      }
    Text(words)
      .font(.system(size: Look.textXs, weight: .semibold))
      .foregroundStyle(ink)
      .padding(.horizontal, 7)
      .frame(height: 20)
      .background(fill, in: .capsule)
      .fixedSize()
      .help(tip)
  }
}

extension Rules.BoxKey {
  /// Each box has its own colour, in its box and in the comment.
  var colour: Color {
    switch self {
    case .grade: Look.partGrade
    case .best: Look.partBest
    case .strength: Look.partStrength
    case .habits: Look.partHabits
    case .attendance: Look.partAttendance
    case .voice: Look.partVoice
    case .observations: Look.partObservations
    case .missing: Look.partMissing
    case .next: Look.partNext
    case .class: Look.partClass
    case .yours: Look.partYours
    }
  }

  var icon: String {
    switch self {
    case .grade: "chart.bar.fill"
    case .best: "star"
    case .strength: "checkmark"
    case .habits: "clock"
    case .attendance: "calendar"
    case .voice: "bubble.left"
    case .observations: "eye"
    case .missing: "doc"
    case .next: "arrow.right"
    case .class: "flag"
    case .yours: "pencil"
    }
  }
}
