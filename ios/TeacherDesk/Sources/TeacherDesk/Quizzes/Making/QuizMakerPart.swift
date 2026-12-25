import SwiftUI
import TeacherKit

private typealias Labels = Rules.QuizzesLabels

/// The quiz on the assessment form: its questions, what evidence they give, and its settings (web/making/Maker.tsx).
struct QuizMakerPart: View {
  /// Where the form scrolls to for it.
  static let id = "quiz"
  let form: NewAssessmentModel
  private var maker: QuizMaker { form.quiz }
  @AccessibilityFocusState private var isOnStale: Bool

  var body: some View {
    Section {
      // One row that is always there: a section with none would never ask for the questions.
      VStack(alignment: .leading) {
        if let shown = maker.shown, shown.isHere {
          card(shown)
        } else {
          Text(Labels.readingQuiz).foregroundStyle(Look.text2).spoken(Labels.readingQuiz)
        }
      }
      .task(id: form.shown) { await maker.read() }
      .talks(maker.talking)
      .environment(\.quizStop, maker.stop)
      .id(Self.id)
    }
  }

  private func card(_ shown: Rules.MakerShown) -> some View {
    VStack(alignment: .leading, spacing: Look.space4) {
      head(shown)
      if !shown.said.isEmpty { Text(shown.said).spoken(shown.said) }
      if shown.isStale { stale }
      if !shown.problem.isEmpty { FormNote(problem: shown.problem).spoken(shown.problem) }
      if let preview = shown.preview {
        QuizPreviewPart(questions: preview, assessmentId: shown.assessmentId, form: form)
      } else {
        QuizMakerSplit {
          QuizMadeList(shown: shown, maker: maker)
          if let side = shown.side { QuizMakerSide(side: side, maker: maker) }
        }
      }
    }
    .font(.system(size: Look.textBase))
  }

  private func head(_ shown: Rules.MakerShown) -> some View {
    HStack(spacing: Look.space4) {
      Text(Labels.quiz).font(.system(size: Look.textLg, weight: .semibold)).accessibilityAddTraits(.isHeader)
      Text(shown.head)
      Spacer(minLength: 0)
      Button(
        shown.preview == nil ? Labels.preview : Labels.backToQuestions,
        systemImage: shown.preview == nil ? "eye" : "arrow.uturn.backward"
      ) { maker.list(.preview) }
      if shown.mayTakeOff {
        HouseMenu {
          Button(Labels.removeQuiz, role: .destructive) { maker.takeOff() }
        } label: {
          Image(systemName: "ellipsis")
        }
        .redLines(Labels.removeQuiz)
        .menuKind(.more)
        .menuIndicator(.hidden).fixedSize().accessibilityLabel("More for this quiz")
      }
    }
  }

  /// Changed on another computer: nothing is saved until the teacher picks.
  private var stale: some View {
    HStack(spacing: Look.space2) {
      Button(Labels.keepMine, systemImage: "checkmark") { maker.keepMine() }.accessibilityFocused($isOnStale)
      Button(Labels.useOther, systemImage: "arrow.uturn.backward") { maker.list(.useOther) }
    }
    .onAppear { isOnStale = true }
  }
}

/// The questions, a passage's under it, with one open at a time (web/making/MadeList.tsx).
struct QuizMadeList: View {
  let shown: Rules.MakerShown
  let maker: QuizMaker
  @Environment(\.accessibilityReduceMotion) private var isStill

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      if !shown.showing.isEmpty {
        HStack(spacing: Look.space4) {
          Text(shown.showing).spoken(shown.showing)
          QuizAct(words: Labels.showAll, symbol: "arrow.uturn.backward") { maker.list(.showAll) }
        }
      }
      VStack(alignment: .leading, spacing: Look.space2) { rows }
      if !shown.undo.isEmpty { QuizDone(words: shown.undo) { maker.list(.undo) }.spoken(shown.undo) }
      add
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .animation(isStill ? nil : Look.quizRows, value: shown.rows.map(\.key))
  }

  private var rows: some View {
    ForEach(shown.rows, id: \.key) { row in
      Group {
        if row.key == shown.open, let question = shown.question {
          QuizQuestionEditor(question: question, row: row, assessmentId: shown.assessmentId, maker: maker)
        } else if row.key == shown.open, let passage = shown.passage {
          QuizPassageEditor(passage: passage, row: row, maker: maker)
        } else {
          line(row)
        }
      }
      .padding(.leading, row.isUnder ? Look.space5 : 0)
      .id(row.key)
    }
  }

  private func line(_ row: Rules.MakerRow) -> some View {
    HStack(spacing: Look.space2) {
      QuizMadeRow {
        maker.list(.open, row.key)
      } words: {
        if row.number > 0 { Text("\(Int(row.number))").fontWeight(.semibold).monospacedDigit() }
        Text(row.words).font(.system(size: Look.textBase, weight: row.isPassage ? .semibold : .regular)).lineLimit(1)
          .frame(maxWidth: .infinity, alignment: .leading)
        if !row.changed.isEmpty { QuizTag(words: row.changed) }
        if row.problem.isEmpty {
          Text(row.about).lineLimit(1)
        } else {
          Text(row.problem).foregroundStyle(Look.danger).lineLimit(2)
        }
        if !row.worth.isEmpty { Text(row.worth).monospacedDigit().fixedSize() }
      }
      .lands(maker.asks(.row(row.key))) { maker.list(.open, row.key) }
      QuizRowMenu(row: row, maker: maker)
    }
  }

  private var add: some View {
    Wrapping(across: Look.space2, down: Look.space2) {
      Text(Labels.addQuestion).fontWeight(.semibold)
      ForEach(shown.kinds, id: \.id) { kind in
        kindButton(kind.name, Door.QuizQuestionKind(rawValue: kind.id)) { maker.list(.add, kind.id) }
          .disabled(!shown.canAdd)
      }
      kindButton(Labels.passage, nil) { maker.list(.addPassage) }.disabled(!shown.canAddPassage)
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.addQuestion)
  }

  private func kindButton(_ name: String, _ kind: Door.QuizQuestionKind?, press: @escaping () -> Void) -> some View {
    Button(action: press) {
      Label {
        Text(name)
      } icon: {
        QuizKindIcon(kind: kind)
      }
    }
  }
}

/// A question's or a passage's ⋯, on its row and while it is open. What can't be done is off.
struct QuizRowMenu: View {
  let row: Rules.MakerRow
  let maker: QuizMaker

  var body: some View {
    HouseMenu {
      if row.isPassage {
        Button(Labels.moveUp) { maker.list(.passageUp, row.key) }.disabled(!row.canUp)
        Button(Labels.moveDown) { maker.list(.passageDown, row.key) }.disabled(!row.canDown)
        Button(Labels.removePassage, role: .destructive) { maker.list(.passageRemove, row.key) }
      } else {
        Button(Labels.copy) { maker.list(.copy, row.key) }.disabled(!row.canCopy)
        Button(Labels.moveUp) { maker.list(.up, row.key) }.disabled(!row.canUp)
        Button(Labels.moveDown) { maker.list(.down, row.key) }.disabled(!row.canDown)
        Button(Shared.remove, role: .destructive) { maker.remove(row.key) }
      }
    } label: {
      Image(systemName: "ellipsis").frame(width: 44, height: 44)
    }
    .redLines(Labels.removePassage, Shared.remove)
    .menuKind(.quiet)
    .menuIndicator(.hidden)
    .fixedSize()
    .accessibilityLabel(row.isPassage ? "More for Passage: \(row.words)" : "More for Question \(Int(row.number))")
  }
}

/// The open passage: its title, its text, and its questions (web/making/PassageEditor.tsx).
private struct QuizPassageEditor: View {
  let passage: Rules.PassageEdit
  let row: Rules.MakerRow
  let maker: QuizMaker

  var body: some View {
    QuizOpenCard(label: Labels.passage, maker: maker) {
      HStack {
        Text(Labels.passage).fontWeight(.semibold)
        Spacer(minLength: 0)
        QuizRowMenu(row: row, maker: maker)
      }
      QuizField(label: Labels.title, problem: passage.titleProblem) {
        FormText(label: Labels.title, saved: passage.title, most: Int(passage.mostTitle), startsIn: true) {
          maker.list(.passageTitle, passage.id, $0)
        }
      }
      QuizField(label: Labels.text, problem: passage.textProblem) {
        FormText(label: Labels.text, saved: passage.text, lines: 6...16, most: Int(passage.mostText)) {
          maker.list(.passageText, passage.id, $0)
        }
      }
      QuizField(label: Labels.under, isGroup: true, problem: passage.underProblem) {
        ForEach(passage.under, id: \.key) { one in
          QuizMadeRow {
            maker.list(.open, one.key)
          } words: {
            Text("\(Int(one.number))").fontWeight(.semibold)
            Text(one.words).font(.system(size: Look.textBase)).lineLimit(1).frame(
              maxWidth: .infinity, alignment: .leading)
            Text(one.kind)
            Text(one.worth)
          }
        }
        QuizAdd(words: Labels.addUnder) { maker.list(.addUnder, passage.id) }.disabled(!passage.canAdd)
      }
    } foot: {
      EmptyView()
    }
  }
}

/// The question or passage that is open. Escape closes it, and leaves the form open.
struct QuizOpenCard<Content: View, Foot: View>: View {
  let label: String
  let maker: QuizMaker
  @ViewBuilder let content: Content
  /// On Done's line.
  @ViewBuilder var foot: Foot

  private func close() { maker.list(.done) }

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      content
      HStack(alignment: .center, spacing: Look.space4) {
        foot
        Spacer(minLength: 0)
        Button(Labels.done, systemImage: "checkmark", action: close).buttonStyle(.main)
      }
    }
    .padding(Look.space4)
    .background { RoundedRectangle(cornerRadius: Look.radius).fill(Look.surface).strokeBorder(Look.border) }
    .onExitCommand(perform: close)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(label)
  }
}

/// A part of an editor under its name, with what is wrong with it.
struct QuizField<Content: View>: View {
  let label: String
  /// Several boxes under one name, not one box.
  var isGroup = false
  var problem = ""
  /// It is wanted, not wrong.
  var isWanted = false
  @ViewBuilder let content: Content
  @Environment(\.quizStop) private var stop

  var body: some View {
    VStack(alignment: .leading, spacing: isGroup ? Look.space2 : Look.space1) {
      if !label.isEmpty {
        Text(label).font(.system(size: Look.textSm, weight: isGroup ? .semibold : .medium))
          .foregroundStyle(isGroup ? Look.text : Look.text2)
          .accessibilityHidden(true)
      }
      content.labelsHidden().textFieldStyle(.house)
        .environment(\.stopHere, !problem.isEmpty && stop?.words == problem ? stop : nil)
      if isWanted, !problem.isEmpty { QuizChip(words: problem) } else { FormNote(problem: problem) }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(label)
  }
}

struct QuizAdd: View {
  let words: String
  let press: () -> Void

  var body: some View {
    Button(action: press) {
      UnderlinedWords(words: "+ \(words)").font(.system(size: Look.textSm, weight: .medium)).frame(minHeight: 44)
        .contentShape(.rect)
    }
    .buttonStyle(.bare).foregroundStyle(Look.link)
    .pointerStyle(.link)
  }
}

/// An × beside a box.
struct QuizTakeAway: View {
  let label: String
  var isOff = false
  let press: () -> Void

  var body: some View {
    QuizIcon(label: label, symbol: "xmark", isOff: isOff, press: press)
  }
}

/// One of a row of words to press.
struct QuizChoose: View {
  let label: String
  let choices: [(id: String, name: String)]
  let chosen: String
  var isAlone = false
  /// Its name is just before it, not at the other end of the line.
  var isShort = false
  let choose: (String) -> Void

  var body: some View {
    HStack(spacing: Look.space4) {
      if !isAlone {
        Text(label)
        if !isShort { Spacer(minLength: 0) }
      }
      Segments(
        label,
        selection: Binding {
          chosen
        } set: {
          choose($0)
        }
      ) { ForEach(choices, id: \.id) { Text($0.name).tag($0.id) } }
      .labelsHidden()
      .fixedSize()
    }
  }
}

struct QuizSwitch: View {
  let label: String
  let isOn: Bool
  let set: (Bool) -> Void

  var body: some View {
    Toggle(
      isOn: Binding {
        isOn
      } set: {
        set($0)
      }
    ) {
      Text(label).font(.system(size: Look.textSm, weight: .medium)).foregroundStyle(Look.text2)
        .frame(maxWidth: .infinity, alignment: .leading)
    }
    .toggleStyle(.houseSwitch)
    .controlSize(.small)
  }
}

extension Rules.PassageEdit {
  /// Down the card.
  var firstProblem: String? { [titleProblem, textProblem, underProblem].first { !$0.isEmpty } }
}
