import SwiftUI
import TeacherKit

private typealias Labels = Rules.QuizzesLabels

/// Every question on one page, each with its answers folded into rows. The list on the left is the way to each, and
/// follows what is read (web/ByQuestion.tsx).
struct QuizQuestionsPart: View {
  let questions: [Rules.QuestionShown]
  let model: QuizModel
  @FocusState private var at: QuizBox?

  var body: some View {
    ScrollView {
      // Not lazy: a question gone to has to be there, and VoiceOver's list of headings has every one.
      VStack(alignment: .leading, spacing: 0) {
        ForEach(questions) { question in
          QuizQuestionPart(question: question, model: model, at: $at)
            .overlay(alignment: .top) {
              if question.id != questions.first?.id { Look.dividerSubtle.frame(height: 1) }
            }
        }
      }
      .padding(.horizontal, Look.space5)
      .scrollTargetLayout()
      .padding(.bottom, Look.space8)
    }
    .scrollPosition(id: Bindable(model).seen, anchor: .top)
  }
}

/// One question, with its answers folded into rows.
private struct QuizQuestionPart: View {
  let question: Rules.QuestionShown
  let model: QuizModel
  let at: FocusState<QuizBox?>.Binding
  @State private var isPassageOpen = false
  @Environment(\.accessibilityReduceMotion) private var isStill

  private var place: Door.QuestionAt { model.at(question: question.id) }

  var body: some View {
    VStack(spacing: 0) {
      HStack(alignment: .top, spacing: Look.space3) {
        VStack(alignment: .leading, spacing: 2) {
          Text("Question \(Int(question.number))").font(.system(size: Look.textMd, weight: .bold))
            .accessibilityAddTraits(.isHeader).accessibilityHeading(.h2)
          Text(question.prompt)
        }
        Spacer(minLength: 0)
        QuizTurns(
          previous: Labels.previousQuestion, next: Labels.nextQuestion,
          back: question.previous.isEmpty ? nil : { model.open(question: question.previous) },
          on: question.next.isEmpty ? nil : { model.open(question: question.next) })
      }
      .padding(.vertical, Look.space3)
      .quizRuled()
      VStack(alignment: .leading, spacing: Look.space3) {
        about
        forEveryone
        if !question.did.isEmpty {
          QuizDone(words: question.did) {
            model.act { [classId = place.classId, id = place.assessmentId] in
              try await $0.quizRowUndone(classId, assessmentId: id)
              return ""
            }
          }
          .spoken(question.did)
        }
        ForEach(question.rows) { QuizRowPart(row: $0, question: question, model: model, at: at) }
        if !question.onceTitle.isEmpty {
          Text(question.onceTitle).fontWeight(.semibold).padding(.top, Look.space2)
            .accessibilityAddTraits(.isHeader)
        }
        ForEach(question.once) { QuizOncePart(row: $0, question: question, model: model, at: at) }
      }
      .padding(.vertical, Look.space4)
      .frame(maxWidth: .infinity, alignment: .leading)
      .animation(isStill ? nil : Look.quizRows, value: question.rows.map(\.id))
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel("Question \(Int(question.number))")
  }

  @ViewBuilder private var about: some View {
    if !question.passageTitle.isEmpty || !question.passageText.isEmpty { passage }
    if let picture = question.picture {
      QuizPicture(classId: place.classId, assessmentId: place.assessmentId, id: picture)
    }
    if !question.right.isEmpty {
      HStack(spacing: Look.space3) {
        QuizMeter(share: question.rightShare, ink: Look.mark3, tall: 4)
        Text(question.right).fontWeight(.semibold).monospacedDigit().fixedSize()
      }
    }
    if !question.mostPicked.isEmpty { Text(question.mostPicked) }
  }

  private var passage: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      HStack {
        Text(question.passageTitle).bold()
        Spacer(minLength: 0)
        Button(isPassageOpen ? Labels.hidePassage : Labels.showPassage, systemImage: "eye") { isPassageOpen.toggle() }
      }
      if isPassageOpen {
        Text(question.passageText).textSelection(.enabled).fixedSize(horizontal: false, vertical: true)
      }
    }
    .padding(Look.space3)
    .background(Look.bg, in: .rect(cornerRadius: Look.radius))
  }

  /// What can be done to the question for the whole class, or what has been, with the way back.
  private var forEveryone: some View {
    HStack(spacing: Look.space2) {
      if question.forEveryone.isEmpty {
        if question.canFullPoints {
          Button(Labels.giveFullPoints, systemImage: "checkmark") { set(.fullPoints) }
        }
        Button(Labels.drop, systemImage: "xmark") { set(.dropped) }
      } else {
        QuizTag(words: question.forEveryone)
        Button(Labels.putItBack, systemImage: "arrow.uturn.backward") { [place] in
          model.act { try await $0.quizPutBack(place) }
        }
      }
    }
  }

  private func set(_ to: Door.ForEveryone) {
    model.ask { [place] rules, _ in try await rules.quizForEveryone(place, to: to) }
  }
}

/// A part of a whole, as a bar.
struct QuizMeter: View {
  let share: Double
  let ink: Color
  let tall: CGFloat

  var body: some View {
    GeometryReader { room in
      Capsule().fill(Look.surface2)
        .overlay(alignment: .leading) { Capsule().fill(ink).frame(width: room.size.width * min(1, max(0, share))) }
    }
    .frame(height: tall)
    .accessibilityHidden(true)
  }
}
