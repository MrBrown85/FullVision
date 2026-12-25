import SwiftUI
import TeacherKit

private typealias Labels = Rules.QuizzesLabels

/// What each kind of question has to fill in: its answers, and how they are marked.
struct QuizKindEdit: View {
  let question: Rules.QuestionEdit
  let maker: QuizMaker

  private static let unsure = [(id: "wrong", name: Labels.wrong), (id: "assess", name: Labels.toAssess)]

  var body: some View {
    switch question.kind {
    case .choice: QuizChoicesEdit(question: question, maker: maker)
    case .trueFalse: trueFalse
    case .number: number
    case .short: QuizShortEdit(question: question, unsure: Self.unsure, maker: maker)
    case .blanks: QuizBlanksEdit(question: question, maker: maker)
    case .match: QuizMatchEdit(question: question, maker: maker)
    case .order: QuizOrderEdit(question: question, maker: maker)
    case .text: text
    }
  }

  private var trueFalse: some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      QuizChoose(
        label: Labels.rightAnswer, choices: [("yes", "True"), ("no", "False")], chosen: question.isTrue
      ) { maker.did(.isTrue, $0 == "yes") }
      FormNote(problem: question.problem(.answer))
    }
  }

  @ViewBuilder private var number: some View {
    let number = question.numeric
    HStack(alignment: .top, spacing: Look.space3) {
      QuizField(label: Labels.rightAnswer, problem: question.problem(.answer)) {
        FormText(label: Labels.rightAnswer, saved: number.answer) { maker.did(.numberAnswer, $0) }
      }
      QuizField(label: Labels.within, problem: question.problem(.within)) {
        FormText(label: Labels.within, saved: number.within) { maker.did(.numberWithin, $0) }
      }
      QuizField(label: Labels.unit, problem: question.problem(.unit)) {
        FormText(label: Labels.unit, saved: number.unit, most: Int(question.most.unit)) { maker.did(.numberUnit, $0) }
      }
    }
    if !number.accepts.isEmpty { QuizTag(words: number.accepts) }
    if number.showsFractions {
      QuizSwitch(label: Labels.fractions, isOn: number.fractions) { maker.did(.fractions, $0) }
    }
    if number.showsUnit {
      QuizSwitch(label: Labels.unitRequired, isOn: number.needsUnit) { maker.did(.needsUnit, $0) }
    }
    if number.needsUnit {
      QuizChoose(label: Labels.missingUnit, choices: Self.unsure, chosen: number.missingUnit) {
        maker.did(.missingUnit, $0)
      }
    }
  }

  /// How tall its box is, and by level what each level means.
  @ViewBuilder private var text: some View {
    QuizSwitch(label: Labels.longAnswer, isOn: question.isLong) { maker.did(.isLong, $0) }
    if !question.descriptors.isEmpty {
      QuizField(label: Labels.descriptors, problem: question.problem(.levels)) {
        ForEach(Array(question.descriptors.enumerated()), id: \.offset) { at, line in
          HStack(alignment: .top, spacing: Look.space2) {
            QuizTag(words: line.id, ink: Look.markWords(Double(at + 1)), fill: Look.markSoft(Double(at + 1)))
              .frame(width: 90, alignment: .leading)
            FormText(
              label: "\(line.id) descriptor", saved: line.text, lines: 2...5, most: Int(question.most.descriptor)
            ) { maker.did(.descriptor, $0, at: String(at)) }
          }
        }
      }
      .task(id: question.wantsWording) { if question.wantsWording { await maker.wantWording() } }
      FormNote(problem: question.problem(.assessedBy))
    }
  }
}

/// A Choice's choices, each marked right or not (web/making/ChoiceEdit.tsx). Return goes on to the next, or adds one.
private struct QuizChoicesEdit: View {
  let question: Rules.QuestionEdit
  let maker: QuizMaker

  var body: some View {
    QuizField(label: Labels.choices, problem: question.problem(.choices)) {
      QuizChoose(
        label: Labels.rightAnswers, choices: [("", Labels.single), ("on", Labels.multiple)],
        chosen: question.isMultiple ? "on" : "", isAlone: true
      ) { maker.did(.multiple, $0) }
      .disabled(question.isLocked)
      ForEach(Array(question.choices.enumerated()), id: \.element.id) { at, choice in line(choice, at) }
      if question.canAddChoice { QuizAdd(words: Labels.addChoice) { maker.did(.choiceAdd) } }
      FormNote(problem: question.problem(.answer))
    }
  }

  private func line(_ choice: Rules.EditLine, _ at: Int) -> some View {
    let letter = String(UnicodeScalar(UInt8(65 + at)))
    return HStack(spacing: Look.space2) {
      Button {
        maker.did(.choiceRight, at: choice.id)
      } label: {
        Image(systemName: symbol(choice.isRight)).foregroundStyle(choice.isRight ? Look.mark3 : Look.text3)
          .imageScale(.large)
      }
      .buttonStyle(.plain)
      .accessibilityLabel("Right answer: \(choice.text.isEmpty ? "Choice \(letter)" : choice.text)")
      .accessibilityAddTraits(choice.isRight ? .isSelected : [])
      Text(letter).foregroundStyle(Look.text2).frame(width: 14)
      FormText(
        label: "Choice \(letter)", saved: choice.text, most: Int(question.most.choice),
        asked: maker.asks(.box(choice.id)), startsIn: at >= 2 && choice.text.isEmpty, submit: { goOn(from: at) },
        type: { maker.did(.choiceText, $0, at: choice.id) })
      if choice.isRight { QuizTag(words: Labels.right) }
      QuizTakeAway(label: "Remove choice \(letter)", isOff: !question.canRemoveChoice) {
        maker.landAfter(choice.id, in: question.choices.map(\.id))
        maker.did(.choiceRemove, at: choice.id)
      }
    }
  }

  private func symbol(_ isRight: Bool) -> String {
    question.isMultiple
      ? isRight ? "checkmark.square.fill" : "square" : isRight ? "checkmark.circle.fill" : "circle"
  }

  private func goOn(from at: Int) {
    if at < question.choices.count - 1 {
      maker.land(on: .box(question.choices[at + 1].id))
    } else if question.canAddChoice {
      maker.did(.choiceAdd)
    }
  }
}

/// The answers a Short Answer takes, how they are read, and what happens to any other (web/making/ShortEdit.tsx).
private struct QuizShortEdit: View {
  let question: Rules.QuestionEdit
  let unsure: [(id: String, name: String)]
  let maker: QuizMaker
  @State private var typed = ""
  @State private var verdict = ""

  var body: some View {
    QuizField(label: Labels.acceptedAnswers, problem: question.problem(.answers)) {
      ForEach(Array(question.answers.enumerated()), id: \.offset) { at, answer in
        HStack(spacing: Look.space2) {
          FormText(
            label: "Accepted answer \(at + 1)", saved: answer.text, most: Int(question.most.answer),
            startsIn: at > 0 && answer.text.isEmpty || maker.asks(.box("answer \(at)")) > 0
          ) { maker.did(.answerText, $0, at: String(at)) }
          QuizTakeAway(label: "Remove accepted answer \(at + 1)", isOff: question.answers.count < 2) {
            maker.land(on: .box("answer \(min(at, question.answers.count - 2))"))
            maker.did(.answerRemove, at: String(at))
          }
        }
      }
      // One taken away leaves the others in their own boxes.
      .id(question.answers.count)
      if question.canAddAnswer { QuizAdd(words: Labels.addAccepted) { maker.did(.answerAdd) } }
    }
    QuizSpelling(spelling: question.spelling, maker: maker)
    QuizChoose(label: Labels.otherAnswers, choices: unsure, chosen: question.others) { maker.did(.others, $0) }
    QuizField(label: Labels.testAnswer) {
      HStack(spacing: Look.space2) {
        FormText(label: Labels.testAnswer, saved: typed, most: Int(question.most.answer)) { typed = $0 }
        if !verdict.isEmpty { QuizTag(words: verdict).spoken(verdict) }
      }
    }
    .task(id: [typed, question.others, question.spelling.words] + question.answers.map(\.text)) {
      verdict = await maker.tested(typed)
    }
  }
}

/// How a typed answer is read.
private struct QuizSpelling: View {
  let spelling: Rules.EditSpelling
  let maker: QuizMaker

  var body: some View {
    DisclosureGroup("\(Labels.spelling): \(spelling.words)") {
      VStack(spacing: Look.space1) {
        QuizSwitch(label: "Ignore Capitals", isOn: spelling.capitals) { maker.did(.spelling, $0, at: "capitals") }
        QuizSwitch(label: "Ignore Extra Spaces", isOn: spelling.spaces) { maker.did(.spelling, $0, at: "spaces") }
        QuizSwitch(label: "Ignore Accents", isOn: spelling.accents) { maker.did(.spelling, $0, at: "accents") }
      }
      .padding(.top, Look.space1)
    }
  }
}

/// One sentence with each answer in brackets, and what else each blank takes (web/making/BlanksEdit.tsx).
private struct QuizBlanksEdit: View {
  let question: Rules.QuestionEdit
  let maker: QuizMaker
  @State private var typed = ""
  @State private var chosen: TextSelection?
  @FocusState private var isIn: Bool

  var body: some View {
    QuizField(label: Labels.sentence, problem: question.problem(.sentence)) {
      TextField(Labels.sentence, text: heardAtOnce, selection: $chosen, prompt: Text(verbatim: ""), axis: .vertical)
        .lineLimit(2...6)
        .focused($isIn)
        .onChange(of: typed) { typed = fitted(typed) }
        .onChange(of: question.sentence, initial: true) { if !isIn || typed.isEmpty { typed = question.sentence } }
      QuizAdd(words: Labels.makeBlank, press: makeBlank)
    }
    if !question.blanks.isEmpty {
      QuizField(label: Labels.blanks, problem: question.problem(.also)) {
        ForEach(Array(question.blanks.enumerated()), id: \.element.id) { at, blank in
          HStack(spacing: Look.space2) {
            Text("\(at + 1)").foregroundStyle(Look.text2)
            Text(blank.word).bold().frame(minWidth: 70, alignment: .leading)
            Text(Labels.alsoAccept)
            FormText(
              label: "\(Labels.alsoAccept) for blank \(at + 1)", saved: blank.also,
              most: Int(question.most.also)
            ) { maker.did(.also, $0, at: blank.id) }
          }
        }
        QuizTag(words: question.share)
      }
    }
    QuizSpelling(spelling: question.spelling, maker: maker)
    QuizSwitch(label: Labels.wordBank, isOn: question.hasBank) { maker.did(.hasBank, $0) }
  }

  /// Each letter goes to the form as it comes (FormText).
  private var heardAtOnce: Binding<String> {
    Binding {
      typed
    } set: { now in
      guard now != typed else { return }
      typed = now
      maker.did(.sentence, fitted(now))
    }
  }

  private func fitted(_ words: String) -> String { String(words.prefix(Int(question.most.sentence))) }

  /// What is chosen, counted in the engine's own places. With nothing chosen it is the cursor.
  private var place: Range<Int> {
    let end = typed.utf16.count
    guard case .selection(let range)? = chosen?.indices, range.upperBound <= typed.endIndex else { return end..<end }
    return range.lowerBound.utf16Offset(in: typed)..<range.upperBound.utf16Offset(in: typed)
  }

  private func makeBlank() {
    let place = place
    Task {
      guard let cursor = await maker.makeBlank(place), let now = maker.shown?.question?.sentence else {
        return isIn = true
      }
      typed = now
      isIn = true
      let at = String.Index(utf16Offset: min(cursor, now.utf16.count), in: now)
      chosen = TextSelection(insertionPoint: at)
    }
  }
}

/// Each prompt with its match, and wrong ones to choose from (web/making/MatchEdit.tsx).
private struct QuizMatchEdit: View {
  let question: Rules.QuestionEdit
  let maker: QuizMaker

  var body: some View {
    let most = Int(question.most.choice)
    QuizField(label: "\(Labels.prompt) · \(Labels.match)", problem: question.problem(.pairs)) {
      ForEach(Array(question.pairs.enumerated()), id: \.element.id) { at, pair in
        HStack(spacing: Look.space2) {
          FormText(
            label: "Prompt \(at + 1)", saved: pair.prompt, most: most, asked: maker.asks(.box(pair.id)),
            startsIn: at >= 2 && pair.prompt.isEmpty
          ) { maker.did(.pairPrompt, $0, at: pair.id) }
          FormText(label: "Match for prompt \(at + 1)", saved: pair.match, most: most) {
            maker.did(.pairMatch, $0, at: pair.id)
          }
          QuizTakeAway(label: "Remove pair \(at + 1)", isOff: !question.canRemovePair) {
            maker.landAfter(pair.id, in: question.pairs.map(\.id))
            maker.did(.pairRemove, at: pair.id)
          }
        }
      }
      if question.canAddPair { QuizAdd(words: Labels.addPair) { maker.did(.pairAdd) } }
    }
    QuizField(label: Labels.extraMatches, problem: question.problem(.extras)) {
      ForEach(Array(question.extras.enumerated()), id: \.element.id) { at, extra in
        HStack(spacing: Look.space2) {
          FormText(
            label: "Extra match \(at + 1)", saved: extra.text, most: most, asked: maker.asks(.box(extra.id)),
            startsIn: extra.text.isEmpty
          ) {
            maker.did(.extraText, $0, at: extra.id)
          }
          QuizTakeAway(label: "Remove extra match \(at + 1)") {
            maker.landAfter(extra.id, in: question.extras.map(\.id))
            maker.did(.extraRemove, at: extra.id)
          }
        }
      }
      if question.canAddExtra { QuizAdd(words: Labels.addExtra) { maker.did(.extraAdd) } }
    }
    QuizSwitch(label: Labels.matchesRepeat, isOn: question.canRepeat) { maker.did(.canRepeat, $0) }
    QuizChoose(
      label: Labels.scoring, choices: [("on", Labels.eachPair), ("", Labels.allOrNothing)],
      chosen: question.isEach ? "on" : ""
    ) { maker.did(.isEach, $0) }
    if !question.share.isEmpty { QuizTag(words: question.share) }
  }
}

/// An Ordering's items in the right order (web/making/OrderEdit.tsx).
private struct QuizOrderEdit: View {
  let question: Rules.QuestionEdit
  let maker: QuizMaker
  @State private var heard = ""

  var body: some View {
    QuizField(label: Labels.rightOrder, problem: question.problem(.items)) {
      ForEach(Array(question.choices.enumerated()), id: \.element.id) { at, item in
        HStack(spacing: Look.space2) {
          Text("\(at + 1)").foregroundStyle(Look.text2).frame(width: 18)
          FormText(
            label: "Item \(at + 1)", saved: item.text, most: Int(question.most.choice),
            asked: maker.asks(.box(item.id)),
            startsIn: at >= 2 && item.text.isEmpty
          ) { maker.did(.choiceText, $0, at: item.id) }
          mover("chevron.up", "Move item \(at + 1) up", isOff: at == 0) { move(item, at, -1) }
          mover("chevron.down", "Move item \(at + 1) down", isOff: at == question.choices.count - 1) {
            move(item, at, 1)
          }
          QuizTakeAway(label: "Remove item \(at + 1)", isOff: !question.canRemoveChoice) {
            maker.landAfter(item.id, in: question.choices.map(\.id))
            maker.did(.choiceRemove, at: item.id)
          }
        }
      }
      if question.canAddChoice { QuizAdd(words: Labels.addItem) { maker.did(.choiceAdd) } }
    }
    .spoken(heard.isEmpty ? nil : heard)
    QuizChoose(
      label: Labels.scoring, choices: [("on", Labels.partial), ("", Labels.allOrNothing)],
      chosen: question.isPartial ? "on" : ""
    ) { maker.did(.isPartial, $0) }
  }

  private func move(_ item: Rules.EditLine, _ at: Int, _ by: Int) {
    maker.did(.choiceMove, String(by), at: item.id)
    let (to, of) = (Double(at + by), Double(question.choices.count))
    Task { heard = (try? await maker.form.desk.door.rules.itemMoved(item.text, to: to, of: of)) ?? "" }
  }

  private func mover(_ symbol: String, _ label: String, isOff: Bool, press: @escaping () -> Void) -> some View {
    Button(label, systemImage: symbol, action: press).labelStyle(.iconOnly).buttonStyle(.borderless).disabled(isOff)
  }
}
