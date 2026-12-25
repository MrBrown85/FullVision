import SwiftUI
import TeacherKit

private typealias Labels = Rules.ClassSettingsReflectLabels

/// New Reflection: a title, then question cards, one open at a time. The rest look as students will see them
/// (features/class-settings/web/Builder.tsx).
struct BuilderView: View {
  @Bindable var model: BuilderModel
  @State private var isPreviewing = false
  @FocusState private var focus: BuilderModel.Box?
  /// Hears ⌘Z outside a box, which has its own.
  @State private var keys: Any?
  @Environment(\.accessibilityReduceMotion) private var isStill

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      SettingsCard(title: model.draft.id.isEmpty ? Labels.newReflection : Labels.editReflection) {
        Button(Labels.previewAs) { isPreviewing = true }
      } inside: {
        head("title", Labels.title, \.title, model.now?.most.title) { focus = BuilderModel.Box(key: "", name: "about") }
          .font(.system(size: Look.textLg, weight: .semibold))
        problem(model.now?.title)
        head("about", Labels.description, \.about, model.now?.most.about) {
          if let first = model.draft.cards.first { model.open(first.key) }
        }
      }
      ForEach(Array(model.draft.cards.enumerated()), id: \.element.key) { at, card in
        VStack(spacing: 0) {
          AddBetween(model: model, at: at)
          BuilderCard(model: model, card: card, at: at, focus: $focus)
        }
        .transition(.opacity)
      }
      DropGap(model: model)
      Wrapping(across: 6, down: 6) {
        Text(Labels.addAQuestion).fontWeight(.medium).frame(height: 26)
        ForEach(model.now?.kinds ?? []) { kind in
          Button(kind.name) { Task { await model.press(.add, model.draft.cards.count, kind: kind.id) } }
        }
      }
      problem(model.now?.questions)
      foot
    }
    .animation(isStill ? nil : .easeOut(duration: 0.2), value: model.draft.cards.map(\.key))
    .reads(model.asked) { try await model.read() }
    .onChange(of: model.goTo) {
      if let box = model.goTo { (focus, model.goTo) = (box, nil) }
    }
    .onAppear { if model.draft.title.isEmpty { focus = BuilderModel.Box(key: "", name: "title") } }
    .onAppear {
      keys = NSEvent.addLocalMonitorForEvents(matching: .keyDown) { [weak model] event in
        // A box being typed in keeps ⌥↑ and ⌥↓ to itself, so they are heard before it is.
        if event.modifierFlags.intersection([.command, .shift, .option, .control]) == .option,
          let key = event.specialKey, [.upArrow, .downArrow].contains(key), model?.moveOpen(key == .upArrow) == true
        {
          return nil
        }
        let isUndo =
          event.charactersIgnoringModifiers == "z"
          && event.modifierFlags.intersection([.command, .shift, .option, .control]) == .command
        guard isUndo, !(event.window?.firstResponder is NSTextView), model?.undo() == true else { return event }
        return nil
      }
    }
    .onDisappear {
      if let keys { NSEvent.removeMonitor(keys) }
      keys = nil
    }
    .sheet(isPresented: $isPreviewing) { BuilderPreview(model: model) }
  }

  @ViewBuilder private func problem(_ words: String?) -> some View {
    if let words, !words.isEmpty { Text(words).font(.system(size: Look.textSm)).foregroundStyle(Look.danger) }
  }

  private func head(
    _ box: String, _ name: String, _ of: WritableKeyPath<Rules.ReflectDraft, String>, _ most: Double?,
    onEnter: @escaping () -> Void
  ) -> some View {
    TextField(name, text: $model.draft[dynamicMember: of].cut(to: most), prompt: Text(name))
      .labelsHidden()
      .textFieldStyle(.roundedBorder)
      .focused($focus, equals: BuilderModel.Box(key: "", name: box))
      .onSubmit(onEnter)
  }

  @ViewBuilder private var foot: some View {
    HStack(spacing: Look.space3) {
      Text(Labels.closesOptional).fontWeight(.medium)
      DayBox(name: Labels.closes, day: model.draft.closes, canClear: true) { model.draft.closes = $0 }
      problem(model.now?.closes)
      Spacer(minLength: 0)
      Button(Rules.ClassSettingsLabels.cancel) { Task { await model.cancel() } }
      if model.draft.wasOn {
        Button(Labels.save) { save(true) }.buttonStyle(.borderedProminent)
      } else {
        Button(Labels.saveOff) { save(false) }
        Button(Labels.saveOn) { save(true) }.buttonStyle(.borderedProminent)
      }
    }
    .disabled(model.isSaving)
    if model.isTried, model.now?.canSave == false { Notice { Text(Labels.fixProblems) } }
    if model.hasFailed { Notice { Text(Labels.notSaved) } }
    if model.draft.hasAnswers { Hint(Labels.answersStay) }
    Hint(Labels.otherClass)
  }

  private func save(_ isOn: Bool) { Task { await model.save(on: isOn) } }
}

extension Binding where Value == String {
  /// No longer than it may be.
  func cut(to most: Double?) -> Binding<String> {
    Binding {
      wrappedValue
    } set: {
      let next = String($0.prefix(most.map { Int($0) } ?? .max))
      if next != wrappedValue { wrappedValue = next }
    }
  }
}

/// The place after the last card, for one dragged there.
private struct DropGap: View {
  let model: BuilderModel

  var body: some View {
    Color.clear.frame(height: Look.space2).frame(maxWidth: .infinity).contentShape(.rect)
      .dropDestination(for: String.self) { keys, _ in model.drop(keys, before: model.draft.cards.count) }
  }
}

/// Between two questions, for the pointer: one of the kind above it, or a heading. The keyboard adds one from ⋯.
private struct AddBetween: View {
  let model: BuilderModel
  let at: Int
  @State private var isOver = false

  var body: some View {
    HStack(spacing: Look.space3) {
      Spacer(minLength: 0)
      Button("+ \(Labels.addAQuestion)") { Task { await model.press(.add, at) } }
      Button("+ \(Labels.addAHeading)") { Task { await model.press(.add, at, kind: .section) } }
      Spacer(minLength: 0)
    }
    .buttonStyle(.link)
    .font(.system(size: Look.textSm))
    .frame(height: isOver ? 36 : 14)
    .opacity(isOver ? 1 : 0)
    .contentShape(.rect)
    .onHover { isOver = $0 }
    .animation(.timingCurve(0.2, 0.7, 0.2, 1, duration: Look.durationFast), value: isOver)
    .accessibilityHidden(true)
  }
}

extension BuilderModel {
  /// The open card goes up or down one. False when none is open.
  func moveOpen(_ isUp: Bool) -> Bool {
    guard let at = draft.cards.firstIndex(where: { $0.key == draft.open }) else { return false }
    Task { await press(isUp ? .up : .down, at) }
    return true
  }

  func drop(_ keys: [String], before at: Int) -> Bool {
    guard let from = draft.cards.firstIndex(where: { $0.key == keys.first }) else { return false }
    Task { await press(.drop, from, to: at) }
    return true
  }
}

/// The draft as students would see it. Nothing is sent.
private struct BuilderPreview: View {
  let model: BuilderModel
  @State private var questions: [Door.ReflectQuestion] = []
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space4) {
      HStack {
        Text(model.draft.title.isEmpty ? Labels.previewAs : model.draft.title)
          .font(.system(size: Look.textXl, weight: .bold))
        Spacer(minLength: 0)
        Button(Rules.ClassSettingsPageLabels.close) { dismiss() }.keyboardShortcut(.cancelAction)
      }
      ScrollView {
        VStack(alignment: .leading, spacing: Look.space4) {
          if !model.draft.about.isEmpty { Text(model.draft.about) }
          QuestionList(questions: questions.map(QuestionLook.init))
        }
      }
    }
    .padding(Look.space5)
    .frame(width: 520, height: 640)
    .task { questions = (try? await model.desk.door.rules.previewedQuestions(model.draft)) ?? [] }
  }
}
