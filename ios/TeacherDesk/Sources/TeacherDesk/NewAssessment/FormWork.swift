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

  var body: some View {
    Section(Labels.studentWork) {
      HStack(alignment: .top, spacing: Look.space6) {
        VStack(alignment: .leading, spacing: Look.space4) { asks }.frame(maxWidth: .infinity, alignment: .leading)
        if work.takes { peek }
      }
    }
  }

  @ViewBuilder private var asks: some View {
    yesNo(Labels.asksWork, work.takes, .takes)
    if work.takes {
      VStack(alignment: .leading, spacing: Look.space1) {
        Text(Labels.whatKinds)
        ForEach(work.kinds) { kind in
          Toggle(
            isOn: Binding {
              kind.isOn
            } set: { _ in
              model.did(.workKind, kind.id.rawValue)
            }
          ) { Label(kind.name, systemImage: Self.symbols[kind.id] ?? "doc") }
          .toggleStyle(.checkbox)
          .disabled(!kind.canChange)
          .onHover { lit = $0 ? kind.id : lit == kind.id ? nil : lit }
        }
      }
      if !work.minutes.isEmpty { length }
      if work.hasLate { late }
      yesNo(Labels.showsFeedback, work.showsFeedback, .showsFeedback)
    }
  }

  private func yesNo(_ question: String, _ isYes: Bool, _ does: Rules.FormDoes) -> some View {
    either(question, isYes, (Labels.no, Labels.yes), does)
  }

  private func either(_ question: String, _ isOn: Bool, _ names: (String, String), _ does: Rules.FormDoes)
    -> some View
  {
    LabeledContent(question) {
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
  }

  @ViewBuilder private var length: some View {
    LabeledContent(Labels.longest) {
      TypedStep(words: work.minutes, isLeast: work.isLeast) {
        model.did(.minutes, $0)
      } step: {
        model.did(.minutesStep, String($0))
      }
    }
    if work.hasEach { either("", work.isEach, (Labels.inAll, Labels.eachStudent), .minutesEach) }
  }

  @ViewBuilder private var late: some View {
    yesNo(Labels.takesLate, work.takesLate, .takesLate)
    if work.takesLate {
      VStack(alignment: .leading, spacing: Look.space1) {
        LabeledContent(Labels.closeDate) {
          HStack(spacing: Look.space2) {
            DayBox(name: Labels.closeDate, day: work.close, addsOn: model.shown.due, canClear: true) {
              model.did(.close, $0)
            }
            if work.isEndOfTerm { Chip(words: Labels.endOfTerm) }
          }
        }
        FormNote(problem: model.problem(at: "close"))
      }
    }
  }

  /// The student's own card for this work. It follows the form, and does nothing here.
  private var peek: some View {
    let peek = work.peek
    return VStack(alignment: .leading, spacing: Look.space1) {
      Text(peek.who).font(.system(size: Look.textXs, weight: .semibold)).foregroundStyle(Look.text2)
      VStack(alignment: .leading, spacing: Look.space2) {
        HStack {
          Text(peek.module)
          Spacer(minLength: 0)
          Text(peek.due)
        }
        .font(.system(size: Look.textXs)).foregroundStyle(Look.text2)
        Text(peek.title).font(.system(size: Look.textMd, weight: .bold))
          .foregroundStyle(peek.isUntitled ? Look.text3 : Look.text)
        if !peek.category.isEmpty { Text(peek.category).font(.system(size: Look.textXs)) }
        ForEach(peek.buttons) { button in
          way(button.name, Self.peeked[button.id] ?? "doc", isLit: button.id == lit)
        }
        if !peek.hint.isEmpty { Text(peek.hint).font(.system(size: Look.textXs)).foregroundStyle(Look.text2) }
        if peek.hasGroups {
          Text(Labels.workTogether).font(.system(size: Look.textXs, weight: .semibold))
          way(Labels.startGroup, "person.2", isLit: false)
        }
      }
      .padding(Look.space3)
      .frame(width: 230, alignment: .leading)
      .background { RoundedRectangle(cornerRadius: Look.radiusLg).fill(Look.surface).strokeBorder(Look.border) }
    }
    .accessibilityElement(children: .combine)
  }

  private static let peeked: [Door.WorkKind: String] = [
    .recording: "mic", .photos: "camera", .files: "doc", .writing: "square.and.pencil", .link: "link",
  ]

  private func way(_ words: String, _ symbol: String, isLit: Bool) -> some View {
    Label(words, systemImage: symbol)
      .font(.system(size: Look.textSm, weight: .semibold))
      .foregroundStyle(isLit ? Look.onFill : Look.link)
      .frame(maxWidth: .infinity, minHeight: 28)
      .background(isLit ? Look.activeFill : Look.activeLight, in: .rect(cornerRadius: Look.radius))
  }
}
