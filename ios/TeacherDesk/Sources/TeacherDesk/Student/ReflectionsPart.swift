import SwiftUI
import TeacherKit

private typealias Labels = Rules.StudentLabels

/// The student's reflections from questionnaires, as they wrote them, with what they left blank
/// (features/student/web/Reflections.tsx).
struct ReflectionsPart: View {
  let reflections: [Rules.ShownReflection]
  /// How many competencies the student has said something of, under Goals.
  let reflected: Int
  /// Their answers have come.
  let isKnown: Bool
  let model: StudentModel

  var body: some View {
    let isSeveral = reflections.count > 1
    VStack(alignment: .leading, spacing: Look.space4) {
      HStack(alignment: .firstTextBaseline) {
        PartTitle(Labels.reflections, level: .h3)
        Spacer()
        Text(isSeveral ? Labels.newestFirst : reflections.first?.about ?? "").foregroundStyle(Look.text2)
      }
      if reflections.isEmpty, isKnown {
        Text(none).foregroundStyle(Look.text2).fixedSize(horizontal: false, vertical: true)
      }
      ForEach(reflections) { one in
        if one.id != reflections.first?.id { Look.border.frame(height: 1) }
        if isSeveral {
          HStack(alignment: .firstTextBaseline, spacing: Look.space2) {
            PartTitle(one.title, size: Look.textLg, level: .h4)
            Text(one.about).foregroundStyle(Look.text2)
          }
        }
        ForEach(one.parts.indices, id: \.self) { part(one.parts[$0]) }
      }
    }
  }

  /// Says where the competency reflections are, when those are all there is.
  private var none: String {
    guard reflected > 0 else { return "No reflections from \(model.name) yet." }
    let there = reflected == 1 ? "1 competency reflection is" : "\(reflected) competency reflections are"
    return "No questionnaire reflections from \(model.name) yet. \(there) under Goals."
  }

  private func part(_ part: Door.ReflectionPart) -> some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      if !part.heading.isEmpty { PartTitle(part.heading, size: Look.textMd, level: .h5) }
      if !part.under.isEmpty { Text(part.under).foregroundStyle(Look.text2) }
      ForEach(part.answers.indices, id: \.self) {
        AnswerShown(question: part.answers[$0].question, answer: part.answers[$0].answer)
      }
      ForEach(part.steps.indices, id: \.self) { step(part.steps[$0]) }
    }
  }

  private func step(_ step: Door.StepChosen) -> some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      if !step.name.isEmpty { Text(step.name).bold() }
      Text(step.question).foregroundStyle(Look.text2).fixedSize(horizontal: false, vertical: true)
      if step.step >= 1, step.step <= 4 {
        let chosen = Int(step.step) - 1
        HStack(spacing: 2) {
          ForEach(SelfSteps.names.indices, id: \.self) { at in
            Text(SelfSteps.names[at])
              .font(.system(size: Look.textSm, weight: at == chosen ? .bold : .regular))
              .foregroundStyle(at == chosen ? Look.surface : Look.text2)
              .padding(.horizontal, Look.space3)
              .padding(.vertical, Look.space1)
              .background(at == chosen ? Look.text : Look.segTrack)
          }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(model.name) chose \(SelfSteps.names[chosen])")
      } else {
        Text(Labels.noStep).foregroundStyle(Look.text2)
      }
      AnswerShown(question: Labels.why, answer: step.why)
    }
    .padding(Look.space4)
    .frame(maxWidth: .infinity, alignment: .leading)
    .boxed()
  }
}

/// What the student said about the feedback they got back (features/student/web/FeedbackSaid.tsx).
struct FeedbackSaidPart: View {
  let said: Rules.FeedbackShown
  let model: StudentModel

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      HStack(alignment: .top, spacing: Look.space4) {
        if let now = said.workingOn {
          box(Labels.workingOn) {
            Bubble(words: now.plan)
            Text(now.from).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
              .fixedSize(horizontal: false, vertical: true)
          }
        }
        box(Labels.reflectingSoFar) {
          ForEach(said.soFar, id: \.self) { Text("• \($0)") }
          if !said.waiting.isEmpty { Text("• \(Text(said.waiting).bold())") }
        }
      }
      .fixedSize(horizontal: false, vertical: true)
      HStack {
        PartTitle(Labels.reflectionsOnFeedback, level: .h3)
        Spacer()
        if said.hasAny {
          Picker(Labels.show, selection: Bindable(model.choices).said) {
            Text(Labels.all).tag(Rules.SaidFilter.all)
            Text(Labels.questions).tag(Rules.SaidFilter.questions)
            Text(Labels.plans).tag(Rules.SaidFilter.plans)
          }
          .pickerStyle(.segmented)
          .labelsHidden()
          .fixedSize()
        }
      }
      if !said.empty.isEmpty { Text(said.empty).foregroundStyle(Look.text2) }
      ForEach(said.cards) { card($0) }
    }
  }

  private func box(_ title: String, @ViewBuilder _ words: () -> some View) -> some View {
    VStack(alignment: .leading, spacing: 10) {
      PartTitle(title, size: Look.textMd, level: .h4)
      words()
    }
    .padding(Look.space4)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .boxed()
  }

  private func card(_ card: Rules.SaidCard) -> some View {
    VStack(alignment: .leading, spacing: 10) {
      HStack(spacing: Look.space2) {
        PartTitle(card.title, size: Look.textMd, level: .h4)
        if let grade = card.grade { LevelPill(grade) }
        Text(card.makesSense ? Labels.makesSense : Labels.notSure)
          .font(.system(size: Look.textXs, weight: .bold))
          .foregroundStyle(card.makesSense ? Look.okText : Look.noticeText)
          .padding(.horizontal, Look.space2)
          .padding(.vertical, 2)
          .background(card.makesSense ? Look.okBg : Look.noticeBg, in: .rect(cornerRadius: Look.radiusXs))
        Spacer(minLength: 0)
        Text(card.day).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
      }
      ForEach(card.lines.indices, id: \.self) { line(card.lines[$0], card.id) }
    }
    .padding(Look.space4)
    .boxed()
  }

  @ViewBuilder private func line(_ line: Rules.SaidLine, _ id: Door.AssessmentId) -> some View {
    switch line.kind {
    case .line: Text(line.words).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
    case .waits:
      HStack(spacing: Look.space3) {
        Text(Labels.notAnswered).font(.system(size: Look.textSm, weight: .semibold)).foregroundStyle(Look.link)
        Button(Labels.answerInGrader) { model.grade(id) }
      }
    case .student: AnswerShown(question: line.label, answer: line.words)
    case .teacher:
      VStack(alignment: .leading, spacing: Look.space1) {
        Text(line.label).font(.system(size: Look.textSm, weight: .semibold)).foregroundStyle(Look.text2)
        Text(line.words).font(.system(size: Look.textMd)).textSelection(.enabled)
          .fixedSize(horizontal: false, vertical: true)
      }
    }
  }
}
