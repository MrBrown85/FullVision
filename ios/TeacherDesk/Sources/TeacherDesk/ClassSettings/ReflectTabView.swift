import SwiftUI
import TeacherKit

private typealias Labels = Rules.ClassSettingsReflectLabels

/// Reflect: each reflection on its card, with its answers or the builder in their place
/// (features/class-settings/web/ReflectTab.tsx).
struct ReflectTabView: View {
  let model: ReflectModel
  let className: String

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: Look.space4) {
        if let building = model.building {
          BuilderView(model: building)
        } else if let id = model.answersTo {
          AnswersView(model: model, id: id, className: className)
        } else if let now = model.now {
          HStack {
            VStack(alignment: .leading, spacing: 2) {
              Text(Labels.reflections).font(.system(size: Look.textLg, weight: .semibold))
                .accessibilityAddTraits(.isHeader)
              Hint(Labels.about)
            }
            Spacer(minLength: 0)
            Button(Labels.newReflection) { model.build("") }.buttonStyle(.main)
          }
          ForEach(now.cards, id: \.key) { ReflectCardPart(model: model, card: $0, others: now.others) }
        } else {
          Text(Labels.loading)
        }
      }
      .frame(maxWidth: 900, alignment: .leading)
      .frame(maxWidth: .infinity, alignment: .leading)
      .padding(.bottom, Look.space5)
    }
    .reads(model.asked) { try await model.read() }
    .task { try? await model.desk.door.askForReflections(model.classId) }
  }
}

/// One reflection: its switch, who has answered, and what can be done with it
/// (features/class-settings/web/ReflectCardView.tsx).
private struct ReflectCardPart: View {
  let model: ReflectModel
  let card: Rules.ReflectLine
  let others: [Rules.ReflectOther]
  @State private var isShown = false
  @State private var isDating = false

  var body: some View {
    let isOn = card.isOn || model.turning.contains(card.key)
    let shape = RoundedRectangle(cornerRadius: Look.radiusXl)
    VStack(alignment: .leading, spacing: Look.space4) {
      HStack(spacing: Look.space3) {
        VStack(alignment: .leading, spacing: 2) {
          Text(card.title)
            .font(.system(size: Look.textMd, weight: .semibold))
            .foregroundStyle(isOn ? Look.text : Look.text2)
            .accessibilityAddTraits(.isHeader)
          if card.needsGrade { grade }
          let about = [card.about, isOn ? "" : Labels.notSeen].filter { !$0.isEmpty }.joined(separator: " · ")
          if !about.isEmpty { Hint(about) }
          if card.isClosed { Hint(card.stateWords) }
        }
        Spacer(minLength: 0)
        Segments(
          card.title,
          selection: Binding {
            isOn
          } set: { isOn in
            guard isOn != card.isOn else { return }
            Task { await model.turn(card, on: isOn) }
          }
        ) {
          Text(Labels.off).tag(false)
          Text(Labels.on).tag(true)
        }
        .labelsHidden()
        .fixedSize()
        .disabled(!card.canTurn || model.turning.contains(card.key))
      }
      if card.isOn { whileOn } else if card.isOwn || card.hasAnswers { whileOff }
      if let said = model.said[card.key] { Notice { Text(said) } }
    }
    .font(.system(size: Look.textBase))
    .padding(EdgeInsets(top: Look.space5, leading: Look.space6, bottom: Look.space6, trailing: Look.space6))
    .frame(maxWidth: .infinity, alignment: .leading)
    // One that is off is greyed, with an edge in place of its shadow.
    .background {
      if isOn {
        Color.clear.modifier(Paper(radius: Look.radiusXl))
      } else {
        shape.fill(Look.bgSecondary).strokeBorder(Look.border)
      }
    }
  }

  private var grade: some View {
    HousePicker(
      Labels.gradeForTheme,
      selection: Binding {
        model.grade
      } set: {
        model.grade = $0
      }
    ) {
      Text(Labels.gradeForTheme).tag(Double?.none)
      ForEach([8.0, 9, 10, 11, 12], id: \.self) { Text("Grade \(Int($0))").tag(Double?.some($0)) }
    }
    .labelsHidden()
    .fixedSize()
  }

  @ViewBuilder private var whileOn: some View {
    HStack(alignment: .top, spacing: Look.space4) {
      fact(Labels.status, card.stateWords, card.untilWords)
      VStack(alignment: .leading, spacing: Look.space1) {
        Hint(Labels.answered)
        Text(card.answered).bold()
        GeometryReader { room in
          Look.dividerSubtle.overlay(alignment: .leading) { Look.active.frame(width: room.size.width * card.share) }
        }
        .frame(height: 6)
        .clipShape(.rect(cornerRadius: 3))
        .accessibilityHidden(true)
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      fact(Labels.notAnswered, card.notAnswered, "")
    }
    Wrapping(across: Look.space2, down: Look.space2) {
      Button(Labels.seeAnswers) { model.answersTo = card.id }.buttonStyle(.main)
      Button(isShown ? Labels.hideQuestions : Labels.showQuestions) { isShown.toggle() }
      Button(card.closes.isEmpty ? Labels.setClosing : Labels.changeClosing) { isDating.toggle() }
      if card.isOwn { copyMenu }
    }
    if isDating { ClosingDate(model: model, card: card) { isDating = false } }
    if isShown {
      if card.isOwn {
        QuestionList(questions: card.questions.map(QuestionLook.init))
        Button(Labels.editQuestions) { model.build(card.id) }
      } else {
        ReadyQuestions(model: model, card: card)
      }
    }
  }

  private func fact(_ name: String, _ words: String, _ more: String) -> some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      Hint(name)
      Text(words).bold()
      if !more.isEmpty { Text(more) }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  /// What students wrote can still be read, and a teacher's own still changed.
  private var whileOff: some View {
    HStack(spacing: Look.space2) {
      if card.hasAnswers {
        Button(Labels.seeAnswers) { model.answersTo = card.id }.buttonStyle(.main)
      }
      if card.isOwn {
        Button(Labels.editQuestions) { model.build(card.id) }
        copyMenu
      }
    }
  }

  @ViewBuilder private var copyMenu: some View {
    if !others.isEmpty {
      HouseMenu(Labels.copyTo) { ForEach(others) { other in Button(other.name) { model.copy(card, to: other) } } }
        .fixedSize()
    }
    Button(Labels.delete) { Task { await model.delete(card) } }
  }
}

/// A reflection's last day, if it has one (features/class-settings/web/ClosingDate.tsx).
private struct ClosingDate: View {
  let model: ReflectModel
  let card: Rules.ReflectLine
  let done: () -> Void
  /// None until one is pressed.
  @State private var day: Date?
  @State private var problem = ""

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      HStack(spacing: Look.space2) {
        Text(Labels.closes)
        if let day = Binding($day) {
          DatePicker(Labels.closes, selection: day, displayedComponents: .date).labelsHidden()
        } else {
          EmptyDay(name: Labels.closes) {
            day = Day.date($0)
          } face: {
            Text(Rules.ObservationsLabels.none)
          }
        }
        Button(Labels.saveClosing) { save(day.map(Day.of) ?? "") }.buttonStyle(.main)
        if !card.closes.isEmpty { Button(Labels.noClosing) { save("") } }
        Button(Rules.ClassSettingsLabels.cancel, action: done)
      }
      if !problem.isEmpty { Text(problem).foregroundStyle(Look.danger) }
    }
    .onAppear { day = Day.date(card.closes) }
  }

  private func save(_ day: String) {
    Task {
      problem = await model.close(card, on: day)
      if problem.isEmpty { done() }
    }
  }
}

/// A ready-made reflection's questions, changed in place for this class. Each saves as its box is left
/// (features/class-settings/web/ReadyQuestions.tsx).
private struct ReadyQuestions: View {
  let model: ReflectModel
  let card: Rules.ReflectLine
  @State private var isAdding = false

  var body: some View {
    let id = card.id
    VStack(alignment: .leading, spacing: Look.space4) {
      ForEach(card.ready) { question in
        VStack(alignment: .leading, spacing: Look.space1) {
          head(question.number, question.kind) { model.takeOut(question, of: card) }
          WordsBox(name: "Question \(Int(question.number))", saved: question.words) { words in
            guard !words.isEmpty else { return }
            model.save(card) { try await $0.setQuestionWords($1, id: id, questionId: question.id, words: words) }
          }
          if question.isAboutCores { cores(question) } else if !question.under.isEmpty { Hint(question.under) }
        }
      }
      if isAdding {
        let number = Double(card.ready.count + 1)
        VStack(alignment: .leading, spacing: Look.space1) {
          head(number, "Written answer") { isAdding = false }
          WordsBox(name: "Question \(Int(number))", saved: "", isFirst: true) { words in
            isAdding = false
            if !words.isEmpty { model.save(card) { try await $0.addQuestion($1, id: id, words: words) } }
          }
        }
      }
      if card.hasCheckIn { checkIn }
      Button(Labels.addQuestion) { isAdding = true }
      if card.hasCheckIn {
        VStack(alignment: .leading, spacing: Look.space1) {
          Text(Labels.familyWords).fontWeight(.semibold)
          WordsBox(name: Labels.familyWords, saved: card.familyWords) { words in
            model.save(card) { try await $0.setFamilyWords($1, id: id, words: words) }
          }
        }
      }
      Hint(Labels.thisClassOnly)
    }
  }

  private func head(_ number: Double, _ kind: String, remove: @escaping () -> Void) -> some View {
    HStack {
      Hint("\(Int(number)) · \(kind)")
      Spacer(minLength: 0)
      Button(Labels.remove, action: remove).buttonStyle(.blueWords)
        .accessibilityLabel("Remove question \(Int(number))")
    }
  }

  private func cores(_ question: Rules.ReadyLine) -> some View {
    let id = card.id
    func set(_ cores: [String]) {
      model.save(card) { try await $0.setQuestionCores($1, id: id, questionId: question.id, cores: cores) }
    }
    return Wrapping(across: 6, down: 6) {
      Hint(Labels.cores).fixedSize()
      ForEach(question.cores) { core in
        Button("\(core.name) ×") { set(question.cores.map(\.id).filter { $0 != core.id }) }
          .controlSize(.small).accessibilityLabel("Remove \(core.name)")
      }
      if !question.others.isEmpty {
        HouseMenu(Labels.addCore) {
          ForEach(question.others) { core in Button(core.name) { set(question.cores.map(\.id) + [core.id]) } }
        }
        .controlSize(.small).fixedSize()
      }
    }
  }

  private var checkIn: some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      HStack {
        Hint("\(card.ready.count + 1) · \(Labels.checkIn) · \(Labels.askedWith)")
        Spacer(minLength: 0)
        Toggle(
          Labels.checkIn,
          isOn: Binding {
            card.isCheckInOn
          } set: {
            model.setCheckIn(card, $0)
          }
        )
        .toggleStyle(.houseSwitch).labelsHidden().controlSize(.small)
      }
      Hint(card.checkInAsks)
    }
  }
}

/// Words that save as the box is left. Escape puts the saved ones back (features/class-settings/web/WordsBox.tsx).
private struct WordsBox: View {
  let name: String
  let saved: String
  var isFirst = false
  let save: (String) -> Void
  @State private var typed: String?
  @FocusState private var isIn: Bool

  var body: some View {
    TextField(
      name,
      text: Binding {
        typed ?? saved
      } set: {
        if $0 != typed ?? saved { typed = $0 }
      }, axis: .vertical
    )
    .labelsHidden()
    .textFieldStyle(.house)
    .lineLimit(1...6)
    .focused($isIn)
    .onExitCommand {
      typed = nil
      isIn = false
    }
    .onSubmit { isIn = false }
    .onChange(of: isIn) { _, now in if !now { leave() } }
    .onAppear { if isFirst { isIn = true } }
    .onDisappear(perform: leave)
  }

  private func leave() {
    guard let typed else {
      if isFirst { save("") }
      return
    }
    self.typed = nil
    let words = typed.trimmingCharacters(in: .whitespacesAndNewlines)
    if words != saved || isFirst { save(words) }
  }
}
