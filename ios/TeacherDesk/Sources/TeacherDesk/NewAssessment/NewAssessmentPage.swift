import SwiftUI
import TeacherKit

private typealias Labels = Rules.NewAssessmentLabels

/// The form that makes an assessment, or changes one, in the place of the page it was opened from
/// (features/new-assessment/web/NewAssessment.tsx).
struct NewAssessmentPage: View {
  @Bindable var model: NewAssessmentModel
  @Environment(Desk.self) private var desk

  static let classes = "classes"
  /// As wide as the form is, however wide the window.
  private static let widest: CGFloat = 1160

  var body: some View {
    let shown = model.shown
    VStack(spacing: 0) {
      if shown.isFilledIn || (shown.isAllowed && shown.readiness == .ready) {
        ScrollViewReader { scroll in
          ScrollView {
            VStack(alignment: .leading, spacing: Look.space4) {
              head(shown)
              FormDetails(model: model)
              FormScoring(model: model)
              FormCompetencies(model: model)
              if shown.hasQuiz { FormCard { QuizMakerPart(form: model) }.environment(\.formTurns, model.quiz.turns) }
              if let work = shown.work { FormStudentWork(work: work, model: model) }
            }
            .padding(.horizontal, Look.space4)
            .padding(.top, Look.space5)
            .padding(.bottom, Look.space8)
            .frame(maxWidth: Self.widest)
            .frame(maxWidth: .infinity)
          }
          .onAppear { if model.isAtClasses { scroll.scrollTo(Self.classes, anchor: .center) } }
          .task(id: shown.hasQuiz) {
            guard shown.hasQuiz, model.isNewQuiz else { return }
            try? await Task.sleep(for: .milliseconds(100))  // once the form has its parts
            scroll.scrollTo(QuizMakerPart.id, anchor: .top)
          }
        }
      } else {
        notReady.frame(maxHeight: .infinity)
      }
      foot
    }
    .font(.system(size: Look.textMd))
    .foregroundStyle(Look.text)
    .background(Look.bg)
    .task { await model.look() }
    .task(id: desk.version) { model.settle() }
    .onChange(of: shown.isFilledIn, initial: true) { desk.keepUnsaved(Self.typed, isKept: $1) }
    .onChange(of: model.isDone) { if model.isDone { desk.closeForm(model) } }
    .asks(shown.discardTitle, isPresented: $model.isAskingDiscard) {
      Button(Labels.discard, role: .destructive) { model.discard() }
      Button(Labels.keepEditing, role: .cancel) { model.next = nil }
    } message: {
      Text(shown.discardWords)
    }
    .box(item: $model.window) { window in FormWindow(window: window, model: model) }
    .modifier(HearsUndo())
    .environment(\.formTurns, model.turns)
    .talks(model.talking)
    .spoken(shown.gone.isEmpty ? nil : shown.gone)
    .spoken(shown.stopWords.isEmpty ? nil : shown.stopWords)
  }

  /// What is typed here is not saved, for what asks before the app is left (Frame/LeavingTyped.swift).
  static let typed = "assessment-form"

  private func head(_ shown: Rules.FormShown) -> some View {
    HStack(alignment: .firstTextBaseline, spacing: Look.space3) {
      Text(model.formName)
        .font(.system(size: Look.textXl, weight: .semibold)).accessibilityAddTraits(.isHeader)
      Group {
        Text(shown.className)
        if !shown.note.isEmpty { Text(shown.note) }
      }
      .font(.system(size: Look.textBase)).foregroundStyle(Look.text2).lineLimit(1)
      Spacer(minLength: 0)
      if !shown.isEdit { Button(Labels.startPast) { model.window = .past } }
    }
  }

  @ViewBuilder private var notReady: some View {
    let shown = model.shown
    if !shown.isAllowed {
      NothingToShow(title: Labels.notAllowed)
    } else if shown.readiness == .failed {
      NothingToShow(title: Shared.classFailed, hint: shown.problem.isEmpty ? Shared.classFailedWhy : shown.problem) {
        Task { try? await desk.door.trySavingAgain() }
      }
    } else {
      ProgressView().frame(maxWidth: .infinity)
    }
  }

  /// Always in view, whatever is scrolled: what it counts toward, and the ways to save it.
  private var foot: some View {
    let (shown, problem) = (model.shown, model.problem(at: "form"))
    return VStack(alignment: .leading, spacing: Look.space2) {
      if !shown.gone.isEmpty { Text(shown.gone) }
      FormNote(problem: problem)
      HStack(spacing: Look.space4) {
        VStack(alignment: .leading, spacing: 0) {
          if !shown.said.isEmpty { Text(shown.said).spoken(shown.said) }
          Text("\(Text(shown.countsStrong).bold()) \(shown.countsRest)")
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        HStack(spacing: Look.space2) {
          Button(Shared.cancel, role: .cancel) { model.cancel() }.keyboardShortcut(.cancelAction)
          if shown.isEdit { editWays(shown) } else { newWays }
        }
        .fixedSize()
      }
    }
    .font(.system(size: Look.textSm))
    .fixedSize(horizontal: false, vertical: true)
    .padding(.horizontal, Look.space4)
    .padding(.vertical, 14)
    .frame(maxWidth: Self.widest)
    .frame(maxWidth: .infinity)
    .background(Look.surface)
    .overlay(alignment: .top) { Look.dividerMedium.frame(height: 1) }
  }

  // ⌘Return, as on the web: Return alone is a new line in the description.
  @ViewBuilder private var newWays: some View {
    Button(Labels.asDraft) { model.save(.draft) }.help(Labels.draftTip)
    Button(Labels.another) { model.save(.another) }.help(Labels.anotherTip).keyboardShortcut(
      .return, modifiers: [.command, .shift])
    Button(Labels.create) { model.save(.create) }.buttonStyle(.main).keyboardShortcut(.return)
  }

  @ViewBuilder private func editWays(_ shown: Rules.FormShown) -> some View {
    // The last is the one filled in: Assign, on a draft.
    if shown.isDraft {
      Button(Labels.save) { model.save(.save) }.keyboardShortcut(.return)
      Button(Labels.assign) { model.save(.assign) }.buttonStyle(.main)
    } else {
      Button(Labels.save) { model.save(.save) }.buttonStyle(.main).keyboardShortcut(.return)
    }
  }
}

/// What a save said, over whichever page is open by then.
struct SavedMessage: View {
  @Environment(Desk.self) private var desk

  var body: some View {
    let saved = desk.saved
    ZStack {
      if let told = saved.told {
        UndoMessage(words: told.words, undo: told.change == nil ? nil : { saved.takeBack() }).id(told)
      }
    }
    .spoken(saved.told?.words)
  }
}

/// What a form has been told is done in turn. This is the last of it.
@MainActor final class FormTurns { var last: Task<Void, Never>? }

extension EnvironmentValues {
  /// The turns of the form a box is in.
  @Entry var formTurns: FormTurns?
}

/// A box of the form. What is typed shows at once and goes to the form behind it; what the form makes of it comes back only
/// while no one is typing here.
struct FormText: View {
  let label: String
  let saved: String
  var prompt = ""
  /// It grows by lines. One line otherwise.
  var lines: ClosedRange<Int>?
  var most: Int?
  /// Chosen to type over each time this goes up.
  var asked = 0
  /// The keyboard goes to it as it appears: it was just added.
  var startsIn = false
  /// A name nobody has typed: chosen to type over each time the keyboard goes in.
  var isUnnamed = false
  var submit: () -> Void = {}
  let type: (String) -> Void
  @State private var typed = ""
  /// What the form was last told, or said.
  @State private var told = ""
  /// Told to the form, and not yet back from it.
  @State private var onTheWay: [String] = []
  /// How many times the form has been told, and how many of those it has answered.
  @State private var tells = 0
  @State private var answered = 0
  @State private var chosen: TextSelection?
  @FocusState private var isIn: Bool
  @Environment(\.stopHere) private var stop
  @Environment(\.formTurns) private var turns

  var body: some View {
    TextField(
      label, text: heardAtOnce, selection: $chosen, prompt: Text(prompt).foregroundStyle(Look.text3),
      axis: lines == nil ? .horizontal : .vertical
    )
    .lineLimit(lines ?? 1...1)
    .fixedSize(horizontal: false, vertical: lines != nil)
    .focused($isIn)
    .onSubmit(submit)
    .onChange(of: typed) { typed = fitted(typed) }
    .onChange(of: saved, initial: true) { heard() }
    .onChange(of: answered) { caughtUp() }
    .onChange(of: isIn) { _, now in
      if !now, typed != saved { tell(fitted(typed)) }
      if now, isUnnamed { Task { await chooseAll() } }
    }
    .onAppear { if startsIn { Task { isIn = true } } }
    .onChange(of: stop.map(ObjectIdentifier.init)) { if let stop, stop.take() { isIn = true } }
    .onChange(of: asked) { _, now in
      guard now > 0 else { return }
      (told, typed) = (saved, saved)
      isIn = false
      Task { isIn = true }  // A box given the keyboard has its words selected.
    }
  }

  /// Each letter is told as it comes. SwiftUI leaves out changes it sees too many of at once, and with them the last letters
  /// of a word typed while the app was busy: the box had them and the form didn't.
  private var heardAtOnce: Binding<String> {
    Binding {
      typed
    } set: { now in
      typed = now
      if fitted(now) != told { tell(fitted(now)) }
    }
  }

  private func fitted(_ words: String) -> String { most.map { String(words.prefix($0)) } ?? words }

  /// Each change is told, one that goes back to what the form has not yet said it left too.
  private func tell(_ now: String) {
    told = now
    if onTheWay.last != now { onTheWay.append(now) }
    type(now)
    let mine = tells + 1
    tells = mine
    guard let turn = turns?.last else { return }
    Task {
      await turn.value
      answered = max(answered, mine)  // Those waiting for one turn may go on in any order.
    }
  }

  /// The form has answered everything typed here. An answer it gave too quickly to be seen is waited for no longer: the
  /// same words put here by something else would have been taken for it, and left out of the box.
  private func caughtUp() {
    guard answered == tells else { return }
    onTheWay = []
    if !isIn { (told, typed) = (saved, saved) }
  }

  /// What was typed here, back from the form after the box has been emptied again, doesn't go back in it. Nor does it while
  /// something newer is on its way back: a box left and come back to by then kept the older words, and told them again.
  /// The same words told twice come back twice, with others between, so only the first of them is taken off.
  private func heard() {
    if let mine = onTheWay.firstIndex(of: saved) {
      onTheWay.removeSubrange(...mine)
      if isIn || !onTheWay.isEmpty { return }
    }
    if !isIn || typed.isEmpty { (told, typed) = (saved, saved) }
  }

  /// Once the click that came in is over: it puts the caret where it was.
  private func chooseAll() async {
    while NSEvent.pressedMouseButtons != 0 { try? await Task.sleep(for: .milliseconds(20)) }
    if isIn, typed == saved { chosen = TextSelection(range: typed.startIndex..<typed.endIndex) }
  }
}
