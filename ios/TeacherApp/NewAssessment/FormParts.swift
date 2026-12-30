import FullVisionKit
import SwiftUI
import TeacherKit

/// A box of the form. What is typed shows at once and goes to the form behind it; what the form makes of it comes back
/// once nobody is typing here.
struct FormBox: View {
  let form: NewForm
  let label: String
  let saved: String
  /// It grows by lines. One line otherwise.
  var lines: ClosedRange<Int>?
  var submit: () -> Void = {}
  let type: (String) -> Void
  @State private var typed = ""
  /// What the form was last told, or said.
  @State private var told = ""
  /// Goes up once the form has answered all that was typed here.
  @State private var answered = 0
  @FocusState private var isIn: Bool

  var body: some View {
    TextField(label, text: $typed, axis: lines == nil ? .horizontal : .vertical)
      .lineLimit(lines ?? 1...1)
      .focused($isIn)
      .onSubmit(submit)
      .onChange(of: typed) { tell() }
      .onChange(of: saved, initial: true) { heard() }
      .onChange(of: answered) { heard() }
      .onChange(of: isIn) {
        guard !isIn else { return }
        Task {
          await form.settled()
          answered += 1
        }
      }
  }

  private func tell() {
    guard typed != told else { return }
    told = typed
    type(typed)
  }

  private func heard() {
    if !isIn { (told, typed) = (saved, saved) }
  }
}

/// What stopped the save, or else what helps, under a part of the form.
struct FormNote: View {
  var problem = ""
  var hint = ""

  var body: some View {
    if !problem.isEmpty {
      Text(problem).foregroundStyle(Color.missing).fontWeight(.medium)
    } else if !hint.isEmpty {
      Text(hint).foregroundStyle(Color.ink2)
    }
  }
}

extension Date {
  /// The day it is where the phone is, as a save keeps one: 2026-12-26.
  func asDay(in zone: TimeZone = .current) -> String {
    formatted(Date.ISO8601FormatStyle(timeZone: zone).year().month().day())
  }
}

/// A day, as the form keeps it: 2026-12-26, or '' for none.
struct FormDay: View {
  let label: String
  let day: String
  var canClear = false
  /// The day it starts on when one is added. '' for today.
  var starts = ""
  let choose: (String) -> Void

  static let style = Date.ISO8601FormatStyle(timeZone: .current).year().month().day()

  var body: some View {
    HStack {
      if let date = try? Date(day, strategy: Self.style) {
        DatePicker(
          label,
          selection: Binding {
            date
          } set: {
            choose($0.formatted(Self.style))
          }, displayedComponents: .date)
        if canClear {
          Button("Clear \(label)", systemImage: "xmark.circle.fill") { choose("") }
            .labelStyle(.iconOnly).foregroundStyle(Color.ink2).buttonStyle(.borderless)
        }
      } else {
        Text(label)
        Spacer()
        Button("Add") { choose(starts.isEmpty ? Date.now.formatted(Self.style) : starts) }
          .buttonStyle(.borderless)
      }
    }
  }
}

/// A line to tap that is on or off, with its tick at the end.
struct TickRow<Label: View>: View {
  let isOn: Bool
  let tap: () -> Void
  @ViewBuilder let label: Label

  var body: some View {
    Button(action: tap) {
      HStack {
        label.foregroundStyle(Color.ink).multilineTextAlignment(.leading)
        Spacer()
        if isOn { Image(systemName: "checkmark").fontWeight(.semibold).foregroundStyle(Color.action) }
      }
      .contentShape(.rect)
    }
    .accessibilityAddTraits(isOn ? .isSelected : [])
  }
}

extension NewForm {
  /// A switch of the form's.
  func isOn(_ isOn: Bool, _ does: Rules.FormDoes) -> Binding<Bool> {
    Binding {
      isOn
    } set: {
      self.did(does, $0)
    }
  }

  /// One of a list of the form's.
  func chosen(_ now: String, _ does: Rules.FormDoes) -> Binding<String> {
    Binding {
      now
    } set: {
      self.did(does, $0)
    }
  }
}

/// A line that opens a list, with what is chosen there. With nothing chosen, its name alone, which VoiceOver reads.
struct ChosenLine: View {
  let name: String
  let chosen: String

  init(_ name: String, _ chosen: String) { (self.name, self.chosen) = (name, chosen) }

  var body: some View {
    if chosen.isEmpty { Text(name) } else { LabeledContent(name, value: chosen) }
  }
}
