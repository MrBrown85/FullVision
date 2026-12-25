import SwiftUI
import TeacherKit

private typealias Labels = Rules.QuizzesLabels

/// Beside the questions: the evidence each competency has, and Quiz Settings (web/making/Side.tsx).
struct QuizMakerSide: View {
  let side: Rules.MakerSide
  let maker: QuizMaker

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space4) {
      panel(Labels.evidence) {
        HStack(spacing: Look.space2) {
          Spacer(minLength: 0)
          Text(Labels.questions)
          Text(Labels.points)
        }
        .font(.system(size: Look.textXs)).foregroundStyle(Look.text2).accessibilityHidden(true)
        ForEach(side.evidence, id: \.id, content: evidence)
        Divider()
        figures(side.questions, side.points) { Text(Labels.total) }.fontWeight(.semibold)
      }
      panel(Labels.settings) { QuizSettingRows(settings: side.settings, maker: maker) }
    }
    .font(.system(size: Look.textSm))
  }

  private func panel(_ name: String, @ViewBuilder _ content: () -> some View) -> some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      Text(name).font(.system(size: Look.textBase, weight: .semibold)).accessibilityAddTraits(.isHeader)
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
          if !row.needs.isEmpty { Text(row.needs).font(.system(size: Look.textXs)).foregroundStyle(Look.noticeText) }
        }
      }
      .padding(Look.space1)
      .background(row.isOn ? Look.activeLight : .clear, in: .rect(cornerRadius: Look.radiusXs))
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .lands(maker.asks(.evidence(row.id))) { maker.list(.only, row.id) }
    .accessibilityLabel(row.spoken)
    .accessibilityAddTraits(row.isOn ? .isSelected : [])
  }

  private func figures(_ questions: Double, _ points: Double, @ViewBuilder _ name: () -> some View) -> some View {
    HStack(spacing: Look.space2) {
      name()
      Spacer(minLength: 0)
      Text(questions.formatted()).frame(width: 28, alignment: .trailing)
      Text(points.formatted()).frame(width: 34, alignment: .trailing)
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
        Text(settings.afterWords)
      }
    }
  }

  private func row(
    _ id: String, _ name: String, _ value: String, isKept: Bool = false, @ViewBuilder _ content: () -> some View
  ) -> some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      Button {
        open = open == id ? "" : id
      } label: {
        HStack {
          VStack(alignment: .leading, spacing: 0) {
            Text(name).fontWeight(.semibold)
            Text(value).multilineTextAlignment(.leading)
          }
          Spacer(minLength: 0)
          Image(systemName: open == id || isKept ? "chevron.up" : "chevron.down").imageScale(.small)
        }
        .contentShape(.rect)
      }
      .buttonStyle(.plain)
      .accessibilityAddTraits(open == id ? .isSelected : [])
      if open == id || isKept { content() }
    }
  }

  @ViewBuilder private var tries: some View {
    choose(Labels.tries, [("1", Labels.one), ("2", Labels.two), ("0", Labels.unlimited)], settings.tries, .tries)
    if settings.tries != "1" {
      Text(Labels.tryCounted)
      choose(Labels.tryCounted, [("best", Labels.best), ("latest", Labels.latest)], settings.counts, .counts)
    }
  }

  @ViewBuilder private var corrections: some View {
    QuizSwitch(label: Labels.allowCorrections, isOn: settings.allowsCorrections) { maker.set(.allowCorrections, $0) }
    if settings.allowsCorrections {
      Text(Labels.pointsBack)
      choose(
        Labels.pointsBack, [("nothing", Labels.none), ("half", Labels.half), ("all", Labels.all)], settings.pointsBack,
        .pointsBack)
    }
    if !settings.answersShown.isEmpty { LabeledContent(Labels.answersShown) { Text(settings.answersShown) } }
  }

  private func choose(
    _ label: String, _ choices: [(id: String, name: String)], _ chosen: String, _ does: Rules.SettingDoes
  ) -> some View {
    QuizChoose(label: label, choices: choices, chosen: chosen, isAlone: true) { maker.set(does, $0) }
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
          Text("Question \(Int(question.number))").bold()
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
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.preview)
  }

  private func passage(_ question: Rules.PreviewQuestion) -> some View {
    let isShown = !hidden.contains(question.key)
    return VStack(alignment: .leading, spacing: Look.space2) {
      HStack {
        Text(question.passageTitle).bold()
        Spacer(minLength: 0)
        QuizAct(words: isShown ? Labels.hidePassage : Labels.showPassage, symbol: "eye") {
          if isShown { hidden.insert(question.key) } else { hidden.remove(question.key) }
        }
      }
      if isShown { Text(question.passageText) }
    }
    .padding(Look.space3)
    .background(Look.bg, in: .rect(cornerRadius: Look.radius))
  }

  @ViewBuilder private func answer(_ question: Rules.PreviewQuestion) -> some View {
    ForEach(Array(question.options.enumerated()), id: \.offset) { option in
      Text(option.element)
        .padding(.horizontal, Look.space3)
        .frame(maxWidth: .infinity, minHeight: 34, alignment: .leading)
        .background { RoundedRectangle(cornerRadius: Look.radiusSm).strokeBorder(Look.border) }
    }
    if !question.sentence.isEmpty { Text(question.sentence) }
    if question.box != .none {
      HStack(spacing: Look.space2) {
        RoundedRectangle(cornerRadius: Look.radiusSm).strokeBorder(Look.border)
          .frame(maxWidth: question.box == .tall ? .infinity : 260)
          .frame(height: question.box == .tall ? 90 : 34)
          .accessibilityHidden(true)
        if !question.unit.isEmpty { Text(question.unit) }
      }
    }
    if !question.levels.isEmpty {
      DisclosureGroup(Labels.levels) {
        VStack(alignment: .leading, spacing: Look.space1) {
          ForEach(Array(question.levels.enumerated()), id: \.offset) { at, level in
            Text("\(Text(level.name).bold()) \(level.words)").padding(Look.space1)
              .frame(maxWidth: .infinity, alignment: .leading)
              .background(Look.markSoft(Double(at + 1)), in: .rect(cornerRadius: Look.radiusXs))
          }
        }
      }
    }
  }
}
