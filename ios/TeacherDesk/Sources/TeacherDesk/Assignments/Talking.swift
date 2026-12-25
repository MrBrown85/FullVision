import SwiftUI
import TeacherKit

/// A save that stops to ask (data-api/talk.ts). The work waits in the app's engine: this shows each question it comes to,
/// gives it the answer, and passes on what it says was done.
@MainActor @Observable
final class Talking {
  /// The question to answer now.
  struct Asked: Identifiable {
    let id = UUID()
    let talk: String
    let ask: Door.TalkAsk
  }

  let desk: Desk
  var asked: Asked?
  @ObservationIgnored var tell: @MainActor (Rules.WorkTold) -> Void = { _ in }

  init(_ desk: Desk) { self.desk = desk }

  /// Follows it to its end, and answers with how it ended.
  @discardableResult
  func follow(_ start: @MainActor (Rules) async throws -> String) async -> String {
    guard let talk = try? await start(desk.door.rules) else { return "" }
    while let step = try? await desk.door.talkStep(talk) {
      if let told = step.told {
        tell(Rules.WorkTold.of(words: told.words, lasts: 10_000, change: told.change, isReturn: false))
      }
      if let ask = step.ask { asked = Asked(talk: talk, ask: ask) }
      if let end = step.end {
        desk.heard(of: "a talk", isKept: end != "failed")
        return end
      }
    }
    return ""
  }

  func answer(_ asked: Asked, _ answer: Door.TalkAnswer) {
    self.asked = nil
    Task { try? await desk.door.talkAnswered(asked.talk, answer: answer) }
  }
}

extension View {
  /// Puts what `talking` asks over the page.
  func talks(_ talking: Talking) -> some View {
    sheet(item: Bindable(talking).asked) { TalkSheet(asked: $0, talking: talking).interactiveDismissDisabled() }
  }
}

/// One question: its words, its parts to tick or pick in, and its buttons.
private struct TalkSheet: View {
  let asked: Talking.Asked
  let talking: Talking
  @State private var on: Set<String>
  @State private var picked: [String: String]
  /// Yes was pressed while something still had to be picked.
  @State private var isStopped = false

  init(asked: Talking.Asked, talking: Talking) {
    (self.asked, self.talking) = (asked, talking)
    let parts = asked.ask.parts
    let ticks = parts.filter { $0.isOn == true }.map(\.id) + parts.flatMap(\.ticks).filter(\.isOn).map(\.id)
    _on = State(initialValue: Set(ticks))
    _picked = State(
      initialValue: Dictionary(parts.compactMap { part in part.pick.map { (part.id, $0.chosen) } }) { $1 })
  }

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space4) {
      Text(asked.ask.title).font(.system(size: Look.textLg, weight: .bold)).accessibilityAddTraits(.isHeader)
      if !asked.ask.message.isEmpty { Text(asked.ask.message).fixedSize(horizontal: false, vertical: true) }
      if !asked.ask.parts.isEmpty {
        ScrollView {
          VStack(alignment: .leading, spacing: Look.space4) { ForEach(asked.ask.parts, content: part) }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .frame(maxHeight: 360)
        .fixedSize(horizontal: false, vertical: true)
      }
      HStack(spacing: Look.space2) {
        Spacer(minLength: 0)
        ForEach(asked.ask.buttons, content: button)
      }
    }
    .padding(Look.space5)
    .frame(width: 480)
  }

  private func part(_ part: Door.TalkPart) -> some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      if part.isOn == nil { Text(part.name).bold() } else { tick(part.id, part.name).bold().disabled(part.isOff) }
      ForEach(part.lines, id: \.self) { Text("• \($0)") }
      ForEach(part.ticks) { tick($0.id, $0.name) }
      if let pick = part.pick { picker(pick, part.id) }
      ForEach(part.notes, id: \.self) { Text($0).font(.callout).foregroundStyle(Look.text2) }
    }
    .fixedSize(horizontal: false, vertical: true)
  }

  private func tick(_ id: String, _ name: String) -> some View {
    Toggle(
      name,
      isOn: Binding {
        on.contains(id)
      } set: {
        if $0 { on.insert(id) } else { on.remove(id) }
      }
    )
    .toggleStyle(.houseTick)
  }

  @ViewBuilder private func picker(_ pick: Door.TalkPick, _ id: String) -> some View {
    HousePicker(
      pick.label,
      selection: Binding {
        picked[id] ?? ""
      } set: {
        picked[id] = $0
      }
    ) { ForEach(pick.choices) { Text($0.name).tag($0.id) } }
    if !pick.needed.isEmpty, (picked[id] ?? "").isEmpty {
      Text(pick.needed).font(.callout).foregroundStyle(isStopped ? Look.danger : Look.text2)
    }
  }

  private var isWaiting: Bool {
    asked.ask.parts.contains { $0.pick?.needed.isEmpty == false && (picked[$0.id] ?? "").isEmpty }
  }

  @ViewBuilder private func button(_ button: Door.TalkButton) -> some View {
    let press = {
      guard button.look == .cancel || !isWaiting else { return isStopped = true }
      talking.answer(asked, Door.TalkAnswer(button: button.id, on: Array(on), picked: picked))
    }
    switch button.look {
    case .cancel: Button(button.name, role: .cancel, action: press).keyboardShortcut(.cancelAction)
    case .main: Button(button.name, action: press).keyboardShortcut(.defaultAction)
    case .danger: Button(button.name, role: .destructive, action: press)
    case .plain: Button(button.name, action: press)
    }
  }
}
