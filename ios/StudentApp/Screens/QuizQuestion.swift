import FullVisionKit
import StudentAPI
import SwiftUI

/// One question of a quiz and what answers it, by kind (s/quiz-view.ts and the kinds' own files).
struct QuizQuestionSection: View {
  let quiz: TakingQuiz
  let question: QuizItemQuestion
  let of: Int
  let typing: FocusState<Bool>.Binding

  var body: some View {
    Section {
      head.id(question.id)
      if let picture = question.picture { QuizPicture(id: picture, quiz: quiz.id, home: quiz.home) }
      if quiz.changed.contains(question.id) { changedNote }
      switch question.kind {
      case .choice: choices
      case .trueFalse: trueFalse
      case .number: NumberBox(quiz: quiz, question: question, typing: typing)
      case .text, .short: words
      case .blanks: BlanksBox(quiz: quiz, question: question, typing: typing)
      case .match: MatchBox(quiz: quiz, question: question)
      case .order: order
      }
    }
    .listRowSeparator(.hidden)
  }

  private var value: JSON? { quiz.answer(question) }
  private func set(_ v: JSON?, quick: Bool = true) { quiz.set(v, for: question, quick: quick) }

  private var head: some View {
    VStack(alignment: .leading, spacing: 6) {
      Pair {
        Text("Question \(question.number) of \(of)" + (question.multiple ? " · Pick all that apply" : ""))
          .font(.footnote.weight(.semibold)).foregroundStyle(Color.ink2)
      } trailing: {
        status
      }
      Text(question.prompt).font(.headline).accessibilityAddTraits(.isHeader)
    }
  }

  @ViewBuilder private var status: some View {
    if quiz.changed.contains(question.id) {
      ChangedChip(words: "Changed")
    } else if question.isAnswered(value) {
      Label("Answered", systemImage: "checkmark.circle.fill").font(.footnote.weight(.semibold)).foregroundStyle(
        LevelLook(3).text)
    } else {
      Text("Not Answered").font(.footnote).foregroundStyle(Color.ink2)
    }
  }

  private var changedNote: some View {
    VStack(alignment: .leading, spacing: 8) {
      Text("Your teacher changed this question. Check your answer.")
      Button("Keep My Answer", systemImage: "checkmark") { quiz.keepAnswer(question) }.buttonStyle(.bordered)
    }
    .padding(12)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(Color(hex: 0xFFF4CC), in: .rect(cornerRadius: 12))
  }

  // MARK: Choices

  @ViewBuilder private var choices: some View {
    let picked = value?.strings ?? []
    ForEach(question.choices, id: \.id) { choice in
      let on = picked.contains(choice.id)
      PickRow(title: choice.text, isOn: on, one: !question.multiple) {
        if !question.multiple { return set(.array([.string(choice.id)])) }
        let next = on ? picked.filter { $0 != choice.id } : picked + [choice.id]
        set(next.isEmpty ? nil : .array(next.map(JSON.string)))
      }
    }
  }

  @ViewBuilder private var trueFalse: some View {
    ForEach([true, false], id: \.self) { side in
      PickRow(title: side ? "True" : "False", isOn: value == .bool(side), one: true) { set(.bool(side)) }
    }
  }

  // MARK: Words

  @ViewBuilder private var words: some View {
    let oneLine = question.kind == .short || !question.long
    // As long as the server takes: a Short Answer 200, a long one 5,000.
    Fitting(
      most: question.kind == .short ? 200 : 5000,
      text: Binding {
        value?.string ?? ""
      } set: {
        set($0.answerTrimmed.isEmpty ? nil : .string($0), quick: false)
      }
    ) { TextField("Your Answer", text: $0, axis: oneLine ? .horizontal : .vertical).focused(typing) }
    .lineLimit(oneLine ? 1...1 : 4...14)
    .modifier(Field())
    .accessibilityLabel(question.prompt)
    if question.byLevel {
      DisclosureGroup("Levels") {
        VStack(alignment: .leading, spacing: 10) {
          ForEach(1...4, id: \.self) { level in
            LevelLine(level: level, words: question.levels[level - 1])
          }
        }
        .padding(.top, 8)
      }
      .fontWeight(.semibold)
    }
  }

  // MARK: Order

  @ViewBuilder private var order: some View {
    let shown = question.kept(value)?.strings ?? question.choices.map(\.id)
    let move = { (from: Int, to: Int) in
      var next = shown
      next.move(fromOffsets: [from], toOffset: to > from ? to + 1 : to)
      set(.array(next.map(JSON.string)))
    }
    Text("Press the arrows, or touch and hold one and drag it.").font(.subheadline).foregroundStyle(Color.ink2)
    ForEach(Array(shown.enumerated()), id: \.element) { at, id in
      let words = question.choices.first { $0.id == id }?.text ?? ""
      HStack(spacing: 12) {
        Text("\(at + 1)").fontWeight(.bold).foregroundStyle(Color.action).monospacedDigit().accessibilityHidden(true)
        Text(words)
        Spacer(minLength: 0)
        Button("Move \(words) up", systemImage: "arrow.up") { move(at, at - 1) }.disabled(at == 0)
        Button("Move \(words) down", systemImage: "arrow.down") { move(at, at + 1) }.disabled(at == shown.count - 1)
      }
      .labelStyle(.iconOnly)
      .buttonStyle(.bordered)
      .accessibilityElement(children: .combine)
      .accessibilityLabel("\(at + 1). \(words)")
      .accessibilityActions {
        if at > 0 { Button("Move Up") { move(at, at - 1) } }
        if at < shown.count - 1 { Button("Move Down") { move(at, at + 1) } }
      }
    }
    .onMove { from, to in
      guard let first = from.first else { return }
      move(first, to > first ? to - 1 : to)
    }
  }
}

/// A level's name and what it looks like.
struct LevelLine: View {
  let level: Int
  let words: String

  var body: some View {
    let look = LevelLook(level)
    HStack(alignment: .firstTextBaseline, spacing: 8) {
      Text(QuizLevel.name(level)).font(.footnote.weight(.bold)).foregroundStyle(look.text)
        .padding(.horizontal, 8).padding(.vertical, 3)
        .background(look.tint, in: .rect(cornerRadius: 8))
      Text(words).font(.subheadline).fontWeight(.regular)
    }
    .accessibilityElement(children: .combine)
  }
}

enum QuizLevel {
  static func name(_ level: Int) -> String {
    ["Emerging", "Developing", "Proficient", "Extending"][min(max(level, 1), 4) - 1]
  }
}

// MARK: A number

private struct NumberBox: View {
  let quiz: TakingQuiz
  let question: QuizItemQuestion
  let typing: FocusState<Bool>.Binding
  @State private var typed: String?

  var body: some View {
    let text =
      typed
      ?? question.words(quiz.answer(question)).replacing(question.unit.isEmpty ? "" : " " + question.unit, with: "")
    VStack(alignment: .leading, spacing: 6) {
      HStack(spacing: 10) {
        TextField(
          "Your Answer",
          text: Binding {
            text
          } set: { new in
            typed = new
            quiz.set(question.typedValue(new), for: question, quick: false)
          }
        )
        .keyboardType(question.hasBody ? .numbersAndPunctuation : .decimalPad)
        .focused(typing)
        .modifier(Field())
        .frame(maxWidth: 240)
        .accessibilityLabel(question.prompt)
        if !question.unit.isEmpty { Text(question.unit).fontWeight(.semibold) }
      }
      let back = question.readBack(text)
      if !back.isEmpty {
        Text(back).font(.subheadline).foregroundStyle(back.hasPrefix("=") ? Color.ink2 : Color.missing)
      }
    }
  }
}

// MARK: Fill in the Blanks

private struct BlanksBox: View {
  let quiz: TakingQuiz
  let question: QuizItemQuestion
  let typing: FocusState<Bool>.Binding

  var body: some View {
    let said = quiz.answer(question)?.pairs ?? [:]
    let ids = question.blankIds
    if !question.bank.isEmpty {
      VStack(alignment: .leading, spacing: 6) {
        Text("Word Bank").font(.footnote.weight(.semibold)).foregroundStyle(Color.ink2)
        Flow {
          ForEach(question.bank, id: \.self) { word in
            Text(word).font(.subheadline.weight(.semibold)).padding(.horizontal, 10).padding(.vertical, 5)
              .background(Color.said, in: .rect(cornerRadius: 8))
          }
        }
      }
      .accessibilityElement(children: .combine)
    }
    // The sentence, a word at a time so it wraps, with a box where each blank is.
    Flow(spacing: 4) {
      ForEach(Array(pieces.enumerated()), id: \.offset) { _, piece in
        switch piece {
        case .words(let word): Text(word)
        case .blank(let id):
          let at = (ids.firstIndex(of: id) ?? 0) + 1
          TextField(
            "",
            text: Binding {
              said[id]?.string ?? ""
            } set: { new in
              var all = quiz.answer(question)?.pairs ?? [:]
              all[id] = .string(new.fitting(200))
              quiz.set(question.kept(.object(all)) == nil ? nil : .object(all), for: question, quick: false)
            }
          )
          .autocorrectionDisabled()
          .textInputAutocapitalization(.never)
          .focused(typing)
          .padding(.horizontal, 8).padding(.vertical, 6)
          .frame(width: 150)
          .background(Color.page, in: .rect(cornerRadius: 8))
          .overlay { RoundedRectangle(cornerRadius: 8).stroke(Color.hairline) }
          .accessibilityLabel("Blank \(at) of \(ids.count)")
        }
      }
    }
  }

  private var pieces: [QuizItemQuestion.Part] {
    question.parts.flatMap { part -> [QuizItemQuestion.Part] in
      guard case .words(let text) = part else { return [part] }
      return text.split(separator: " ", omittingEmptySubsequences: true).map { .words(String($0)) }
    }
  }
}

// MARK: Matching

private struct MatchBox: View {
  let quiz: TakingQuiz
  let question: QuizItemQuestion
  /// An item whose match another item took, and which item took it.
  @State private var lost: [String: String] = [:]

  var body: some View {
    let said = quiz.answer(question)?.pairs ?? [:]
    ForEach(question.items, id: \.id) { item in
      VStack(alignment: .leading, spacing: 4) {
        Pair {
          Text(item.text).fontWeight(.semibold)
        } trailing: {
          Picker(
            item.text,
            selection: Binding {
              said[item.id]?.string ?? ""
            } set: {
              pick(item, $0)
            }
          ) {
            Text("Choose").tag("")
            ForEach(question.choices, id: \.id) { Text($0.text).tag($0.id) }
          }
          .pickerStyle(.menu)
          .labelsHidden()
        }
        if let to = lost[item.id] {
          Text("Its match went to \(to). Choose again.").font(.subheadline).foregroundStyle(Color.missing)
        }
      }
    }
  }

  private func pick(_ item: QuizItemQuestion.Choice, _ match: String) {
    var all = quiz.answer(question)?.pairs ?? [:]
    lost[item.id] = nil
    if match.isEmpty {
      all[item.id] = nil
    } else {
      if !question.reuse {
        for other in question.items where other.id != item.id && all[other.id]?.string == match {
          all[other.id] = nil
          lost[other.id] = item.text
        }
      }
      all[item.id] = .string(match)
    }
    quiz.set(all.isEmpty ? nil : .object(all), for: question)
  }
}

// MARK: A picture

/// A question's picture under its words, with its description read out; View Full Size zooms it.
struct QuizPicture: View {
  let id: String
  let quiz: String
  let home: Quizzes
  @State private var got: Quizzes.Picture?
  @State private var full = false

  var body: some View {
    Group {
      if let got, let image = got.image {
        VStack(alignment: .leading, spacing: 8) {
          // No taller than a third of an iPad's screen: the question stays in sight. View Full Size shows the rest.
          Image(uiImage: image).resizable().scaledToFit()
            .clipShape(.rect(cornerRadius: 12))
            .overlay { RoundedRectangle(cornerRadius: 12).stroke(Color.hairline) }
            .frame(maxHeight: 360, alignment: .leading)
            .accessibilityLabel(got.words.isEmpty ? "Picture" : got.words)
          Button("View Full Size", systemImage: "arrow.up.left.and.arrow.down.right") { full = true }
            .buttonStyle(.borderless).font(.subheadline.weight(.semibold))
        }
        .sheet(isPresented: $full) { FullPicture(image: image, words: got.words) }
      } else if got != nil {
        Label("The picture can’t be shown.", systemImage: "photo").foregroundStyle(Color.ink2)
      } else {
        ProgressView().frame(maxWidth: .infinity, minHeight: 120)
      }
    }
    .task(id: id) { got = await home.picture(id, quiz: quiz) }
  }
}

private struct FullPicture: View {
  let image: UIImage
  let words: String
  @Environment(\.dismiss) private var dismiss
  @State private var zoom = 1.0

  var body: some View {
    NavigationStack {
      ScrollView([.horizontal, .vertical]) {
        Image(uiImage: image).resizable().scaledToFit()
          .frame(width: 360 * zoom)
          .accessibilityLabel(words.isEmpty ? "Picture" : words)
          .gesture(MagnifyGesture().onChanged { zoom = min(max($0.magnification, 1), 4) })
      }
      .defaultScrollAnchor(.center)
      .safeAreaInset(edge: .bottom) {
        if !words.isEmpty {
          Text(words).font(.subheadline).padding(16).frame(maxWidth: .infinity, alignment: .leading).background(.bar)
        }
      }
      .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
      .navigationBarTitleDisplayMode(.inline)
    }
  }
}
