import SwiftUI
import TeacherKit

private typealias Labels = Rules.NewAssessmentLabels

/// What students are asked to send, how long, how late, and what they get back, with a copy of the student's card beside
/// it (web/StudentWork.tsx).
struct FormStudentWork: View {
  let work: Rules.WorkAskedShown
  let model: NewAssessmentModel
  /// The kind the pointer rests on, whose button lights on the student's card.
  @State private var lit: Door.WorkKind?

  private static let symbols: [Door.WorkKind: String] = [
    .photos: "photo", .files: "doc", .writing: "square.and.pencil", .recording: "mic", .link: "link",
  ]

  /// How wide the answers are beside their questions, and the student's card beside both.
  private static let answers: CGFloat = 340
  private static let card: CGFloat = 280

  var body: some View {
    FormCard(title: Labels.studentWork) {
      HStack(alignment: .top, spacing: Look.space5) {
        VStack(alignment: .leading, spacing: 0) { asks }.frame(maxWidth: .infinity, alignment: .leading)
        peek.frame(width: Self.card)
      }
    }
  }

  @ViewBuilder private var asks: some View {
    group(isFirst: true) {
      yesNo("paperplane", Labels.asksWork, work.takes, .takes)
      if work.takes {
        ask(nil, Labels.whatKinds) { kinds }
        if !work.minutes.isEmpty { ask(nil, Labels.longest) { length } }
      }
    }
    if work.takes, work.hasLate {
      group {
        yesNo("clock", Labels.takesLate, work.takesLate, .takesLate)
        if work.takesLate { ask(nil, Labels.closeDate) { close } }
      }
    }
    if work.takes { group { yesNo("eye", Labels.showsFeedback, work.showsFeedback, .showsFeedback) } }
  }

  private func group(isFirst: Bool = false, @ViewBuilder _ asks: () -> some View) -> some View {
    VStack(alignment: .leading, spacing: Look.space2) { asks() }
      .padding(.top, isFirst ? 0 : Look.space3)
      .padding(.bottom, Look.space3)
      .overlay(alignment: .top) { if !isFirst { Look.dividerSubtle.frame(height: 1) } }
  }

  /// A question, and its answer beside it. One with no icon follows from the one above.
  private func ask(_ symbol: String?, _ question: String, @ViewBuilder _ answer: () -> some View) -> some View {
    HStack(spacing: Look.space2) {
      HStack(alignment: .firstTextBaseline, spacing: Look.space2) {
        Image(systemName: symbol ?? "circle").foregroundStyle(Look.text2).frame(width: Look.space4)
          .opacity(symbol == nil ? 0 : 1).accessibilityHidden(true)
        Text(question).font(.system(size: Look.textBase, weight: symbol == nil ? .medium : .semibold))
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      HStack(spacing: Look.space2) { answer() }.frame(width: Self.answers, alignment: .leading)
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(question)
  }

  private func yesNo(_ symbol: String, _ question: String, _ isYes: Bool, _ does: Rules.FormDoes) -> some View {
    ask(symbol, question) { either(question, isYes, (Labels.no, Labels.yes), does) }
  }

  private func either(_ question: String, _ isOn: Bool, _ names: (String, String), _ does: Rules.FormDoes)
    -> some View
  {
    Picker(
      question,
      selection: Binding {
        isOn
      } set: {
        model.did(does, $0)
      }
    ) {
      Text(names.0).tag(false)
      Text(names.1).tag(true)
    }
    .pickerStyle(.segmented).labelsHidden().fixedSize()
  }

  private var kinds: some View {
    LazyVGrid(columns: Array(repeating: GridItem(spacing: Look.space2), count: 2), spacing: Look.space2) {
      ForEach(work.kinds) { kind in
        FormTick(
          symbol: Self.symbols[kind.id] ?? "doc", name: kind.name, isOn: kind.isOn, isHeld: !kind.canChange
        ) { model.did(.workKind, kind.id.rawValue) }
        .onHover { lit = $0 ? kind.id : lit == kind.id ? nil : lit }
      }
    }
  }

  @ViewBuilder private var length: some View {
    TypedStep(words: work.minutes, isLeast: work.isLeast) {
      model.did(.minutes, $0)
    } step: {
      model.did(.minutesStep, String($0))
    }
    if work.hasEach { either(Labels.longest, work.isEach, (Labels.inAll, Labels.eachStudent), .minutesEach) }
  }

  @ViewBuilder private var close: some View {
    DayBox(name: Labels.closeDate, day: work.close, addsOn: model.shown.due, canClear: true) { model.did(.close, $0) }
    let problem = model.problem(at: "close")
    FormNote(problem: problem, hint: work.closeTag)
  }

  /// The student's own card for this work. It follows the form, and does nothing here.
  private var peek: some View {
    let peek = work.peek
    let shape = RoundedRectangle(cornerRadius: Look.radiusLg)
    return VStack(alignment: .leading, spacing: Look.space3) {
      Text(peek.who).font(.system(size: Look.textSm, weight: .bold)).foregroundStyle(Look.text2)
      VStack(alignment: .leading, spacing: Look.space2) {
        HStack {
          Text(peek.module)
          Spacer(minLength: 0)
          Text(peek.due)
        }
        .font(.system(size: Look.textXs, weight: .bold)).foregroundStyle(Look.text2)
        Text(peek.title).font(.system(size: Look.textLg, weight: .bold))
          .foregroundStyle(peek.isUntitled ? Look.text3 : Look.text)
        if !peek.category.isEmpty {
          Text(peek.category).font(.system(size: Look.textXs, weight: .bold)).foregroundStyle(Look.btnTintText)
            .padding(.horizontal, Look.space2)
            .padding(.vertical, 2)
            .background(Look.btnTint, in: .capsule)
        }
        ForEach(peek.buttons) { button in
          PeekWay(
            words: button.name, symbol: Self.peeked[button.id] ?? "doc",
            look: button.id == peek.buttons.first?.id ? .main : .tint, isLit: button.id == lit)
        }
        FormNote(hint: peek.hint)
        if peek.hasGroups {
          Text(Labels.workTogether).font(.system(size: Look.textSm, weight: .bold))
          PeekWay(words: Labels.startGroup, symbol: "person.2", look: .line)
        }
      }
      .padding(Look.space4)
      .frame(maxWidth: .infinity, alignment: .leading)
      .background { shape.fill(Look.surface).shadow(color: Look.dividerMedium, radius: 1.5, y: 1) }
      .overlay { shape.strokeBorder(Look.dividerSubtle) }
      if !peek.seenBy.isEmpty { FormNote(hint: peek.seenBy).padding(.horizontal, 2) }
    }
    .accessibilityElement(children: .combine)
  }

  private static let peeked: [Door.WorkKind: String] = [
    .recording: "mic", .photos: "camera", .files: "doc", .writing: "square.and.pencil", .link: "link",
  ]

}

/// A picture of a button on the student's page: it does nothing here.
private struct PeekWay: View {
  enum Kind { case main, tint, line }
  let words: String
  let symbol: String
  let look: Kind
  var isLit = false

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: 10)
    HStack(spacing: Look.space2) {
      Image(systemName: symbol)
      Text(words)
    }
    .font(.system(size: Look.textBase, weight: .semibold))
    .foregroundStyle(look == .main ? Look.onFill : look == .tint ? Look.btnTintText : Look.text)
    .frame(maxWidth: .infinity, minHeight: 36)
    .background(look == .main ? Look.activeFill : look == .tint ? Look.btnTint : .clear, in: shape)
    .overlay { if look == .line { shape.strokeBorder(Look.border) } }
    .overlay { if isLit { shape.inset(by: -3).stroke(Look.active, lineWidth: 2) } }
  }
}
