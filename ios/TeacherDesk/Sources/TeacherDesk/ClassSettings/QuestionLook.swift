import SwiftUI
import TeacherKit

private typealias Labels = Rules.ClassSettingsReflectLabels

/// What there is to draw of a question, saved or being built.
struct QuestionLook {
  let kind: Door.QuestionKind
  let words, subtitle, low, high: String
  let isRequired, isLong, isDropDown, isMultiple, hasOther: Bool
  let levels: Int
  let choices, statements, columns: [String]

  init(_ of: Door.ReflectQuestion) {
    (kind, words, subtitle, low, high) = (of.kind, of.words, of.subtitle, of.low, of.high)
    (isRequired, isLong, isDropDown) = (of.isRequired, of.isLong, of.isDropDown)
    (isMultiple, hasOther, levels) = (of.isMultiple, of.hasOther, Int(of.levels))
    (choices, statements, columns) = (of.choices, of.statements, of.columns)
  }
  init(_ of: Rules.DraftCard) {
    (kind, words, subtitle, low, high) = (of.kind, of.words, of.hasSubtitle ? of.subtitle : "", of.low, of.high)
    (isRequired, isLong, isDropDown) = (of.isRequired, of.isLong, of.isDropDown)
    (isMultiple, hasOther, levels) = (of.isMultiple, of.hasOther, Int(of.levels))
    (choices, statements, columns) = (of.choices, of.statements, of.columns)
  }
}

/// Every question of a reflection, numbered (features/class-settings/web/QuestionView.tsx).
struct QuestionList: View {
  let questions: [QuestionLook]

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space4) {
      ForEach(Array(questions.enumerated()), id: \.offset) { at, question in
        QuestionView(question: question, number: questions[...at].filter { $0.kind != .section }.count)
      }
    }
  }
}

/// A question as students see it. It can't be answered here.
struct QuestionView: View {
  let question: QuestionLook
  let number: Int
  /// "Text · Long Answer", in the builder.
  var kind = ""

  var body: some View {
    let isHeading = question.kind == .section
    VStack(alignment: .leading, spacing: Look.space1) {
      HStack(alignment: .firstTextBaseline) {
        Text(title(isHeading)).font(.system(size: isHeading ? Look.textLg : Look.textBase, weight: .semibold))
        Spacer(minLength: Look.space2)
        if !isHeading, !kind.isEmpty { Hint(kind) }
      }
      if !question.subtitle.isEmpty { Hint(question.subtitle) }
      AnswerBox(question: question)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  private func title(_ isHeading: Bool) -> String {
    if isHeading { return question.words.isEmpty ? Labels.untitledHeading : question.words }
    let words = question.words.isEmpty ? "Question \(number)" : question.words
    return "\(number). \(words)\(question.isRequired ? " *" : "")"
  }
}

/// What a student would answer in.
struct AnswerBox: View {
  let question: QuestionLook

  var body: some View {
    switch question.kind {
    case .text: box(Labels.typeHere, height: question.isLong ? 64 : 28)
    case .date: box(Labels.pickDate, height: 28)
    case .rating:
      HStack(spacing: 6) {
        Text(question.low)
        ForEach(Array(1...max(question.levels, 1)), id: \.self) { step in
          Text("\(step)").frame(width: 28, height: 28)
            .overlay { RoundedRectangle(cornerRadius: 6).strokeBorder(Look.border) }
        }
        Text(question.high)
      }
    case .likert: likert
    case .ranking: options(question.choices, "Item", "line.3.horizontal")
    case .choice:
      if question.isDropDown, !question.isMultiple {
        box(Labels.chooseAnswer, height: 28)
      } else {
        options(question.choices, "Option", question.isMultiple ? "square" : "circle")
        if question.hasOther { option(Labels.otherTyped, question.isMultiple ? "square" : "circle") }
      }
    default: EmptyView()
    }
  }

  private func box(_ words: String, height: CGFloat) -> some View {
    Hint(words).padding(.horizontal, Look.space2).padding(.vertical, 6)
      .frame(maxWidth: 420, minHeight: height, alignment: .topLeading)
      .overlay { RoundedRectangle(cornerRadius: 6).strokeBorder(Look.border) }
  }

  private func options(_ words: [String], _ noun: String, _ mark: String) -> some View {
    ForEach(Array(words.enumerated()), id: \.offset) { at, words in
      option(words.isEmpty ? "\(noun) \(at + 1)" : words, mark)
    }
  }
  private func option(_ words: String, _ mark: String) -> some View {
    HStack(spacing: Look.space2) {
      Image(systemName: mark).foregroundStyle(Look.text3).accessibilityHidden(true)
      Text(words)
    }
  }

  private var likert: some View {
    Grid(horizontalSpacing: Look.space3, verticalSpacing: 6) {
      GridRow {
        Color.clear.frame(width: 1, height: 1)
        ForEach(Array(question.columns.enumerated()), id: \.offset) { at, column in
          Hint(column.isEmpty ? "Column \(at + 1)" : column)
        }
      }
      ForEach(Array(question.statements.enumerated()), id: \.offset) { at, statement in
        GridRow {
          Text(statement.isEmpty ? "Statement \(at + 1)" : statement).gridColumnAlignment(.leading)
          ForEach(question.columns.indices, id: \.self) { _ in
            Image(systemName: "circle").foregroundStyle(Look.text3).accessibilityHidden(true)
          }
        }
      }
    }
  }
}
