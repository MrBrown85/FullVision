import SwiftUI
import TeacherKit

private typealias Labels = Rules.ClassSettingsReflectLabels

/// One question. Open, it has its boxes and settings; shut, it looks as students see it, and a press opens it
/// (features/class-settings/web/BuilderCard.tsx, CardEditor.tsx).
struct BuilderCard: View {
  @Bindable var model: BuilderModel
  let card: Rules.DraftCard
  let at: Int
  let focus: FocusState<BuilderModel.Box?>.Binding
  @State private var isOver = false

  private var line: Rules.BuilderLine? { model.now?.lines.first { $0.key == card.key } }
  private var isHeading: Bool { card.kind == .section }
  private var number: Int { Int(line?.number ?? 0) }
  private var name: String { isHeading ? "heading" : "question \(number)" }

  var body: some View {
    let isOpen = model.draft.open == card.key
    HStack(alignment: .top, spacing: Look.space2) {
      MoveGrip(name: "\(Labels.moveUp), \(Labels.moveDown): \(name)", carries: card.key) {
        press($0 < 0 ? .up : .down)
      }
      VStack(alignment: .leading, spacing: Look.space2) {
        if isOpen {
          editor
        } else {
          Button {
            model.open(card.key)
          } label: {
            QuestionView(question: QuestionLook(card), number: number, kind: line?.kind ?? "").contentShape(.rect)
          }
          .buttonStyle(.plain)
          .accessibilityLabel("Edit \(name)")
        }
        if let problem = line?.problem, !problem.isEmpty { Text(problem).foregroundStyle(Look.danger) }
      }
      tools(isOpen)
    }
    .font(.system(size: Look.textBase))
    .padding(Look.space3)
    .modifier(Paper())
    .overlay {
      if isOpen { RoundedRectangle(cornerRadius: Look.radius).strokeBorder(Look.active, lineWidth: 1.5) }
    }
    .overlay(alignment: .top) { if isOver { Rectangle().fill(Look.active).frame(height: 2) } }
    .dropDestination(for: String.self) { keys, _ in
      model.drop(keys, before: at)
    } isTargeted: {
      isOver = $0
    }
    .onKeyPress(keys: [.upArrow, .downArrow]) { key in
      guard key.modifiers.contains(.option) else { return .ignored }
      press(key.key == .upArrow ? .up : .down)
      return .handled
    }
  }

  private func press(_ act: Rules.BuilderPress, to: Int = 0, kind: Door.OwnKind? = nil) {
    Task { await model.press(act, at, to: to, kind: kind) }
  }

  /// The card in the draft, changed in place.
  private func set<Value: Equatable>(_ part: WritableKeyPath<Rules.DraftCard, Value>) -> Binding<Value> {
    Binding {
      model.draft.cards.first { $0.key == card.key }?[keyPath: part] ?? card[keyPath: part]
    } set: { value in
      guard let at = model.draft.cards.firstIndex(where: { $0.key == card.key }) else { return }
      if model.draft.cards[at][keyPath: part] != value { model.draft.cards[at][keyPath: part] = value }
    }
  }

  private func box(_ part: String, _ at: Int = 0) -> BuilderModel.Box {
    BuilderModel.Box(key: card.key, name: part, at: at)
  }

  // MARK: The boxes

  private var editor: some View {
    let most = model.now?.most
    let label = isHeading ? "Heading" : "Question \(number)"
    return VStack(alignment: .leading, spacing: Look.space2) {
      field(label, set(\.words).cut(to: most?.words), box("words")) { afterWords() }.fontWeight(.semibold)
      if card.hasSubtitle {
        field(Labels.subtitle, set(\.subtitle).cut(to: most?.subtitle), box("subtitle")) { below() }
      }
      switch card.kind {
      case .choice: list(ListSpec(\.choices, "choices", "Option", most?.choices, most?.choice, least: 2))
      case .ranking: list(ListSpec(\.choices, "choices", "Item", most?.items, most?.choice, least: 2))
      case .likert:
        HStack(alignment: .top, spacing: Look.space4) {
          list(
            ListSpec(
              \.statements, "statements", "Statement", most?.statements, most?.statement, least: 1, Labels.statements))
          list(ListSpec(\.columns, "columns", "Column", most?.columns, most?.column, least: 2, Labels.columns))
        }
      case .rating: rating(most?.end)
      default: EmptyView()
      }
      if [.text, .date, .rating].contains(card.kind) { AnswerBox(question: QuestionLook(card)) }
      if !isHeading { flags }
    }
  }

  private func field(_ name: String, _ text: Binding<String>, _ box: BuilderModel.Box, enter: @escaping () -> Void)
    -> some View
  {
    TextField(name, text: text, prompt: Text(name))
      .labelsHidden().textFieldStyle(.roundedBorder).focused(focus, equals: box).onSubmit(enter)
  }

  /// Enter goes to the next box down, then to a new question.
  private func afterWords() { if card.hasSubtitle { model.goTo = box("subtitle") } else { below() } }
  private func below() {
    switch card.kind {
    case .choice, .ranking: model.goTo = box("choices")
    case .likert: model.goTo = box("statements")
    case .rating: model.goTo = box("low")
    default: onward()
    }
  }
  private func onward() {
    let next = model.draft.cards.indices.contains(at + 1) ? model.draft.cards[at + 1] : nil
    if isHeading, let next, next.kind != .section { return model.open(next.key) }
    Task { await model.press(.add, at + 1) }
  }

  private func list(_ spec: ListSpec) -> some View {
    let items = set(spec.part)
    let (name, noun, most) = (spec.name, spec.noun, Int(spec.most ?? 20))
    return VStack(alignment: .leading, spacing: 6) {
      if !spec.title.isEmpty { Text(spec.title).fontWeight(.medium) }
      ForEach(items.wrappedValue.indices, id: \.self) { place in
        let text = Binding {
          items.wrappedValue.indices.contains(place) ? items.wrappedValue[place] : ""
        } set: {
          if items.wrappedValue.indices.contains(place) { items.wrappedValue[place] = $0 }
        }
        HStack(spacing: Look.space1) {
          field("\(noun) \(place + 1)", text.cut(to: spec.letters), box(name, place)) {
            enter(items, spec, place)
          }
          Button("Remove \(noun.lowercased()) \(place + 1)", systemImage: "xmark") {
            items.wrappedValue.remove(at: place)
          }
          .labelStyle(.iconOnly).buttonStyle(.borderless)
        }
      }
      if card.kind == .choice { other }
      if items.wrappedValue.count < most {
        Button("+ Add \(noun)") {
          items.wrappedValue.append("")
          model.goTo = box(name, items.wrappedValue.count - 1)
        }
        .buttonStyle(.link)
      } else {
        Hint("Up to \(most) \(noun.lowercased())s.")
      }
    }
    .frame(maxWidth: 420, alignment: .leading)
  }

  /// Enter in a list: the next line, or a new one after the last. The last, left empty, goes.
  private func enter(_ items: Binding<[String]>, _ spec: ListSpec, _ place: Int) {
    let (name, most) = (spec.name, Int(spec.most ?? 20))
    let isLast = place == items.wrappedValue.count - 1
    let isEmpty = items.wrappedValue[place].trimmingCharacters(in: .whitespaces).isEmpty
    if !isLast { return model.goTo = box(name, place + 1) }
    if !isEmpty {
      guard items.wrappedValue.count < most else { return }
      items.wrappedValue.append("")
      return model.goTo = box(name, place + 1)
    }
    if items.wrappedValue.count > spec.least { items.wrappedValue.removeLast() }
    if name == "statements" { model.goTo = box("columns") } else { onward() }
  }

  @ViewBuilder private var other: some View {
    if card.hasOther {
      HStack {
        Hint(Labels.otherTyped)
        Button(Labels.removeOther, systemImage: "xmark") { set(\.hasOther).wrappedValue = false }
          .labelStyle(.iconOnly).buttonStyle(.borderless)
      }
    } else {
      Button(Labels.addOther) { set(\.hasOther).wrappedValue = true }.buttonStyle(.link)
    }
  }

  private func rating(_ most: Double?) -> some View {
    HStack(spacing: Look.space2) {
      Picker(Labels.levels, selection: set(\.levels)) {
        ForEach(Array(2...10), id: \.self) { Text("\($0)").tag(Double($0)) }
      }
      .fixedSize()
      field(Labels.wordForOne, set(\.low).cut(to: most), box("low")) { model.goTo = box("high") }
      field("Word for \(Int(card.levels))", set(\.high).cut(to: most), box("high")) { onward() }
    }
  }

  private var flags: some View {
    HStack(spacing: Look.space4) {
      if card.kind == .choice {
        Toggle(
          Labels.multiple,
          isOn: Binding {
            card.isMultiple
          } set: { isOn in
            set(\.isMultiple).wrappedValue = isOn
            if isOn { set(\.isDropDown).wrappedValue = false }
          })
      }
      if card.kind == .text { Toggle(Labels.longAnswer, isOn: set(\.isLong)) }
      Toggle(Labels.required, isOn: set(\.isRequired))
    }
    .toggleStyle(.switch)
    .controlSize(.small)
  }
}

extension BuilderCard {
  /// Its kind, Copy, and ⋯.
  fileprivate func tools(_ isOpen: Bool) -> some View {
    HStack(spacing: Look.space2) {
      if isOpen {
        Picker(
          Labels.kind,
          selection: Binding {
            Door.OwnKind(rawValue: card.kind.rawValue) ?? .choice
          } set: {
            press(.kind, kind: $0)
          }
        ) { ForEach(model.now?.kinds ?? []) { Text($0.name).tag($0.id) } }
        .labelsHidden().fixedSize()
        Button(Labels.copyQuestion, systemImage: "doc.on.doc") { press(.copy) }
          .labelStyle(.iconOnly).buttonStyle(.borderless)
      }
      Menu("More options for \(name)", systemImage: "ellipsis") {
        if isHeading { headingMenu } else { questionMenu }
      }
      .labelStyle(.iconOnly).menuStyle(.borderlessButton).menuIndicator(.hidden).fixedSize()
    }
  }

  @ViewBuilder private func steps(_ up: String, _ down: String) -> some View {
    if line?.canGoUp == true { Button(up) { press(.up) } }
    if line?.canGoDown == true { Button(down) { press(.down) } }
  }

  @ViewBuilder private var headingMenu: some View {
    steps(Labels.headingUp, Labels.headingDown)
    Divider()
    Button(line?.hasQuestions == true ? Labels.keepQuestions : Labels.removeHeading, role: .destructive) {
      press(.remove)
    }
  }

  @ViewBuilder private var questionMenu: some View {
    Button(card.hasSubtitle ? Labels.removeSubtitle : Labels.addSubtitle) {
      set(\.hasSubtitle).wrappedValue.toggle()
      if !card.hasSubtitle { model.goTo = box("subtitle") }
    }
    if card.kind == .choice {
      Toggle(Labels.shuffle, isOn: set(\.isShuffled))
      Toggle(
        Labels.dropDown,
        isOn: Binding {
          card.isDropDown && !card.isMultiple
        } set: { isOn in
          set(\.isDropDown).wrappedValue = isOn
          if isOn { set(\.isMultiple).wrappedValue = false }
        })
    }
    Divider()
    Button(Labels.addBelow) { Task { await model.press(.add, at + 1) } }
    if line?.canStartHeading == true { Button(Labels.startHeading) { press(.add, kind: .section) } }
    Divider()
    steps(Labels.moveUp, Labels.moveDown)
    ForEach(line?.headings ?? [], id: \.start) { heading in
      Button("Move To: \(heading.name)") { press(.under, to: Int(heading.start)) }
    }
    Divider()
    Button(Labels.removeQuestion, role: .destructive) { press(.remove) }
  }
}

/// One of a question's lists: what a line of it is called, how many it takes and how long, and how few Enter leaves.
private struct ListSpec {
  let part: WritableKeyPath<Rules.DraftCard, [String]>
  let name, noun, title: String
  let most, letters: Double?
  let least: Int

  init(
    _ part: WritableKeyPath<Rules.DraftCard, [String]>, _ name: String, _ noun: String, _ most: Double?,
    _ letters: Double?, least: Int, _ title: String = ""
  ) {
    (self.part, self.name, self.noun, self.title) = (part, name, noun, title)
    (self.most, self.letters, self.least) = (most, letters, least)
  }
}
