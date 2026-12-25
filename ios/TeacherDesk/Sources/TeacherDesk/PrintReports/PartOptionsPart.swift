import SwiftUI
import TeacherKit

private typealias Labels = Rules.PrintReportsLabels

/// The choices of one part, under its name. Each is the class's.
struct PartOptions: View {
  let part: Rules.PartShown
  let model: PrintReportsModel

  private var key: String { part.key.rawValue }

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      let switches = part.options.filter { $0.kind == .switch }
      if !switches.isEmpty {
        Wrapping(across: 5, down: 5) {
          ForEach(switches, id: \.key) { option in
            Toggle(
              option.name,
              isOn: Binding {
                option.value == "true"
              } set: {
                model.does("turnOption", key, option.key, "\($0)")
              }
            )
            .toggleStyle(OptionChip())
          }
        }
      }
      ForEach(part.options.filter { $0.kind != .switch }, id: \.key, content: option)
      if let lines = part.lines { stepper(lines) }
      if part.canChoose { more("\(Labels.chooseAssessments)…") { model.does("chooseWork") } }
      if !part.editWords.isEmpty { more(part.editWords) { model.does("editWords", key) } }
    }
    .font(.system(size: Look.textXs))
    .controlSize(.small)
    .padding(.top, 2)
    .padding([.horizontal, .bottom], 10)
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  private func more(_ name: String, _ press: @escaping () -> Void) -> some View {
    GoButton(name, press).font(.system(size: Look.textSm))
  }

  @ViewBuilder private func option(_ option: Rules.OptionShown) -> some View {
    if option.kind == .choice {
      // Beside its name, or under it where the panel has no room for both.
      ViewThatFits(in: .horizontal) {
        HStack(spacing: Look.space1) {
          name(option.name)
          Spacer(minLength: 0)
          choices(of: option)
        }
        VStack(alignment: .leading, spacing: Look.space1) {
          name(option.name)
          choices(of: option)
        }
      }
    } else {
      TypedOption(option: option) { model.does("typeOption", key, option.key, $0) }.id(option.value)
    }
  }

  private func name(_ name: String) -> some View { Text(name).foregroundStyle(Look.text2) }

  private func choices(of option: Rules.OptionShown) -> some View {
    Segments(
      option.name,
      selection: Binding {
        option.value
      } set: {
        model.does("chooseOption", key, option.key, $0)
      }, wraps: true
    ) { ForEach(option.choices, id: \.id) { Text($0.name).tag($0.id) } }
    .labelsHidden()
    .controlSize(.mini)
  }

  private func stepper(_ lines: Rules.LinesShown) -> some View {
    HStack(spacing: Look.space1) {
      name(lines.name)
      Spacer(minLength: 0)
      HStack(spacing: 0) {
        step("−", Labels.fewerLines, to: lines.now - 1, of: lines)
        Text("\(Int(lines.now))").monospacedDigit()
        step("+", Labels.moreLines, to: lines.now + 1, of: lines)
      }
      .background(Look.segTrack, in: .rect(cornerRadius: 6))
      .accessibilityElement(children: .contain)
      .accessibilityLabel(lines.name)
    }
  }

  private func step(_ sign: String, _ name: String, to count: Double, of lines: Rules.LinesShown) -> some View {
    let isOff = count < lines.least || count > lines.most
    return Button {
      model.does("setLines", key, "\(Int(count))")
    } label: {
      Text(sign).frame(width: 24, height: 24)
    }
    .buttonStyle(.bare)
    .accessibilityLabel(name)
    .disabled(isOff)
    .opacity(isOff ? 0.35 : 1)
  }
}

/// A choice that is on or off, as a chip.
private struct OptionChip: ToggleStyle {
  func makeBody(configuration: Configuration) -> some View {
    let isOn = configuration.isOn
    Button {
      configuration.isOn.toggle()
    } label: {
      configuration.label
        .fontWeight(isOn ? .semibold : .regular)
        .foregroundStyle(isOn ? Look.link : Look.text2)
        .frame(minHeight: 18)
        .padding(.horizontal, 10)
        .padding(.vertical, 4)
        .background(isOn ? Look.activeLight : .clear, in: .capsule)
        .background(Look.surface, in: .capsule)
        .overlay { Capsule().strokeBorder(isOn ? Look.active : Look.border) }
    }
    .buttonStyle(.bare)
    .accessibilityAddTraits(isOn ? [.isToggle, .isSelected] : .isToggle)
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
