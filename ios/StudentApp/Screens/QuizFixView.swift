import FullVisionKit
import Observation
import SwiftUI

/// Fixes being written under Corrections (s/quiz-fix.ts): kept in memory with the returned quiz only, and sent once.
@MainActor @Observable
final class FixDrafts {
  var answers: [String: JSON] = [:]
  var typed: [String: String] = [:]
  var why: [String: String] = [:]
  var busy = false
  var message = ""

  /// The fixes that have an answer, in the quiz's order.
  func fixes(_ back: QuizBack) -> [QuizFixing] {
    back.questions.filter(\.canFix).compactMap { one in
      guard let answer = answers[one.id], one.question.isAnswered(answer) else { return nil }
      let words = (why[one.id] ?? "").trimmed
      return QuizFixing(question_id: one.id, answer: answer, why: words.isEmpty ? nil : words.fitting(500))
    }
  }
}

/// Under one answer marked Not Right: Fix It, with the controls the quiz has, and What Went Wrong. Once sent, the fix.
struct FixIt: View {
  let one: QuizBack.Asked
  let drafts: FixDrafts

  var body: some View {
    if let fix = one.fix {
      VStack(alignment: .leading, spacing: 4) {
        Text("Correction: " + one.question.words(fix.answer)).fontWeight(.semibold)
        if !fix.why.isEmpty { Text("What went wrong: " + fix.why) }
      }
      .padding(12)
      .frame(maxWidth: .infinity, alignment: .leading)
      .background(Color.said, in: .rect(cornerRadius: 12))
    } else if one.canFix {
      VStack(alignment: .leading, spacing: 10) {
        Text("Correction").font(.subheadline.weight(.bold))
        control
        Text("What Went Wrong").font(.subheadline.weight(.bold)).padding(.top, 4)
        Fitting(
          most: 500,
          text: Binding {
            drafts.why[one.id] ?? ""
          } set: {
            drafts.why[one.id] = $0
          }
        ) {
          TextField("What Went Wrong", text: $0, axis: .vertical)
        }
        .lineLimit(2...6)
        .modifier(Field())
      }
      .padding(12)
      .background(Color.said, in: .rect(cornerRadius: 12))
    }
  }

  private var question: QuizItemQuestion { one.question }
  private var value: JSON? { drafts.answers[one.id] }
  private func set(_ v: JSON?) { drafts.answers[one.id] = v }

  @ViewBuilder private var control: some View {
    switch question.kind {
    case .choice:
      let picked = value?.strings ?? []
      ForEach(question.choices, id: \.id) { choice in
        let on = picked.contains(choice.id)
        PickRow(title: choice.text, isOn: on, one: !question.multiple) {
          if !question.multiple { return set(.array([.string(choice.id)])) }
          let next = on ? picked.filter { $0 != choice.id } : picked + [choice.id]
          set(next.isEmpty ? nil : .array(next.map(JSON.string)))
        }
      }
    case .trueFalse:
      ForEach([true, false], id: \.self) { side in
        PickRow(title: side ? "True" : "False", isOn: value == .bool(side), one: true) { set(.bool(side)) }
      }
    case .number:
      let typed = drafts.typed[one.id] ?? ""
      HStack(spacing: 10) {
        TextField(
          "Corrected Answer",
          text: Binding {
            typed
          } set: {
            drafts.typed[one.id] = $0
            set(question.typedValue($0))
          }
        )
        .keyboardType(question.hasBody ? .numbersAndPunctuation : .decimalPad)
        .modifier(Field())
        .frame(maxWidth: 240)
        if !question.unit.isEmpty { Text(question.unit).fontWeight(.semibold) }
      }
      let back = question.readBack(typed)
      if !back.isEmpty {
        Text(back).font(.subheadline).foregroundStyle(back.hasPrefix("=") ? Color.ink2 : Color.missing)
      }
    default:
      Fitting(
        most: 200,
        text: Binding {
          value?.string ?? ""
        } set: {
          set($0.answerTrimmed.isEmpty ? nil : .string($0))
        }
      ) { TextField("Corrected Answer", text: $0) }
      .autocorrectionDisabled()
      .textInputAutocapitalization(.never)
      .modifier(Field())
    }
  }
}

/// The foot of the answers: how many are fixed, and Submit Corrections.
struct FixFoot: View {
  let quiz: TakingQuiz
  let back: QuizBack
  let drafts: FixDrafts

  var body: some View {
    let ready = drafts.fixes(back)
    VStack(alignment: .leading, spacing: 10) {
      Text("\(ready.count) of \(back.toFix) corrected").font(.subheadline).foregroundStyle(Color.ink2)
      if !drafts.message.isEmpty { Message(text: drafts.message) }
      BigButton("Submit Corrections", systemImage: "paperplane.fill", prominent: true, busy: drafts.busy) {
        drafts.busy = true
        drafts.message = ""
        Task {
          drafts.message = await quiz.home.sendFixes(quiz, ready) ?? ""
          drafts.busy = false
        }
      }
      .disabled(ready.isEmpty)
    }
    .padding(.top, 12)
  }
}
