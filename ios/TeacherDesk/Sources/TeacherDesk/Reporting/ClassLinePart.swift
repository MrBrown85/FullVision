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
        if !line.change.isEmpty { Button(line.change) { isEditing = true }.buttonStyle(.grey) }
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
  /// As it was when the box opened, however the line changes under it.
  @State private var was: String
  @FocusState private var hasKeyboard: Bool

  init(label: String, text: String, save: @escaping (String) -> Void, close: @escaping () -> Void) {
    (self.label, self.save, self.close) = (label, save, close)
    _was = State(initialValue: text)
    _text = State(initialValue: text)
  }

  var body: some View {
    HStack(spacing: Look.space2) {
      TextField(label, text: $text).labelsHidden().textFieldStyle(.house).focused($hasKeyboard).onSubmit(end)
      Button(Shared.cancel, action: close)
      Button(Labels.saveForClass, action: end).buttonStyle(.main)
    }
    .padding(.vertical, 6)
    .onExitCommand(perform: close)
    .onAppear { hasKeyboard = true }
  }

  /// With nothing changed it only closes: a newer line may have come from another device.
  private func end() {
    if text != was { save(text) }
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
  /// The line of the menu with the keyboard.
  @FocusState private var on: String?
  @FocusState private var isOnButton: Bool

  var body: some View {
    Button("\(menu.name) ▾") { isOpen = true }
      .focused($isOnButton)
      .buttonStyle(.grey)
      .help(menu.tip)
      .popover(isPresented: $isOpen, arrowEdge: .bottom) {
        ScrollView { choices.padding(Look.space2) }
          .frame(width: 440)
          .frame(maxHeight: 440)
          .fixedSize(horizontal: false, vertical: true)
          .onAppear { on = rows.first }
          .onKeyPress(keys: [.upArrow, .downArrow, .home, .end], action: move)
          .onDisappear { (isWriting, isOnButton) = (false, true) }
      }
  }

  /// Every line, in the order drawn: the ones to pick, then the ones to tick, which start with "tick ".
  private var rows: [String] {
    let ticked = menu.choices.filter(\.isOn).map(\.id)
    return (ticked.isEmpty ? [] : ticked + ["none"]) + menu.choices.map { "tick \($0.id)" }
  }

  /// The arrows go round, and Home and End go to the ends.
  private func move(_ press: KeyPress) -> KeyPress.Result {
    guard !isWriting, !rows.isEmpty else { return .ignored }
    let at = on.flatMap(rows.firstIndex) ?? -1
    let to =
      switch press.key {
      case .home: 0
      case .end: rows.count - 1
      case .upArrow: at <= 0 ? rows.count - 1 : at - 1
      default: (at + 1) % rows.count
      }
    on = rows[to]
    return .handled
  }

  private var choices: some View {
    VStack(alignment: .leading, spacing: 0) {
      let ticked = menu.choices.filter(\.isOn)
      if !ticked.isEmpty {
        head(menu.useFor)
        ForEach(ticked, id: \.id) { pick($0.id, $0.text, $0.about, isUsed: $0.isUsed) }
        pick("none", Labels.leaveOut, menu.onlyFor, isUsed: menu.isLeftOut)
        Look.dividerSubtle.frame(height: 1).padding(.horizontal, Look.space2).padding(.vertical, 6)
      }
      head(menu.head)
      ForEach(menu.choices, id: \.id) { choice in
        Toggle(
          choice.text,
          isOn: Binding {
            choice.isOn
          } set: { isOn in
            model.does { try await $0.lineTicked($1, kind: kind, line: choice.id, isOn: isOn) }
          }
        )
        .toggleStyle(.houseTick)
        .focusable()
        .focused($on, equals: "tick \(choice.id)")
        .onKeyPress(keys: [.space, .return]) { _ in
          model.does { try await $0.lineTicked($1, kind: kind, line: choice.id, isOn: !choice.isOn) }
          return .handled
        }
        .fixedSize(horizontal: false, vertical: true)
        .modifier(MenuRow())
      }
      if isWriting {
        LineEditor(label: menu.label, text: "") { text in
          model.does { try await $0.lineAdded($1, kind: kind, text: text) }
        } close: {
          isWriting = false
        }
      } else {
        GoButton(Labels.writeOwn) { isWriting = true }.padding(.horizontal, Look.space2).padding(.vertical, 7)
      }
    }
    .font(.system(size: Look.textBase))
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  private func head(_ words: String) -> some View {
    PartTitle(words, size: Look.textXs, level: .h3)
      .foregroundStyle(Look.text2)
      .padding(.horizontal, Look.space2)
      .padding(.top, 6)
      .padding(.bottom, Look.space1)
  }

  private func pick(_ id: String, _ text: String, _ about: String, isUsed: Bool) -> some View {
    let choose = {
      model.does { try await $0.linePicked($1, kind: kind, line: id) }
      isOpen = false
    }
    return Button(action: choose) {
      HStack(alignment: .firstTextBaseline, spacing: Look.space2) {
        Image(systemName: "checkmark")
          .font(.system(size: Look.textXs, weight: .bold))
          .foregroundStyle(Look.link)
          .frame(width: 14)
          .opacity(isUsed ? 1 : 0)
          .accessibilityHidden(true)
        VStack(alignment: .leading, spacing: 1) {
          Text(text)
          if !about.isEmpty { Text(about).font(.system(size: Look.textXs)).foregroundStyle(Look.text2) }
        }
        .fixedSize(horizontal: false, vertical: true)
        Spacer(minLength: 0)
      }
      .modifier(MenuRow(isUsed: isUsed))
    }
    .buttonStyle(.bare)
    .focusable()
    .focused($on, equals: id)
    .onKeyPress(keys: [.space, .return]) { _ in
      choose()
      return .handled
    }
    .accessibilityAddTraits(isUsed ? .isSelected : [])
  }
}

/// A row of the menu, tinted under the pointer. The one in use is blue.
private struct MenuRow: ViewModifier {
  var isUsed = false
  @State private var isOver = false

  func body(content: Content) -> some View {
    content
      .padding(.horizontal, Look.space2)
      .padding(.vertical, 7)
      .frame(maxWidth: .infinity, alignment: .leading)
      .background(
        isUsed ? Look.activeLight : isOver ? Look.overlayHover : .clear, in: .rect(cornerRadius: Look.radiusSm)
      )
      .contentShape(.rect)
      .onHover { isOver = $0 }
  }
}
