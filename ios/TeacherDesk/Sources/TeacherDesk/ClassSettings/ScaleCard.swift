import SwiftUI
import TeacherKit

private typealias Labels = Rules.ClassSettingsLabels

/// Edit, then Cancel and Save, on either card: they are one edit (features/class-settings/web/EditButtons.tsx).
struct EditButtons: View {
  let model: GradingModel
  let now: Rules.GradingNow
  /// Goes up when a locked marker is pressed: Edit shows where the lock is.
  var pointed = 0
  @State private var isLit = false
  @Environment(\.accessibilityReduceMotion) private var isStill
  @FocusState private var isOnEdit: Bool

  var body: some View {
    buttons
      // Save and Cancel leave the keyboard on Edit.
      .onChange(of: model.draft == nil) { _, isDone in if isDone { Task { toButton { isOnEdit = true } } } }
  }

  @ViewBuilder private var buttons: some View {
    if model.draft != nil {
      Button(Labels.cancel) { model.cancel() }
      Button(Labels.save) { model.save() }.buttonStyle(.main).disabled(!now.canSave)
    } else if now.canChange {
      Button(Labels.edit) { model.edit() }
        .buttonStyle(.tinted)
        .focused($isOnEdit)
        .overlay { RoundedRectangle(cornerRadius: 6).strokeBorder(isLit ? Look.active : .clear, lineWidth: 2) }
        .task(id: pointed) {
          guard pointed > 0 else { return }
          // Twice, 420 ms each (web/ScaleCard.tsx). Under Reduce Motion once, and still.
          for _ in 0..<(isStill ? 1 : 2) {
            withAnimation(isStill ? nil : .easeInOut(duration: 0.21)) { isLit = true }
            try? await Task.sleep(for: .milliseconds(isStill ? 900 : 210))
            withAnimation(isStill ? nil : .easeInOut(duration: 0.21)) { isLit = false }
            try? await Task.sleep(for: .milliseconds(isStill ? 0 : 210))
          }
        }
    }
  }
}

/// What was typed over settings another device changed first.
struct TypedOverNotice: View {
  let says: String
  let lines: [String]
  let done: String
  let onDone: () -> Void

  var body: some View {
    Notice {
      Text(says)
      if !lines.isEmpty {
        Text(Labels.whatYouTyped).bold()
        ForEach(lines, id: \.self) { Text("• \($0)") }
      }
      Button(done, action: onDone).buttonStyle(.blueWords)
    }
  }
}

/// Points and Proficiency: what each score counts as, and what a points score shows as. Locked until Edit
/// (features/class-settings/web/ScaleCard.tsx).
struct ScaleCard: View {
  let model: GradingModel
  let now: Rules.GradingNow
  let onCopy: () -> Void
  @State private var pointed = 0
  /// Wide until it is known, as it nearly always is.
  @State private var width = CGFloat.infinity
  @FocusState private var onPreset: String?

  var body: some View {
    let isEditing = model.draft != nil
    SettingsCard(title: Labels.pointsAndProficiency) {
      if !isEditing { Button(Labels.useInOthers, action: onCopy) }
      EditButtons(model: model, now: now, pointed: pointed)
    } inside: {
      if let lost = model.lost, !lost.scale.isEmpty {
        TypedOverNotice(says: Labels.scaleChanged, lines: lost.scale, done: Labels.dismiss) { model.dismiss() }
      }
      Hint(isEditing ? "\(Labels.aboutScale) \(Labels.howToMove)" : Labels.aboutScale)
      // It scrolls sideways where it doesn't fit.
      ScrollView(.horizontal) {
        ScaleRuler(model: model, ruler: now.ruler) { pointed += 1 }
          .containerRelativeFrame(.horizontal) { room, _ in max(room, 470) }
      }
      .scrollBounceBehavior(.basedOnSize, axes: .horizontal)
      .onGeometryChange(for: CGFloat.self, of: \.size.width) { width = $0 }
      if isEditing { editor }
    }
  }

  @ViewBuilder private var editor: some View {
    HStack(spacing: Look.space2) {
      if let grip = now.ruler.grips.first(where: { $0.key == model.picked }) {
        TypeBox(model: model, grip: grip).id(grip.key)
      }
      Spacer(minLength: 0)
      Hint(model.check?.effect ?? "")
    }
    .frame(minHeight: 34)
    if !model.problem.isEmpty {
      Text(model.problem).font(.system(size: Look.textSm)).foregroundStyle(Look.danger)
    }
    let isNarrow = width < 560
    let rows =
      isNarrow
      ? AnyLayout(VStackLayout(alignment: .leading, spacing: 6))
      : AnyLayout(SwiftUI.GridLayout(alignment: .topLeading, horizontalSpacing: 14, verticalSpacing: 10))
    rows {
      ForEach(now.presets) { preset in
        GridRow {
          Button(preset.name) { model.take(preset.id) }
            .onHover { isOver in model.preset = isOver ? preset.id : nil }
            .focused($onPreset, equals: "\(preset.id)")
          Hint(preset.about).frame(maxWidth: 520, alignment: .leading).padding(.top, isNarrow ? 0 : Look.space1)
        }
      }
    }
    .onChange(of: onPreset) { model.preset = now.presets.first { "\($0.id)" == onPreset }?.id }
  }
}

/// "3+ counts as 83.3%". What isn't taken stays to be fixed.
private struct TypeBox: View {
  let model: GradingModel
  let grip: Rules.RulerGrip
  @State private var typed: String?
  @FocusState private var isFocused: Bool

  var body: some View {
    HStack(spacing: Look.space1) {
      Text(grip.asks)
      TextField(
        grip.asks,
        text: Binding {
          typed ?? grip.percent.formatted(.number.precision(.fractionLength(0...1)).grouping(.never))
        } set: {
          guard isFocused else { return }
          typed = $0
          model.type(grip.key, $0)
        }
      )
      .labelsHidden()
      .textFieldStyle(.house)
      .frame(width: 84)
      .focused($isFocused)
      .onExitCommand { model.pick(nil) }
      .spoken(model.problem.isEmpty ? nil : model.problem)
      Text("%")
    }
    .onAppear { isFocused = true }
    .onChange(of: isFocused) { _, isIn in if !isIn, model.problem.isEmpty { typed = nil } }
  }
}
