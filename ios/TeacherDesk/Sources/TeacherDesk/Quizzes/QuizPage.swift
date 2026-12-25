import SwiftUI
import TeacherKit

private typealias Labels = Rules.QuizzesLabels

/// One quiz, graded a student, a question or a competency at a time (features/quizzes/web/QuizCard.tsx).
struct QuizPage: View {
  let desk: Desk
  let link: QuizLink
  @State private var model: QuizModel
  @Environment(\.scenePhase) private var scenePhase
  @State private var isNarrow = false

  init(desk: Desk, link: QuizLink) {
    (self.desk, self.link) = (desk, link)
    _model = State(initialValue: QuizModel(desk, link))
  }

  var body: some View {
    VStack(spacing: 0) {
      OfflineLine()
      HStack(alignment: .firstTextBaseline, spacing: Look.space4) {
        Button(Labels.back, systemImage: "chevron.left", action: back).keyboardShortcut(.cancelAction)
        Text(model.title).font(.system(size: Look.textLg, weight: .semibold))
          .accessibilityAddTraits(.isHeader).accessibilityHeading(.h1)
        if let page = model.page { Text(page.sent) }
        Spacer(minLength: 0)
      }
      .padding(.horizontal, Look.space5)
      .padding(.top, Look.space3)
      if let notice = model.notice {
        NothingToShow(
          title: notice.title, hint: notice.hint, tryAgain: notice.canTryAgain ? { model.tryAgain() } : nil)
      } else if model.page == nil {
        Text(Labels.reading).padding(Look.space6).spoken(Labels.reading)
      }
      if let page = model.page {
        QuizBar(page: page, model: model)
        Look.dividerSubtle.frame(height: 1)
        shown(page)
      }
      if model.page == nil { Spacer(minLength: 0) }
    }
    .font(.system(size: Look.textBase))
    .foregroundStyle(Look.text)
    .background(Look.surface)
    .reads(desk.version) { try await model.read() }
    .task(id: [desk.isLocked, scenePhase != .background]) { await model.look(isActive: scenePhase != .background) }
    .talks(model.talking)
    .spoken(model.said.isEmpty ? nil : model.said)
    .onAppear {
      desk.finish = { [weak model] in await model?.finish() }
      desk.isListAway = true  // A quiz has the whole window, as on the web.
    }
    .onDisappear { [model] in
      Task { await model.finish() }
      // Another quiz can have taken this one's place.
      if case .quiz = desk.place { return }
      desk.isListAway = false
    }
    .modifier(HearsUndo())
    .environment(\.isNarrowPage, isNarrow)
    .onGeometryChange(for: Bool.self) {
      $0.size.width < 760
    } action: {
      isNarrow = $0
    }
  }

  /// Escape in a box only leaves the box, with what was typed kept.
  private func back() {
    if NSApp.currentEvent?.type == .keyDown, let window = NSApp.keyWindow, window.firstResponder is NSTextView {
      window.makeFirstResponder(nil)
    } else {
      desk.leaveQuiz(link, on: model.page?.student?.id)
    }
  }

  @ViewBuilder private func shown(_ page: Rules.QuizPage) -> some View {
    switch page.view {
    case .competency:
      if let table = page.table {
        if !page.only.isEmpty { QuizOnly(words: page.only, model: model).padding(.horizontal, Look.space5) }
        QuizLevelsPart(table: table, model: model)
      }
    case .student:
      split(page, Labels.students, open: page.student?.id.rawValue) {
        if let student = page.student { QuizStudentPart(student: student, model: model).id(student.id) }
      }
    case .question:
      split(page, Labels.questions, open: model.seen ?? page.questions.first?.id) {
        QuizQuestionsPart(questions: page.questions, model: model)
      }
    }
  }

  /// The list and what is open each scroll by themselves.
  private func split(
    _ page: Rules.QuizPage, _ label: String, open: String?, @ViewBuilder beside: () -> some View
  ) -> some View {
    HStack(spacing: 0) {
      QuizPicks(page: page, label: label, open: open, model: model).frame(width: isNarrow ? 200 : 260)
      Look.dividerSubtle.frame(width: 1)
      beside().frame(minWidth: 0, maxWidth: .infinity, minHeight: 0, maxHeight: .infinity, alignment: .topLeading)
    }
    .frame(minHeight: 0, maxHeight: .infinity)
  }
}

/// The ways to grade the quiz, and what can be done to all of it (web/Bar.tsx).
private struct QuizBar: View {
  let page: Rules.QuizPage
  let model: QuizModel

  var body: some View {
    ViewThatFits(in: .horizontal) {
      HStack(spacing: Look.space4) {
        views
        Spacer(minLength: 0)
        HStack(spacing: Look.space2) { acts }
      }
      VStack(alignment: .leading, spacing: Look.space2) {
        views
        Wrapping(across: Look.space2, down: Look.space2) { acts }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    .padding(.horizontal, Look.space5)
    .padding(.vertical, Look.space2)
  }

  private var views: some View {
    Picker(
      Labels.gradeThis,
      selection: Binding {
        page.view
      } set: {
        model.open($0)
      }
    ) { ForEach(page.views, id: \.id) { Text($0.name).tag($0.id) } }
    .pickerStyle(.segmented)
    .labelsHidden()
    .fixedSize()
  }

  @ViewBuilder private var acts: some View {
    let bar = page.bar
    if !bar.waits.isEmpty {
      Menu(bar.waits, systemImage: "clock") {
        ForEach(bar.ways, id: \.id) { way in Button(way.name) { model.choose(way) } }
      }
      .fixedSize()
    }
    if !bar.did.isEmpty { QuizDone(words: bar.did) { model.undoConfirm() } }
    if !model.said.isEmpty { QuizDone(words: model.said) }
    if bar.canShowAnswers { Button(Labels.showAnswers, systemImage: "checkmark") { model.showAnswers() }.fixedSize() }
    if !bar.giveBack.isEmpty {
      Button(bar.giveBack, systemImage: "paperplane") { model.giveBack() }.fixedSize()
    }
    if !bar.update.isEmpty {
      Button(bar.update, systemImage: bar.returns ? "paperplane" : "checkmark") { model.update() }.fixedSize()
    }
    if !bar.confirm.isEmpty {
      Button(bar.confirm, systemImage: "checkmark") { model.confirm() }
        .buttonStyle(.borderedProminent).fixedSize()
    }
  }
}

/// Everyone, or every question, down the left. The up and down arrows move through them, and on a Complete/Incomplete
/// quiz C and I mark the one open (web/PickRows.tsx).
private struct QuizPicks: View {
  let page: Rules.QuizPage
  let label: String
  let open: String?
  let model: QuizModel
  @FocusState private var isIn: Bool

  var body: some View {
    ScrollViewReader { scroll in
      ScrollView {
        VStack(alignment: .leading, spacing: 0) {
          if !page.only.isEmpty { QuizOnly(words: page.only, model: model).padding(.horizontal, Look.space2) }
          ForEach(page.picks, id: \.id) { row($0) }
        }
        .padding(Look.space2)
      }
      .onChange(of: open) { _, now in if let now { scroll.scrollTo(now) } }
    }
    // The list has the keyboard, not its names: macOS gives a button none unless Keyboard Navigation is on.
    .focusable()
    .focusEffectDisabled()
    .focused($isIn)
    .onKeyPress(.downArrow) { move(1) }
    .onKeyPress(.upArrow) { move(-1) }
    .onKeyPress(characters: .init(charactersIn: "cCiI"), phases: .down) { key in
      guard key.modifiers.isDisjoint(with: [.command, .control, .option]) else { return .ignored }
      return model.mark(key.characters.lowercased() == "c") ? .handled : .ignored
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(label)
  }

  private func row(_ pick: Rules.QuizPick) -> some View {
    let isOpen = pick.id == open
    return Button {
      press(pick.id)
    } label: {
      HStack(spacing: Look.space2) {
        VStack(alignment: .leading, spacing: 0) {
          if !pick.over.isEmpty { Text(pick.over).fontWeight(.semibold) }
          Text(pick.name)
            .fontWeight(isOpen && pick.over.isEmpty ? .semibold : .regular)
            .lineLimit(pick.over.isEmpty ? 2 : 1)
        }
        Spacer(minLength: 0)
        if pick.isChip {
          QuizTag(words: pick.figure, ink: Look.link, fill: Look.activeLight)
        } else {
          Text(pick.figure).font(.system(size: Look.textSm)).monospacedDigit()
        }
      }
      .padding(.horizontal, Look.space3)
      .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
      .contentShape(.rect)
    }
    .buttonStyle(RowPress(isOn: isOpen))
    .accessibilityAddTraits(isOpen ? .isSelected : [])
    .id(pick.id)
  }

  private func press(_ id: String) {
    isIn = true
    if page.view == .question { model.open(question: id) } else { model.open(Door.StudentId(rawValue: id)) }
  }

  private func move(_ by: Int) -> KeyPress.Result {
    if page.view == .student {
      model.move(by)
      return .handled
    }
    guard let now = page.picks.firstIndex(where: { $0.id == open }), page.picks.indices.contains(now + by)
    else { return .ignored }
    press(page.picks[now + by].id)
    return .handled
  }
}

/// Over a list of only some of the class: which, and the way back to everyone (web/Only.tsx).
private struct QuizOnly: View {
  let words: String
  let model: QuizModel

  var body: some View {
    HStack {
      Text(words).fontWeight(.semibold)
      Spacer(minLength: 0)
      QuizAct(words: Labels.showAll, symbol: "arrow.uturn.backward") { model.showAll() }
    }
    .padding(.vertical, Look.space2)
  }
}

private struct RowPress: ButtonStyle {
  let isOn: Bool
  @State private var isOver = false

  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .background(
        isOn ? Look.activeLight : isOver ? Look.overlayHover : .clear, in: .rect(cornerRadius: Look.radiusSm)
      )
      .onHover { isOver = $0 }
  }
}
