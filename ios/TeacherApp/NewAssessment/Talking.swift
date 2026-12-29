import FullVisionKit
import SwiftUI
import TeacherKit

/// A save that stops to ask (data-api/talk.ts). The work waits in the engine: this shows each question it comes to and
/// gives it the answer.
@MainActor @Observable
final class Talking {
  struct Asked: Identifiable {
    let id = UUID()
    let talk: String
    let ask: Door.TalkAsk
  }

  let teacher: Teacher
  var asked: Asked?

  init(_ teacher: Teacher) { self.teacher = teacher }

  /// Follows it to its end, and answers with how it ended.
  @discardableResult
  func follow(_ start: @MainActor (Rules) async throws -> String) async -> String {
    let door = Door(teacher.engine)
    guard let talk = try? await start(door.rules) else { return "" }
    while let step = try? await door.talkStep(talk) {
      if let ask = step.ask { asked = Asked(talk: talk, ask: ask) }
      if let end = step.end { return end }
    }
    return ""
  }

  func answer(_ asked: Asked, _ answer: Door.TalkAnswer) {
    self.asked = nil
    Task { try? await Door(teacher.engine).talkAnswered(asked.talk, answer: answer) }
  }
}

/// One question: its words, its parts to tick or pick in, and its buttons.
struct TalkSheet: View {
  let asked: Talking.Asked
  let talking: Talking
  @State private var on: Set<String>
  @State private var picked: [String: String]

  init(asked: Talking.Asked, talking: Talking) {
    (self.asked, self.talking) = (asked, talking)
    let parts = asked.ask.parts
    let ticks = parts.filter { $0.isOn == true }.map(\.id) + parts.flatMap(\.ticks).filter(\.isOn).map(\.id)
    _on = State(initialValue: Set(ticks))
    _picked = State(
      initialValue: Dictionary(parts.compactMap { part in part.pick.map { (part.id, $0.chosen) } }) { $1 })
  }

  var body: some View {
    Form {
      Section {
        Text(asked.ask.title).font(.title3.bold()).accessibilityAddTraits(.isHeader)
        if !asked.ask.message.isEmpty { Text(asked.ask.message) }
      }
      ForEach(asked.ask.parts, content: part)
      Section { ForEach(asked.ask.buttons, content: button) }
    }
    .halfSheet()
    .interactiveDismissDisabled()
  }

  private func part(_ part: Door.TalkPart) -> some View {
    Section {
      if part.isOn == nil { Text(part.name).bold() } else { tick(part.id, part.name).disabled(part.isOff) }
      ForEach(part.lines, id: \.self) { Text($0) }
      ForEach(part.ticks) { tick($0.id, $0.name) }
      if let pick = part.pick {
        Picker(
          pick.label,
          selection: Binding {
            picked[part.id] ?? ""
          } set: {
            picked[part.id] = $0
          }
        ) { ForEach(pick.choices) { Text($0.name).tag($0.id) } }
      }
    } footer: {
      let needed = part.pick.map { (picked[part.id] ?? "").isEmpty ? $0.needed : "" } ?? ""
      Text((part.notes + [needed]).filter { !$0.isEmpty }.joined(separator: "\n")).foregroundStyle(Color.ink2)
    }
  }

  private func tick(_ id: String, _ name: String) -> some View {
    Toggle(
      name,
      isOn: Binding {
        on.contains(id)
      } set: {
        if $0 { on.insert(id) } else { on.remove(id) }
      })
  }

  private var isWaiting: Bool {
    asked.ask.parts.contains { $0.pick?.needed.isEmpty == false && (picked[$0.id] ?? "").isEmpty }
  }

  private func button(_ button: Door.TalkButton) -> some View {
    Button(button.name, role: button.look == .danger ? .destructive : nil) {
      talking.answer(asked, Door.TalkAnswer(button: button.id, on: Array(on), picked: picked))
    }
    .fontWeight(button.look == .main ? .semibold : .regular)
    .frame(maxWidth: .infinity)
    .disabled(button.look != .cancel && isWaiting)
  }
}
