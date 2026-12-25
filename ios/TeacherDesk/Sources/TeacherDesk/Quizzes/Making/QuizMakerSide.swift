import SwiftUI
import TeacherKit

private typealias Labels = Rules.QuizzesLabels

/// Beside the questions: the evidence each competency has, and Quiz Settings (web/making/Side.tsx).
struct QuizMakerSide: View {
  let side: Rules.MakerSide
  let maker: QuizMaker
  @State private var over: String?
  /// The columns of figures.
  private static let (questions, points): (CGFloat, CGFloat) = (72, 56)

  var body: some View {
    Group {
      panel(Labels.evidence) {
        HStack(spacing: Look.space2) {
          Spacer(minLength: 0)
          Text(Labels.questions).frame(width: Self.questions, alignment: .trailing)
          Text(Labels.points).frame(width: Self.points, alignment: .trailing)
        }
        .font(.system(size: Look.textSm)).accessibilityHidden(true)
        ForEach(side.evidence, id: \.id, content: evidence)
        Rectangle().fill(Look.dividerSubtle).frame(height: 1)
        figures(side.questions, side.points) { Text(Labels.total) }.fontWeight(.semibold).padding(.top, Look.space1)
      }
      panel(Labels.settings) { QuizSettingRows(settings: side.settings, maker: maker) }
    }
    .font(.system(size: Look.textBase))
  }

  private func panel(_ name: String, @ViewBuilder _ content: () -> some View) -> some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      Text(name).font(.system(size: Look.textBase, weight: .semibold)).accessibilityAddTraits(.isHeader)
        .padding(.bottom, Look.space1)
      content()
    }
    .padding(Look.space3)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(Look.bg, in: .rect(cornerRadius: Look.radius))
    .accessibilityElement(children: .contain)
    .accessibilityLabel(name)
  }

  /// Pressed, a row shows only its questions.
  private func evidence(_ row: Rules.MakerEvidence) -> some View {
    Button {
      maker.list(.only, row.id)
    } label: {
      figures(row.questions, row.points) {
        VStack(alignment: .leading, spacing: 0) {
          Text(row.name).lineLimit(2)
          if !row.needs.isEmpty {
            Text(row.needs).font(.system(size: Look.textXs)).fontWeight(.semibold)
              .foregroundStyle(Look.mark2Words)
          }
        }
      }
      .padding(.vertical, Look.space1)
      .frame(minHeight: 44)
      .background(
        row.isOn ? Look.activeLight : over == row.id ? Look.overlayHover : .clear,
        in: .rect(cornerRadius: Look.radiusSm)
      )
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .onHover { over = $0 ? row.id : over == row.id ? nil : over }
    .lands(maker.asks(.evidence(row.id))) { maker.list(.only, row.id) }
    .accessibilityLabel(row.spoken)
    .accessibilityAddTraits(row.isOn ? .isSelected : [])
  }

  private func figures(_ questions: Double, _ points: Double, @ViewBuilder _ name: () -> some View) -> some View {
    HStack(spacing: Look.space2) {
      name()
      Spacer(minLength: 0)
      Text(questions.formatted()).frame(width: Self.questions, alignment: .trailing)
      Text(points.formatted()).frame(width: Self.points, alignment: .trailing)
    }
    .monospacedDigit()
  }
}

/// Rows that say their setting, one open at a time.
private struct QuizSettingRows: View {
  let settings: Rules.MakerSettings
  let maker: QuizMaker
  @State private var open = ""

  var body: some View {
    row("tries", Labels.tries, settings.triesWords) { tries }
    row("order", Labels.questionOrder, settings.orderWords) {
      QuizSwitch(label: Labels.shuffleQuestions, isOn: settings.shufflesQuestions) { maker.set(.shufflesQuestions, $0) }
      QuizSwitch(label: Labels.shuffleChoices, isOn: settings.shufflesChoices) { maker.set(.shufflesChoices, $0) }
    }
    row("shown", Labels.shownOnReturn, settings.showsWords) {
      LabeledContent(Labels.grade) { Text(Labels.always) }
      QuizSwitch(label: Labels.totalPoints, isOn: settings.showsTotal) { maker.set(.showsTotal, $0) }
      QuizSwitch(label: Labels.rightAndWrong, isOn: settings.rightAndWrong) { maker.set(.rightAndWrong, $0) }
      QuizSwitch(label: Labels.rightAnswers, isOn: settings.rightAnswers) { maker.set(.rightAnswers, $0) }
    }
    row("fixes", Labels.corrections, settings.correctionsWords) { corrections }
    if settings.hasDue {
      row("after", Labels.afterDue, settings.afterWords, isKept: settings.isDayUnset) { after }
    } else {
      VStack(alignment: .leading, spacing: 0) {
        Text(Labels.afterDue).fontWeight(.semibold)
        Text(settings.afterWords).font(.system(size: Look.textSm))
      }
      .frame(minHeight: 48)
    }
  }

  private func row(
    _ id: String, _ name: String, _ value: String, isKept: Bool = false, @ViewBuilder _ content: () -> some View
  ) -> some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      Button {
        open = open == id ? "" : id
      } label: {
        HStack {
          VStack(alignment: .leading, spacing: 0) {
            Text(name).fontWeight(.semibold)
            Text(value).font(.system(size: Look.textSm)).multilineTextAlignment(.leading)
          }
          Spacer(minLength: 0)
          Image(systemName: "chevron.down").imageScale(.small)
        }
        .frame(minHeight: 48)
        .contentShape(.rect)
      }
      .buttonStyle(.plain)
      .accessibilityAddTraits(open == id ? .isSelected : [])
      if open == id || isKept {
        VStack(alignment: .leading, spacing: Look.space2) { content() }.padding(.bottom, Look.space3)
      }
    }
  }

  @ViewBuilder private var tries: some View {
    QuizChoose(
      label: Labels.tries, choices: [("1", Labels.one), ("2", Labels.two), ("0", Labels.unlimited)],
      chosen: settings.tries, isAlone: true
    ) { maker.set(.tries, $0) }
    if settings.tries != "1" {
      QuizChoose(
        label: Labels.tryCounted, choices: [("best", Labels.best), ("latest", Labels.latest)], chosen: settings.counts
      ) { maker.set(.counts, $0) }
    }
  }

  @ViewBuilder private var corrections: some View {
    QuizSwitch(label: Labels.allowCorrections, isOn: settings.allowsCorrections) { maker.set(.allowCorrections, $0) }
    if settings.allowsCorrections {
      QuizChoose(
        label: Labels.pointsBack, choices: [("nothing", Labels.none), ("half", Labels.half), ("all", Labels.all)],
        chosen: settings.pointsBack
      ) { maker.set(.pointsBack, $0) }
    }
    if !settings.answersShown.isEmpty { LabeledContent(Labels.answersShown) { Text(settings.answersShown) } }
  }

  @ViewBuilder private var after: some View {
    Picker(
      Labels.afterDue,
      selection: Binding {
        settings.afterDue
      } set: {
        maker.set(.afterDue, $0)
      }
    ) { ForEach(settings.afterChoices, id: \.id) { Text($0.name).tag($0.id) } }
    .pickerStyle(.radioGroup)
    .labelsHidden()
    if settings.afterDue == "until" {
      LabeledContent(Labels.lastDay) {
        DayBox(name: Labels.lastDay, day: settings.openUntil, addsOn: maker.form.shown.due) {
          maker.set(.openUntil, $0)
        }
      }
      if settings.isDayUnset { FormNote(problem: "Choose the last day it stays open.") }
    }
  }
}

/// The quiz as a student sees it, with no right answers. Nothing in it can be answered (web/making/Preview.tsx).
struct QuizPreviewPart: View {
  let questions: [Rules.PreviewQuestion]
  let assessmentId: Door.AssessmentId?
  let form: NewAssessmentModel
  @State private var hidden: Set<String> = []

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space5) {
      if questions.isEmpty { Text(Labels.noQuestions) }
      ForEach(questions, id: \.key) { question in
        VStack(alignment: .leading, spacing: Look.space2) {
          if !question.passageTitle.isEmpty { passage(question) }
          Text("Question \(Int(question.number))").fontWeight(.semibold)
          Text(question.prompt)
          if let picture = question.picture {
            QuizPicture(
              classId: form.classId, assessmentId: assessmentId, id: picture, description: question.pictureWords)
          }
          if !question.hint.isEmpty { Text(question.hint) }
          answer(question)
        }
        .fixedSize(horizontal: false, vertical: true)
      }
    }
    .frame(maxWidth: 640, alignment: .leading)
    .frame(maxWidth: .infinity)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.preview)
  }

  private func passage(_ question: Rules.PreviewQuestion) -> some View {
    let isShown = !hidden.contains(question.key)
    return VStack(alignment: .leading, spacing: Look.space1) {
      Text(question.passageTitle).fontWeight(.semibold)
      QuizAct(words: isShown ? Labels.hidePassage : Labels.showPassage, symbol: "eye") {
        if isShown { hidden.insert(question.key) } else { hidden.remove(question.key) }
      }
      if isShown { Text(question.passageText) }
    }
    .padding(Look.space3)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(Look.bg, in: .rect(cornerRadius: QuizCorner.box))
  }

  @ViewBuilder private func answer(_ question: Rules.PreviewQuestion) -> some View {
    ForEach(Array(question.options.enumerated()), id: \.offset) { option in
      Text(option.element)
        .padding(.horizontal, Look.space3)
        .frame(maxWidth: .infinity, minHeight: 40, alignment: .leading)
        .background { RoundedRectangle(cornerRadius: Look.radiusSm).strokeBorder(Look.border) }
    }
    if !question.sentence.isEmpty { Text(question.sentence) }
    if question.box != .none {
      HStack(spacing: Look.space2) {
        RoundedRectangle(cornerRadius: Look.radiusSm).strokeBorder(Look.border)
          .frame(height: question.box == .tall ? 120 : 40)
          .accessibilityHidden(true)
        if !question.unit.isEmpty { Text(question.unit) }
      }
    }
    if !question.levels.isEmpty {
      DisclosureGroup(Labels.levels) {
        VStack(alignment: .leading, spacing: Look.space2) {
          ForEach(Array(question.levels.enumerated()), id: \.offset) { at, level in
            HStack(spacing: Look.space1) {
              QuizTag(words: level.name, ink: Look.markWords(Double(at + 1)), fill: Look.markSoft(Double(at + 1)))
              Text(level.words)
            }
            .padding(.horizontal, Look.space3).padding(.vertical, Look.space2)
            .frame(maxWidth: .infinity, minHeight: 40, alignment: .leading)
            .background { RoundedRectangle(cornerRadius: Look.radiusSm).strokeBorder(Look.border) }
          }
        }
      }
    }
  }
}
