import SwiftUI
import TeacherKit

private typealias Labels = Rules.ReportingLabels

/// One of the class's lines (features/reporting/web/ClassLineFact.tsx).
struct ClassLineRow: View {
  let fact: Rules.FactDrawn
  let line: Rules.ClassLineDrawn
  let model: WriteCommentsModel
  @Binding var isEditing: Bool

  var body: some View {
    Look.dividerSubtle.frame(height: 1)
    HStack(spacing: 10) {
      FactName(name: fact.name, quote: isTyping ? "" : fact.quote)
      if !isTyping {
        if line.canSay {
          TintedButton(Labels.sayThis) { model.does { try await $0.lineSaid($1, kind: line.kind) } }
        }
        if !line.change.isEmpty { Button(line.change) { isEditing = true }.controlSize(.small) }
      }
      if let menu = line.menu {
        ClassLineMenu(kind: line.kind == .support ? .support : .language, menu: menu, model: model, isOpen: $isEditing)
      }
    }
    .padding(.vertical, 3)
    .frame(minHeight: 34)
    if isTyping {
      if !line.shared.isEmpty {
        Text("\(Text(Labels.sharedStep).bold()) \(line.shared) \(Text(line.sharedBy).foregroundStyle(Look.text2))")
          .font(.system(size: Look.textSm))
      }
      LineEditor(label: line.label, text: fact.quote) { text in
        model.does { try await $0.lineSaved($1, isLate: line.kind == .late, text: text) }
      } close: {
        isEditing = false
      }
    }
  }

  /// Its box is open. A support line or language goal has its menu open instead, and keeps its words in view.
  private var isTyping: Bool { isEditing && !line.change.isEmpty }
}

/// A line of the class's, to type. Return saves it, and Escape closes it as it was.
private struct LineEditor: View {
  let label: String
  @State var text: String
  let save: (String) -> Void
  let close: () -> Void
  @FocusState private var hasKeyboard: Bool

  init(label: String, text: String, save: @escaping (String) -> Void, close: @escaping () -> Void) {
    (self.label, self.save, self.close) = (label, save, close)
    _text = State(initialValue: text)
  }

  var body: some View {
    HStack(spacing: Look.space2) {
      TextField(label, text: $text).labelsHidden().textFieldStyle(.roundedBorder).focused($hasKeyboard).onSubmit(end)
      Button(Shared.cancel, action: close)
      Button(Labels.saveForClass, action: end).buttonStyle(.borderedProminent)
    }
    .padding(.vertical, 6)
    .onExitCommand(perform: close)
    .onAppear { hasKeyboard = true }
  }

  private func end() {
    save(text)
    close()
  }
}

/// The lines of a kind: which one this student's comment has, and the ones ticked for the class
/// (features/reporting/web/LineMenu.tsx).
private struct ClassLineMenu: View {
  let kind: Door.LineKind
  let menu: Rules.LineMenuDrawn
  let model: WriteCommentsModel
  @Binding var isOpen: Bool
  @State private var isWriting = false

  var body: some View {
    Button("\(menu.name) ▾") { isOpen = true }
      .controlSize(.small)
      .help(menu.tip)
      .popover(isPresented: $isOpen, arrowEdge: .bottom) {
        ScrollView { choices.padding(Look.space3) }
          .frame(width: 440)
          .frame(maxHeight: 440)
          .fixedSize(horizontal: false, vertical: true)
          .onDisappear { isWriting = false }
      }
  }

  private var choices: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      let ticked = menu.choices.filter(\.isOn)
      if !ticked.isEmpty {
        PartTitle(menu.useFor, size: Look.textSm, level: .h3)
        ForEach(ticked, id: \.id) { pick($0.id, $0.text, $0.about, isUsed: $0.isUsed) }
        pick("none", Labels.leaveOut, menu.onlyFor, isUsed: menu.isLeftOut)
        Divider()
      }
      PartTitle(menu.head, size: Look.textSm, level: .h3)
      ForEach(menu.choices, id: \.id) { choice in
        Toggle(
          choice.text,
          isOn: Binding {
            choice.isOn
          } set: { isOn in
            model.does { try await $0.lineTicked($1, kind: kind, line: choice.id, isOn: isOn) }
          }
        )
        .toggleStyle(.checkbox)
        .fixedSize(horizontal: false, vertical: true)
      }
      if isWriting {
        LineEditor(label: menu.label, text: "") { text in
          model.does { try await $0.lineAdded($1, kind: kind, text: text) }
        } close: {
          isWriting = false
        }
      } else {
        GoButton(Labels.writeOwn) { isWriting = true }
      }
    }
    .font(.system(size: Look.textBase))
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  private func pick(_ id: String, _ text: String, _ about: String, isUsed: Bool) -> some View {
    Button {
      model.does { try await $0.linePicked($1, kind: kind, line: id) }
      isOpen = false
    } label: {
      HStack(alignment: .firstTextBaseline, spacing: Look.space2) {
        Image(systemName: "checkmark").opacity(isUsed ? 1 : 0).accessibilityHidden(true)
        VStack(alignment: .leading, spacing: 1) {
          Text(text)
          if !about.isEmpty { Text(about).font(.system(size: Look.textXs)).foregroundStyle(Look.text2) }
        }
        .fixedSize(horizontal: false, vertical: true)
        Spacer(minLength: 0)
      }
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .accessibilityAddTraits(isUsed ? .isSelected : [])
  }
}
