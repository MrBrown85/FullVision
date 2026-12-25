import SwiftUI
import TeacherKit

private typealias Labels = Rules.QuizzesLabels

/// One answer: how it is marked, its points, and how many gave it. Opened, who they are (web/AnswerRow.tsx).
struct QuizRowPart: View {
  let row: Rules.QuizRowShown
  let question: Rules.QuestionShown
  let model: QuizModel
  let at: FocusState<QuizBox?>.Binding
  @State private var isOpen = false
  @State private var isObserving = false
  @State private var isOverCount = false
  @Environment(\.isNarrowPage) private var isNarrow

  private var place: Door.RowAt { model.at(row: row.id, question.id) }

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      let line =
        isNarrow
        ? AnyLayout(VStackLayout(alignment: .leading, spacing: Look.space1))
        : AnyLayout(HStackLayout(spacing: Look.space3))
      line {
        HStack(spacing: Look.space3) {
          QuizSign(sign: row.sign, name: row.signName, result: row.result, level: 0)
          answer
        }
        HStack(spacing: Look.space3) {
          if let points = row.points {
            QuizRowPoints(points: points, number: question.number, place: place, model: model, at: at)
          } else if !row.fixed.isEmpty {
            Text(row.fixed).fontWeight(.semibold).monospacedDigit()
          }
          QuizMeter(share: row.share, ink: ink, tall: 6).frame(maxWidth: 96)
          count
        }
      }
      if isOpen { opened.padding(.leading, 32) }
    }
    .padding(.horizontal, Look.space3)
    .padding(.vertical, Look.space2)
    .background(Look.bg, in: .rect(cornerRadius: 10))
    .accessibilityElement(children: .contain)
    .accessibilityLabel(row.words)
    .sheet(isPresented: $isObserving) { QuizObserve(row: row, place: place, model: model) }
  }

  private var answer: some View {
    Wrapping(across: Look.space3, down: Look.space1) {
      Text(row.words)
      if !row.change.isEmpty { QuizTag(words: row.change) }
      if row.canCount { QuizCountRight(place: place, words: row.words, model: model) }
      if row.canGoBack {
        QuizAct(words: Labels.backToKey, symbol: "arrow.uturn.backward", spoken: row.words) { [place] in
          model.act { try await $0.quizRowToKey(place) }
        }
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  private var ink: Color {
    switch row.result {
    case .right: Look.mark3
    case .partly: Look.mark2
    case .waiting, .out: Look.text3
    case .wrong, .level: Look.mark1
    }
  }

  /// How many gave it. Pointed at, their names.
  private var count: some View {
    Button {
      isOpen.toggle()
    } label: {
      HStack(spacing: Look.space1) {
        Text("\(Int(row.count))").fontWeight(.semibold).monospacedDigit()
        Image(systemName: isOpen ? "chevron.up" : "chevron.down").imageScale(.small)
      }
      .padding(.horizontal, Look.space2)
      .frame(minWidth: 52, minHeight: 44, alignment: .trailing)
      .background(isOverCount ? Look.overlayHover : .clear, in: .rect(cornerRadius: Look.radiusSm))
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .onHover { isOverCount = $0 }
    .background {
      GeometryReader { room in
        RestingCard(at: isOverCount && !isOpen ? CGRect(origin: .zero, size: room.size) : nil) { names }
      }
    }
    .accessibilityLabel(row.countSpoken)
    .accessibilityAddTraits(isOpen ? .isSelected : [])
  }

  private var names: some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      LazyVGrid(
        columns: Array(repeating: GridItem(.flexible(), spacing: Look.space3, alignment: .leading), count: 2),
        alignment: .leading, spacing: Look.space1
      ) { ForEach(Array(row.names.enumerated()), id: \.offset) { Text($0.element) } }
      if !row.allNames.isEmpty { Text(row.allNames).bold() }
    }
    .font(.system(size: Look.textSm))
    .foregroundStyle(Look.text)
    .padding(Look.space3)
    .frame(width: 320, alignment: .leading)
    .background(Look.surface, in: .rect(cornerRadius: Look.radius))
    .overlay { RoundedRectangle(cornerRadius: Look.radius).strokeBorder(Look.border) }
  }

  /// Under a row: what can be taken out of the key again, a comment for everyone in it, and who they are.
  @ViewBuilder private var opened: some View {
    if !row.others.isEmpty {
      ForEach(row.others) { QuizOtherPart(row: $0, question: question, model: model, at: at) }
    } else {
      VStack(alignment: .leading, spacing: Look.space2) {
        ForEach(row.counted, id: \.words) { counted in
          QuizAct(words: counted.stop, symbol: "arrow.uturn.backward") { [place] in
            model.act { try await $0.quizRowUncounted(place, words: counted.words) }
          }
        }
        QuizNote(
          label: row.noteSpoken, text: row.note, isOnlyMe: row.isOnlyMe, box: { .rowNote(place, onlyMe: $0) },
          model: model, at: at,
          save: { [place] words, isMe in model.act { try await $0.quizRowNoted(place, text: words, onlyMe: isMe) } })
        QuizAct(words: row.observe, symbol: "pencil") { isObserving = true }
        Wrapping(across: Look.space4, down: Look.space1) {
          ForEach(row.who, id: \.id) { QuizName(name: $0.name, student: $0.id, model: model) }
        }
      }
    }
  }
}

/// A row's points, for all who gave the answer.
private struct QuizRowPoints: View {
  let points: Rules.QuizPointsBox
  let number: Double
  let place: Door.RowAt
  let model: QuizModel
  let at: FocusState<QuizBox?>.Binding

  var body: some View {
    let was = model.was(points)
    QuizPoints(
      points: points, number: number, box: .row(place, was), model: model, at: at,
      step: { [place] by in model.act { try await $0.quizRowStepped(place, step: by, box: was) } },
      next: { at.wrappedValue = model.nextEmpty(after: place) })
  }
}

/// A name that opens its student.
struct QuizName: View {
  let name: String
  let student: Door.StudentId
  let model: QuizModel

  var body: some View {
    Button(name) { model.open(student) }
      .buttonStyle(.plain)
      .foregroundStyle(Look.link)
      .pointerStyle(.link)
      .fixedSize()
  }
}

/// Counts an answer as right for everyone who gave it, which asks first.
private struct QuizCountRight: View {
  let place: Door.RowAt
  let words: String
  let model: QuizModel

  var body: some View {
    QuizAct(words: Labels.countAsRight, symbol: "checkmark", spoken: words) {
      model.ask { [place] rules, _ in try await rules.quizCounting(place) }
    }
  }
}

/// A wrong answer given once, folded with the others.
private struct QuizOtherPart: View {
  let row: Rules.QuizOnceShown
  let question: Rules.QuestionShown
  let model: QuizModel
  let at: FocusState<QuizBox?>.Binding

  var body: some View {
    let place = model.at(row: row.id, question.id)
    Wrapping(across: Look.space3, down: Look.space1) {
      Text(row.words).bold()
      QuizName(name: row.name, student: row.student, model: model)
      if row.canCount { QuizCountRight(place: place, words: row.words, model: model) }
      if let points = row.points {
        QuizRowPoints(points: points, number: question.number, place: place, model: model, at: at)
      }
    }
  }
}

/// An answer only one student gave: theirs, with its points or level, and a comment (web/OnceRow.tsx).
struct QuizOncePart: View {
  let row: Rules.QuizOnceShown
  let question: Rules.QuestionShown
  let model: QuizModel
  let at: FocusState<QuizBox?>.Binding
  @State private var isNoting = false

  private var place: Door.RowAt { model.at(row: row.id, question.id) }
  private var answer: Door.AnswerAt { model.at(row.attemptId, question.id) }
  private var hasNote: Bool { isNoting || !row.note.isEmpty }

  var body: some View {
    HStack(alignment: .top, spacing: Look.space3) {
      QuizSign(sign: row.sign, name: row.signName, result: row.result, level: row.level)
      VStack(alignment: .leading, spacing: Look.space2) {
        HStack(spacing: Look.space3) {
          QuizName(name: row.name, student: row.student, model: model)
          Spacer(minLength: 0)
          if let points = row.points {
            QuizRowPoints(points: points, number: question.number, place: place, model: model, at: at)
          }
        }
        Text(row.words).textSelection(.enabled).fixedSize(horizontal: false, vertical: true)
        if row.canCount { QuizCountRight(place: place, words: row.words, model: model) }
        if !row.levels.isEmpty {
          QuizLevels(label: row.levelSpoken, buttons: row.levels) { [answer, level = row.level] picked in
            model.act { try await $0.quizAnswerLevel(answer, level: Double(picked) == level ? nil : picked) }
          }
          if !row.descriptor.isEmpty { Text(row.descriptor) }
        }
        if hasNote {
          QuizNote(
            label: row.noteSpoken, text: row.note, isOnlyMe: row.isOnlyMe, box: { .note(answer, onlyMe: $0) },
            model: model, at: at,
            save: { [answer] words, isMe in
              model.act { try await $0.quizAnswerNoted(answer, text: words, onlyMe: isMe) }
            })
        }
        QuizAct(
          words: hasNote ? Labels.removeComment : Labels.addComment, symbol: hasNote ? "xmark" : "text.bubble",
          spoken: row.name, press: note)
      }
    }
    .padding(Look.space3)
    .background(Look.bg, in: .rect(cornerRadius: Look.radius))
    .accessibilityElement(children: .contain)
    .accessibilityLabel(row.name)
  }

  private func note() {
    guard hasNote else {
      isNoting = true
      let box = QuizBox.note(answer, onlyMe: row.isOnlyMe)
      Task { at.wrappedValue = box }
      return
    }
    isNoting = false
    for isMe in [true, false] { model.boxes.putBack(.note(answer, onlyMe: isMe)) }
    if !row.note.isEmpty {
      model.act { [answer] in try await $0.quizAnswerNoted(answer, text: "", onlyMe: false) }
    }
  }
}

/// One private note on each student who gave an answer, with its words filled in (web/Observe.tsx).
private struct QuizObserve: View {
  let row: Rules.QuizRowShown
  let place: Door.RowAt
  let model: QuizModel
  @State private var text: String
  @Environment(\.dismiss) private var dismiss

  init(row: Rules.QuizRowShown, place: Door.RowAt, model: QuizModel) {
    (self.row, self.place, self.model) = (row, place, model)
    _text = State(initialValue: row.observation)
  }

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space4) {
      Text(Labels.observe).font(.system(size: Look.textLg, weight: .bold)).accessibilityAddTraits(.isHeader)
      Text(row.observeFor)
      VStack(alignment: .leading, spacing: Look.space1) {
        Text(Labels.observation).font(.system(size: Look.textSm, weight: .medium))
        TextField(Labels.observation, text: $text, axis: .vertical)
          .labelsHidden().lineLimit(3...8).textFieldStyle(.roundedBorder)
      }
      HStack(spacing: Look.space2) {
        Spacer(minLength: 0)
        Button(Shared.cancel, role: .cancel) { dismiss() }.keyboardShortcut(.cancelAction)
        Button(row.record) {
          model.act { [place, text] in try await $0.quizObserved(place, text: text) }
          dismiss()
        }
        .buttonStyle(.borderedProminent)
        .keyboardShortcut(.return)
        .disabled(text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
      }
    }
    .padding(Look.space5)
    .frame(width: 520)
  }
}
