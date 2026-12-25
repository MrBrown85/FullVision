import SwiftUI
import TeacherKit

private typealias Labels = Rules.ClassSettingsReflectLabels

/// The draft as a student has it, to answer. Submit Reflection sends nothing, and what was answered goes with the window
/// (features/class-settings/web/TryReflection.tsx).
struct TryReflection: View {
  let model: BuilderModel
  @State private var questions: [Door.ReflectQuestion] = []
  /// Each question's, at its place.
  @State private var answers: [[String]] = []
  @State private var isStopped = false
  @State private var isDone = false
  @Environment(\.dismiss) private var dismiss

  private var rules: Rules { model.desk.door.rules }

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space4) {
      Text(model.draft.title.isEmpty ? Labels.previewAs : model.draft.title)
        .font(.system(size: Look.textXl, weight: .bold))
        .accessibilityAddTraits(.isHeader)
      if isDone { submitted } else { asked }
      HStack(spacing: Look.space2) {
        Spacer(minLength: 0)
        Button(Labels.closePreview) { dismiss() }.keyboardShortcut(.cancelAction)
      }
    }
    .padding(Look.space5)
    .frame(width: 520, height: 640, alignment: .topLeading)
    .task {
      questions = (try? await rules.previewedQuestions(model.draft)) ?? []
      answers = Array(repeating: [], count: questions.count)
    }
  }

  private var submitted: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      Text(Labels.submitted).font(.system(size: Look.textLg, weight: .semibold))
      Text(Labels.nothingSent)
      Spacer(minLength: 0)
    }
    .spoken("\(Labels.submitted). \(Labels.nothingSent)")
  }

  private var asked: some View {
    ScrollViewReader { list in
      ScrollView {
        VStack(alignment: .leading, spacing: Look.space4) {
          Hint(Labels.isPreview)
          if !model.draft.about.isEmpty { Text(model.draft.about) }
          ForEach(answers.indices, id: \.self) { at in
            AnswerIn(question: questions[at], number: number(at), answer: $answers[at], rules: rules).id(at)
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
      }
      HStack(spacing: Look.space3) {
        if isStopped { Text(Labels.answerStarred).foregroundStyle(Look.danger).spoken(Labels.answerStarred) }
        Spacer(minLength: 0)
        Button(Labels.submit) { Task { await submit(list) } }.buttonStyle(.borderedProminent)
      }
    }
  }

  private func number(_ at: Int) -> Int { questions[...at].filter { $0.kind != .section }.count }

  /// It stops at the first starred question with no answer.
  private func submit(_ list: ScrollViewProxy) async {
    guard let missing = try? await rules.previewMissing(questions, answers: answers) else { return }
    (isStopped, isDone) = (missing >= 0, missing < 0)
    if missing >= 0 { withAnimation { list.scrollTo(Int(missing), anchor: .top) } }
  }
}

/// A question a student answers, with somewhere to answer it (features/class-settings/web/AnswerIn.tsx).
private struct AnswerIn: View {
  let question: Door.ReflectQuestion
  let number: Int
  @Binding var answer: [String]
  let rules: Rules

  var body: some View {
    let isHeading = question.kind == .section
    let heads = isHeading ? question.words : "\(number). \(question.words)"
    VStack(alignment: .leading, spacing: Look.space2) {
      Text("\(heads)\(question.isRequired && !isHeading ? " *" : "")")
        .font(.system(size: isHeading ? Look.textLg : Look.textBase, weight: .semibold))
      if !question.subtitle.isEmpty { Hint(question.subtitle) }
      ways
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(heads)
  }

  @ViewBuilder private var ways: some View {
    switch question.kind {
    case .text:
      TextField(question.words, text: first, axis: question.isLong ? .vertical : .horizontal)
        .labelsHidden()
        .lineLimit(question.isLong ? 4...10 : 1...1)
        .textFieldStyle(.roundedBorder)
    case .date: day
    case .rating: steps
    case .likert: LikertIn(question: question, answer: $answer, rules: rules)
    case .ranking: RankingIn(question: question, answer: $answer, rules: rules)
    case .choice: ChoiceIn(question: question, answer: $answer, rules: rules)
    default: EmptyView()
    }
  }

  private var first: Binding<String> {
    Binding {
      answer.first ?? ""
    } set: {
      answer = [$0]
    }
  }

  @ViewBuilder private var day: some View {
    if let date = answer.first.flatMap(Day.date) {
      DatePicker(
        question.words,
        selection: Binding {
          date
        } set: {
          answer = [Day.of($0)]
        }, displayedComponents: .date
      )
      .labelsHidden()
    } else {
      Button(Labels.pickDate) { answer = [Day.of(.now)] }
    }
  }

  private var steps: some View {
    HStack(spacing: 6) {
      Text(question.low)
      ForEach(Array(1...max(Int(question.levels), 1)), id: \.self) { step in
        let isOn = answer.first == String(step)
        Button {
          answer = [String(step)]
        } label: {
          Text("\(step)").foregroundStyle(isOn ? Look.onFill : Look.text).frame(width: 28, height: 28)
            .background(isOn ? Look.activeFill : Look.controlFill, in: .rect(cornerRadius: 6))
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(isOn ? .isSelected : [])
      }
      Text(question.high)
    }
  }
}

/// One of the choices, or several, or an answer of the student's own.
private struct ChoiceIn: View {
  let question: Door.ReflectQuestion
  @Binding var answer: [String]
  let rules: Rules
  @State private var isOther = false
  private static let longest = 60

  /// The choices of the question's that are on, and what is typed for Other.
  private var listed: [String] { answer.filter(question.choices.contains) }
  private var own: String { answer.first { !question.choices.contains($0) } ?? "" }

  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      if question.isDropDown, !question.isMultiple {
        Picker(question.words, selection: picked) {
          Text(Labels.chooseOne).tag(String?.none)
          ForEach(question.choices, id: \.self) { Text($0).tag(Optional($0)) }
          if question.hasOther { Text(Labels.other).tag(Optional(Self.other)) }
        }
        .labelsHidden()
        .fixedSize()
      } else {
        ForEach(question.choices, id: \.self) { choice in
          AnswerMark(name: choice, isOn: listed.contains(choice), isMultiple: question.isMultiple) { press(choice) }
        }
        if question.hasOther {
          AnswerMark(name: Labels.other, isOn: isOther, isMultiple: question.isMultiple) {
            isOther = !question.isMultiple || !isOther
            answer = question.isMultiple ? listed : []
          }
        }
      }
      if isOther {
        TextField(
          Labels.yourOther,
          text: Binding {
            own
          } set: {
            answer = (question.isMultiple ? listed : []) + [$0.fitted(in: Self.longest, over: own)]
          }
        )
        .labelsHidden()
        .textFieldStyle(.roundedBorder)
        .accessibilityLabel(Labels.yourOther)
      }
    }
  }

  private static let other = "__other__"
  private var picked: Binding<String?> {
    Binding {
      isOther ? Self.other : answer.first
    } set: {
      isOther = $0 == Self.other
      answer = isOther ? [] : [$0].compactMap(\.self)
    }
  }

  private func press(_ choice: String) {
    Task {
      guard let next = try? await rules.previewPressed(listed, option: choice, isMultiple: question.isMultiple) else {
        return
      }
      if !question.isMultiple { isOther = false }
      answer = next + (question.isMultiple && !own.isEmpty ? [own] : [])
    }
  }
}

/// A tick or a round button with its words.
private struct AnswerMark: View {
  let name: String
  let isOn: Bool
  let isMultiple: Bool
  var isBare = false
  let press: () -> Void

  var body: some View {
    let (on, off) = isMultiple ? ("checkmark.square.fill", "square") : ("largecircle.fill.circle", "circle")
    Button(action: press) {
      HStack(spacing: Look.space2) {
        Image(systemName: isOn ? on : off).foregroundStyle(isOn ? Look.active : Look.text3)
        if !isBare { Text(name) }
      }
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .accessibilityLabel(name)
    .accessibilityAddTraits(isOn ? .isSelected : [])
  }
}

/// A column for each statement.
private struct LikertIn: View {
  let question: Door.ReflectQuestion
  @Binding var answer: [String]
  let rules: Rules

  var body: some View {
    Grid(horizontalSpacing: Look.space3, verticalSpacing: 6) {
      GridRow {
        Color.clear.frame(width: 1, height: 1)
        ForEach(question.columns, id: \.self) { Hint($0) }
      }
      ForEach(Array(question.statements.enumerated()), id: \.offset) { at, statement in
        GridRow {
          Text(statement).gridColumnAlignment(.leading)
          ForEach(question.columns, id: \.self) { column in
            let isOn = answer.indices.contains(at) && answer[at] == column
            AnswerMark(name: "\(statement): \(column)", isOn: isOn, isMultiple: false, isBare: true) {
              Task { if let next = try? await rules.previewPut(answer, at: Double(at), to: column) { answer = next } }
            }
          }
        }
      }
    }
  }
}

/// The items in the student's order.
private struct RankingIn: View {
  let question: Door.ReflectQuestion
  @Binding var answer: [String]
  let rules: Rules

  var body: some View {
    let items = answer.isEmpty ? question.choices : answer
    VStack(alignment: .leading, spacing: 6) {
      ForEach(Array(items.enumerated()), id: \.element) { at, item in
        HStack(spacing: Look.space2) {
          move(items, at, by: -1, "arrow.up", "Move \(item) up")
          move(items, at, by: 1, "arrow.down", "Move \(item) down")
          Text(item)
        }
      }
    }
  }

  private func move(_ items: [String], _ at: Int, by: Int, _ picture: String, _ name: String) -> some View {
    Button(name, systemImage: picture) {
      Task { if let next = try? await rules.previewMoved(items, at: Double(at), by: by) { answer = next } }
    }
    .labelStyle(.iconOnly)
    .controlSize(.small)
    .disabled(!items.indices.contains(at + by))
  }
}
