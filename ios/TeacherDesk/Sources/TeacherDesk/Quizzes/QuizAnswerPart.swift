import SwiftUI
import TeacherKit

private typealias Labels = Rules.QuizzesLabels

/// One answer: how it is marked, what was said and what is right, with what the teacher can give it (web/Answers.tsx).
struct QuizAnswerPart: View {
  let answer: Rules.QuizAnswerShown
  let student: Rules.StudentShown
  let model: QuizModel
  let at: FocusState<QuizBox?>.Binding
  let next: () -> Void
  @State private var isEditing = false
  @State private var isNoting = false
  @State private var isOver = false

  private var place: Door.AnswerAt { model.at(answer.attemptId, answer.id) }
  private var hasNote: Bool { isNoting || !answer.note.isEmpty }
  private var about: String { "Question \(Int(answer.number)), \(student.name)" }

  var body: some View {
    HStack(alignment: .top, spacing: Look.space3) {
      if !answer.sign.isEmpty {
        QuizSign(sign: answer.sign, name: answer.signName, result: answer.result, level: answer.level)
      }
      VStack(alignment: .leading, spacing: Look.space1) {
        HStack(alignment: .firstTextBaseline, spacing: Look.space3) {
          Text("\(Text("Question \(Int(answer.number))").bold()) \(answer.prompt)")
          Spacer(minLength: 0)
          figure
        }
        Text(answer.said).textSelection(.enabled)
        if !answer.rightAnswer.isEmpty { Text("\(Text(Labels.rightAnswer).bold()) \(answer.rightAnswer)") }
        if answer.isBeforeChange { QuizTag(words: Labels.changedBefore) }
        if let fix = answer.fix { fixed(fix) }
        byHand
        if !answer.over.isEmpty { Text(answer.over) }
        if hasNote {
          QuizNote(
            label: answer.noteSpoken, text: answer.note, isOnlyMe: answer.isOnlyMe,
            box: { .note(place, onlyMe: $0) }, model: model, at: at,
            save: { [place] words, isMe in model.act { try await $0.quizAnswerNoted(place, text: words, onlyMe: isMe) }
            })
        }
        tools
      }
      .fixedSize(horizontal: false, vertical: true)
    }
    .contentShape(.rect)
    .onHover { isOver = $0 }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(about)
  }

  @ViewBuilder private var figure: some View {
    ForEach(answer.tags, id: \.self) { QuizTag(words: $0) }
    if answer.isToAssess {
      QuizTag(words: answer.figure, ink: Look.link, fill: Look.activeLight)
    } else if answer.result == .level, !answer.figure.isEmpty {
      QuizTag(words: answer.figure, ink: Look.markWords(answer.level), fill: Look.markSoft(answer.level))
    } else if !answer.figure.isEmpty {
      Text(answer.figure).fontWeight(.semibold).monospacedDigit().fixedSize()
    }
  }

  private func fixed(_ fix: Rules.QuizFixShown) -> some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      Text("\(Text(Labels.fixedTo).bold()) \(fix.said)")
      if !fix.why.isEmpty { Text("\(Text(Labels.whatWentWrong).bold()) \(fix.why)") }
    }
    .padding(.horizontal, Look.space3)
    .padding(.vertical, Look.space2)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(Look.bg, in: .rect(cornerRadius: 10))
  }

  /// The points or the level only the teacher can give, or points of the student's own in place of the key's.
  @ViewBuilder private var byHand: some View {
    if !answer.levels.isEmpty {
      QuizLevels(label: answer.levelSpoken, buttons: answer.levels) { [place, level = answer.level] picked in
        model.act { try await $0.quizAnswerLevel(place, level: Double(picked) == level ? nil : picked) }
      }
      if !answer.descriptor.isEmpty { Text(answer.descriptor) }
    } else if let points = answer.points ?? (isEditing ? answer.ownPoints : nil) {
      let isOwn = answer.isChanged || answer.points == nil
      Wrapping(across: Look.space3, down: Look.space1) {
        Text(Labels.points)
        QuizPoints(
          points: points, number: answer.number, box: .answer(place, model.was(points, isOwn: isOwn)), model: model,
          at: at,
          step: { [place, was = model.was(points, isOwn: isOwn)] by in
            model.act { try await $0.quizAnswerStepped(place, step: by, box: was) }
          }, next: next)
        if answer.isChanged {
          QuizAct(words: Labels.backToKey, symbol: "arrow.uturn.backward", spoken: about) { [place] in
            model.act { try await $0.quizAnswerToKey(place) }
          }
        }
      }
    }
  }

  /// What can be done to it. They show on the one pointed at, and are always there for the keyboard and VoiceOver.
  private var tools: some View {
    Wrapping(across: Look.space4, down: Look.space1) {
      QuizAct(
        words: hasNote ? Labels.removeComment : Labels.addComment, symbol: hasNote ? "xmark" : "text.bubble",
        spoken: about, press: note
      )
      .opacity(isOver || hasNote ? 1 : 0.35)
      Group {
        if answer.ownPoints != nil {
          QuizAct(
            words: isEditing ? Labels.done : Labels.changePoints, symbol: isEditing ? "checkmark" : "pencil",
            spoken: about
          ) { isEditing.toggle() }
        }
        if !answer.count.isEmpty {
          QuizAct(words: answer.count, symbol: "nosign", spoken: about) { [place, isOut = answer.isOut] in
            model.act { try await (isOut ? $0.quizAnswerToKey(place) : $0.quizAnswerOut(place)) }
          }
        }
      }
      .opacity(isOver || isEditing ? 1 : 0.35)
    }
  }

  private func note() {
    guard hasNote else {
      isNoting = true
      let box = QuizBox.note(place, onlyMe: answer.isOnlyMe)
      Task { at.wrappedValue = box }
      return
    }
    isNoting = false
    for isMe in [true, false] { model.boxes.putBack(.note(place, onlyMe: isMe)) }
    if !answer.note.isEmpty {
      model.act { [place] in try await $0.quizAnswerNoted(place, text: "", onlyMe: false) }
    }
  }
}
