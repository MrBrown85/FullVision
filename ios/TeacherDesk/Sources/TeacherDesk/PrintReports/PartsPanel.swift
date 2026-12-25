import SwiftUI
import TeacherKit
import UniformTypeIdentifiers

private typealias Labels = Rules.PrintReportsLabels

/// How the panel's sections and choices were left, until FullVision is closed, and the comments not saved.
@MainActor @Observable
final class ReportsKept {
  /// Comments changed on the pages and not saved.
  @ObservationIgnored var drafts: [ReportPlace: [Rules.CommentDraft]] = [:]
  var folded: Set<String> = [Rules.PrintReportsLabels.addPart]
  /// Parts whose choices are open.
  var opened: Set<Rules.PartKey> = []
}

/// The parts of the report: which are on, in what order, and what is chosen in each
/// (features/print-reports/web/Panel.tsx).
struct PartsPanel: View {
  let panel: Rules.PanelShown
  let model: PrintReportsModel
  /// The part whose handle has the keyboard.
  @FocusState private var onPart: Rules.PartKey?

  private var folds: ReportsKept { model.desk.reportsKept }

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: Look.space3) {
        setup
        scope
        section(Labels.onTheReport, panel.onCount) { onTheReport }
        section(Labels.feedbackPages, panel.feedbackCount) { feedback }
        section(Labels.addPart, panel.offCount) { others }
      }
      .padding(Look.space3)
    }
    .font(.system(size: Look.textBase))
    .background(Look.surface)
  }

  private var setup: some View {
    HouseMenu {
      ForEach(panel.setups, id: \.id) { one in
        Button {
          model.does("startFrom", one.id)
        } label: {
          Text(one.name)
          Text(one.about)
        }
      }
    } label: {
      Text("\(Text(Labels.setup).foregroundStyle(Look.text2)) \(Text(panel.setup).bold())")
    }
    .accessibilityLabel("\(Labels.setup) \(panel.setup)")
  }

  @ViewBuilder private var scope: some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      Text(Labels.changesApplyTo).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
      Segments(
        Labels.changesApplyTo,
        selection: Binding {
          panel.isForStudent
        } set: {
          model.does("forStudent", "\($0)")
        }
      ) {
        Text(Labels.wholeClass).tag(false)
        if !panel.studentName.isEmpty { Text(panel.studentName).tag(true) }
      }
      .labelsHidden()
    }
    if !panel.ownChanges.isEmpty {
      HStack(spacing: Look.space1) {
        Text("\(panel.ownChanges) ·")
        GoButton(Labels.useClassSetting) { model.does("useClassSetting") }
      }
      .font(.system(size: Look.textSm))
    }
  }

  @ViewBuilder private func section(
    _ name: String, _ aside: String, @ViewBuilder _ inside: () -> some View
  ) -> some View {
    let isFolded = folds.folded.contains(name)
    Button {
      if isFolded { folds.folded.remove(name) } else { folds.folded.insert(name) }
    } label: {
      HStack(spacing: Look.space2) {
        Image(systemName: "chevron.right").rotationEffect(.degrees(isFolded ? 0 : 90)).imageScale(.small)
        Text(name).font(.system(size: Look.textMd, weight: .semibold))
        Spacer()
        Text(aside).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
      }
      .contentShape(.rect)
    }
    .buttonStyle(.bare)
    .accessibilityAddTraits(.isHeader)
    .accessibilityValue(isFolded ? "collapsed" : "expanded")
    if !isFolded { inside() }
  }

  private var onTheReport: some View {
    VStack(spacing: 2) {
      ForEach(panel.on, id: \.key) { part in
        PartRow(part: part, isOn: true, isOpen: isOpen(part.key), model: model, onPart: $onPart) { goOn(after: part) }
          .modifier(MovedPart(part: part, model: model))
      }
    }
  }

  /// A part switched off leaves the keyboard on the next, or on the one before the last.
  private func goOn(after part: Rules.PartShown) {
    let movable = panel.on.filter(\.canMove).map(\.key)
    guard let at = movable.firstIndex(of: part.key), movable.count > 1 else { return }
    onPart = movable[at + 1 < movable.count ? at + 1 : at - 1]
  }

  private func isOpen(_ key: Rules.PartKey) -> Binding<Bool> {
    Binding {
      folds.opened.contains(key)
    } set: {
      if $0 { folds.opened.insert(key) } else { folds.opened.remove(key) }
    }
  }

  private var feedback: some View {
    ForEach(panel.feedback, id: \.key) { card in
      HStack {
        Button(card.name) { model.does("findPart", "feedback") }.buttonStyle(.bare).help(PrintWords.showTip)
        Spacer()
        OnOff(name: card.name, isOn: card.isOn) { model.does("turnFeedback", card.key.rawValue, "\($0)") }
      }
      .padding(.vertical, 2)
      .onHover { model.does("lightPart", $0 ? "feedback" : "") }
    }
  }

  @ViewBuilder private var others: some View {
    if panel.off.isEmpty { Text(PrintWords.allOn).foregroundStyle(Look.text2) }
    ForEach(panel.off, id: \.group) { group in
      PartTitle(group.group, size: Look.textSm, level: .h3).foregroundStyle(Look.text2)
      ForEach(group.parts, id: \.key) {
        PartRow(part: $0, isOn: false, isOpen: .constant(false), model: model, onPart: $onPart)
      }
    }
  }
}

private struct OnOff: View {
  let name: String
  let isOn: Bool
  let turn: (Bool) -> Void

  var body: some View {
    Toggle(name, isOn: Binding(get: { isOn }, set: turn)).labelsHidden().toggleStyle(.houseSwitch).controlSize(.mini)
  }
}

/// Takes a part let go on this one.
private struct MovedPart: ViewModifier {
  let part: Rules.PartShown
  let model: PrintReportsModel
  @State private var isOver = false

  func body(content: Content) -> some View {
    content
      .overlay(alignment: .top) { if isOver { Look.active.frame(height: 2) } }
      .dropDestination(for: String.self) { dropped, _ in
        dropped.first.map { model.move($0, onto: part.key) } ?? false
      } isTargeted: {
        isOver = $0 && part.canMove
      }
  }
}

/// One part: its handle, its name with what is different about it, its switch, and its choices.
private struct PartRow: View {
  let part: Rules.PartShown
  let isOn: Bool
  @Binding var isOpen: Bool
  let model: PrintReportsModel
  let onPart: FocusState<Rules.PartKey?>.Binding
  /// It is being switched off.
  var goes: () -> Void = {}

  private var key: String { part.key.rawValue }
  private var opens: Bool { !part.options.isEmpty || part.lines != nil || part.canChoose || !part.editWords.isEmpty }

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      HStack(alignment: .firstTextBaseline, spacing: Look.space2) {
        handle
        VStack(alignment: .leading, spacing: 1) {
          Button(action: press) {
            HStack(spacing: Look.space1) {
              Text(part.name).fontWeight(isOn ? .semibold : .regular).multilineTextAlignment(.leading)
              if isOn, opens {
                Image(systemName: "chevron.down").imageScale(.small).rotationEffect(.degrees(isOpen ? 180 : 0))
              }
            }
            .contentShape(.rect)
          }
          .buttonStyle(.bare)
          .help(!isOn ? PrintWords.addTip : opens ? "" : PrintWords.showTip)
          note
        }
        Spacer(minLength: 0)
        if !part.changedFor.isEmpty {
          Circle().fill(Look.active).frame(width: 8, height: 8).help(part.changedFor)
            .accessibilityLabel(part.changedFor)
        }
        if part.canTurn {
          OnOff(name: part.name, isOn: isOn) { isTurnedOn in
            if !isTurnedOn { goes() }
            model.does("turnPart", key, "\(isTurnedOn)")
          }
        }
      }
      if isOn, opens, isOpen { PartOptions(part: part, model: model).padding(.leading, 26) }
    }
    .padding(.vertical, 3)
    .onHover { model.does("lightPart", $0 ? key : "") }
  }

  @ViewBuilder private var handle: some View {
    if part.canMove {
      Image(systemName: "line.3.horizontal")
        .foregroundStyle(Look.text3)
        .frame(width: 18, height: 18)
        .contentShape(.rect)
        .pointerStyle(.grabIdle)
        .draggable(key)
        .focusable()
        .focused(onPart, equals: part.key)
        .onKeyPress(.upArrow) { step("-1") }
        .onKeyPress(.downArrow) { step("1") }
        .help(PrintWords.dragTip)
        .accessibilityElement()
        .accessibilityLabel(part.name)
        .accessibilityHint(PrintWords.dragTip)
        .accessibilityAdjustableAction { _ = step($0 == .increment ? "1" : "-1") }
    } else {
      Color.clear.frame(width: 18, height: 1)
    }
  }

  private func step(_ by: String) -> KeyPress.Result {
    model.does("stepPart", key, by)
    return .handled
  }

  private func press() {
    if !isOn {
      model.does("turnPart", key, "true")
    } else if opens {
      isOpen.toggle()
    } else {
      model.does("findPart", key)
    }
  }

  @ViewBuilder private var note: some View {
    Group {
      if !part.without.isEmpty {
        HStack(spacing: Look.space1) {
          Text("\(part.without) ·").foregroundStyle(Look.noticeText)
          GoButton(Labels.writeThem) { model.does("writeThem") }
        }
      } else if !part.note.isEmpty {
        Text(part.note).foregroundStyle(Look.text2).fixedSize(horizontal: false, vertical: true)
      }
    }
    .font(.system(size: Look.textXs))
  }
}

/// The choices of one part, under its name. Each is the class's.
private struct PartOptions: View {
  let part: Rules.PartShown
  let model: PrintReportsModel

  private var key: String { part.key.rawValue }

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      let switches = part.options.filter { $0.kind == .switch }
      if !switches.isEmpty {
        Wrapping(across: 6, down: 6) {
          ForEach(switches, id: \.key) { option in
            Toggle(
              option.name,
              isOn: Binding {
                option.value == "true"
              } set: {
                model.does("turnOption", key, option.key, "\($0)")
              }
            )
            .toggleStyle(.housePress)
          }
        }
      }
      ForEach(part.options.filter { $0.kind != .switch }, id: \.key, content: option)
      if let lines = part.lines { stepper(lines) }
      if part.canChoose { GoButton("\(Labels.chooseAssessments)…") { model.does("chooseWork") } }
      if !part.editWords.isEmpty { GoButton(part.editWords) { model.does("editWords", key) } }
    }
    .font(.system(size: Look.textSm))
    .controlSize(.small)
    .padding(.bottom, Look.space2)
  }

  @ViewBuilder private func option(_ option: Rules.OptionShown) -> some View {
    if option.kind == .choice {
      VStack(alignment: .leading, spacing: 2) {
        Text(option.name).foregroundStyle(Look.text2)
        HousePicker(
          option.name,
          selection: Binding {
            option.value
          } set: {
            model.does("chooseOption", key, option.key, $0)
          }
        ) { ForEach(option.choices, id: \.id) { Text($0.name).tag($0.id) } }
        .labelsHidden()
      }
    } else {
      TypedOption(option: option) { model.does("typeOption", key, option.key, $0) }.id(option.value)
    }
  }

  private func stepper(_ lines: Rules.LinesShown) -> some View {
    HStack(spacing: Look.space2) {
      Text(lines.name)
      HouseStepper(name: "\(lines.name): \(Int(lines.now))", isLeast: lines.now <= lines.least) {
        if lines.now < lines.most { model.does("setLines", key, "\(Int(lines.now + 1))") }
      } less: {
        model.does("setLines", key, "\(Int(max(lines.least, lines.now - 1)))")
      } middle: {
        Text("\(Int(lines.now))").frame(width: 40)
      }
    }
  }
}

/// Words or a day, saved on leaving the box.
private struct TypedOption: View {
  let option: Rules.OptionShown
  let save: (String) -> Void
  @State private var text: String
  @FocusState private var hasKeyboard: Bool

  private static let day = Date.ISO8601FormatStyle(timeZone: .current).year().month().day()

  init(option: Rules.OptionShown, save: @escaping (String) -> Void) {
    (self.option, self.save) = (option, save)
    _text = State(initialValue: option.value)
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      Text(option.name).foregroundStyle(Look.text2).accessibilityHidden(true)
      if option.kind == .day {
        HStack {
          Toggle(
            option.name,
            isOn: Binding {
              !option.value.isEmpty
            } set: {
              save($0 ? Date.now.formatted(Self.day) : "")
            }
          )
          .labelsHidden()
          .toggleStyle(.houseTick)
          if let day = try? Self.day.parse(option.value) {
            DatePicker(
              option.name, selection: Binding(get: { day }, set: { save($0.formatted(Self.day)) }),
              displayedComponents: .date
            )
            .labelsHidden()
          }
        }
      } else {
        TextField(option.name, text: $text, axis: option.kind == .longWords ? .vertical : .horizontal)
          .labelsHidden()
          .lineLimit(option.kind == .longWords ? 4...10 : 1...1)
          .textFieldStyle(.house)
          .focused($hasKeyboard)
          .onSubmit { if option.kind != .longWords { end() } }
          .onChange(of: hasKeyboard) { was, now in if was, !now { end() } }
          .onDisappear(perform: end)
      }
    }
  }

  private func end() { if text != option.value { save(text) } }
}
