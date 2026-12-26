import AppKit
import SwiftUI
import TeacherKit

private typealias Labels = Rules.ReportingLabels

/// The sentences under one fact, each able to pass the next.
struct SentenceList: View {
  let lines: [Rules.LineDrawn]
  let id: String
  /// The lists that a sentence alone in its own can pass whole. '' for none.
  let group: String
  let writing: Rules.WritingShown
  let model: WriteCommentsModel
  /// Opens the class's line, which is changed for every student.
  var onClassLine: (() -> Void)?

  var body: some View {
    ForEach(lines, id: \.key) { line in
      SentenceLine(line: line, writing: writing, model: model, onClassLine: onClassLine)
        .modifier(Dragged(line: line, list: id, group: group, drag: model.visit.drag))
        .transition(
          .asymmetric(
            insertion: .modifier(active: Unrolled(share: 0), identity: Unrolled(share: 1)), removal: .identity))
    }
  }
}

/// A new sentence opens downward.
private struct Unrolled: ViewModifier {
  let share: CGFloat

  func body(content: Content) -> some View {
    content.mask(alignment: .top) { Rectangle().scaleEffect(y: share, anchor: .top).padding(share < 1 ? 0 : -40) }
  }
}

/// One sentence of the comment, in its box (features/reporting/web/SentenceLine.tsx).
private struct SentenceLine: View {
  enum Open { case ways, edit, own }

  let line: Rules.LineDrawn
  let writing: Rules.WritingShown
  let model: WriteCommentsModel
  let onClassLine: (() -> Void)?
  @State private var open: Open?
  @FocusState private var hasKeyboard: Bool

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: 9)
    let isLit = model.visit.lit == line.key
    VStack(alignment: .leading, spacing: Look.space1) {
      HStack(alignment: .firstTextBaseline, spacing: Look.space2) {
        if line.up != nil || line.down != nil { SentenceGrip(line: line, model: model) }
        words
        marks
        buttons
      }
      if open == .ways, let place = model.place {
        OtherWays(line: line, place: place, model: model) { open = nil }
      }
      if open == .own, let place = model.place {
        OwnBox(place: place, start: .comment(line.at), model: model) { open = nil }
      }
      if let change = line.change { ChangeCard(drawn: change, isApproved: writing.isApproved, model: model) }
      if line.hasOldPronouns { oldPronouns }
    }
    .padding(.leading, Look.space3)
    .padding(.trailing, 6)
    .padding(.vertical, 5)
    .background(line.change == nil ? Look.activeLight : Look.noticeBg, in: shape)
    .overlay {
      shape.stroke(line.isAdded ? Look.score3 : Look.activeFill.opacity(isLit ? 0.45 : 0), lineWidth: 2)
        .allowsHitTesting(false)
        .animation(Look.easeOut(Look.durationMicro), value: isLit)
        .animation(Look.easeOut(Look.durationMicro), value: line.isAdded)
    }
    .padding(.bottom, 6)
    .onHover(perform: light)
  }

  /// In its box and in the comment, while the pointer or the keyboard is on it.
  private func light(_ isOn: Bool) {
    if isOn { model.visit.lit = line.key } else if model.visit.lit == line.key { model.visit.lit = "" }
  }

  @ViewBuilder private var words: some View {
    if open == .edit {
      EditSentence(text: line.text) { typed in
        open = nil
        if let typed { model.does { try await $0.sentenceChanged($1, at: line.at, typed: typed) } }
      }
    } else {
      Button {
        if line.isClassLine, let onClassLine { onClassLine() } else { open = .edit }
      } label: {
        Text(line.text)
          .font(.system(size: Look.textMd))
          .lineSpacing(3)
          .multilineTextAlignment(.leading)
          .fixedSize(horizontal: false, vertical: true)
          .frame(maxWidth: .infinity, alignment: .leading)
          .contentShape(.rect)
      }
      .buttonStyle(.bare)
      .focused($hasKeyboard)
      .onChange(of: hasKeyboard) { light(hasKeyboard) }
      .pointerStyle(.horizontalText)
      .help(line.isClassLine ? Labels.changeForClass : Labels.clickToEdit)
    }
  }

  @ViewBuilder private var marks: some View {
    if line.isYours { WordChip(Labels.yours, .own) }
    if line.isInLastReport { WordChip(Labels.inLastReport, .warn, tip: Labels.inLastReportTip) }
    if line.isInMyBank { WordChip(Labels.inMyBank, .own, tip: Labels.inMyBankTip) }
  }

  private var buttons: some View {
    HStack(spacing: Look.space2) {
      if line.isEarlier {
        Button(Labels.keepSentence) { model.does { try await $0.sentenceKept($1, at: line.at) } }
          .help(Labels.keepSentenceTip)
      }
      if line.isYours, !line.isInMyBank {
        Button(Labels.addToMyBank) { open = open == .own ? nil : .own }.help(Labels.addToMyBankTip)
      }
      if line.hasOtherWays { Button(Labels.otherWays) { open = open == .ways ? nil : .ways } }
      Button(Labels.takeOut, systemImage: "xmark") {
        model.press { try await $0.sentenceRemoved($1, at: line.at) }
      }
      .labelStyle(.iconOnly)
      .buttonStyle(.greySquare)
      .help(Labels.takeOut)
    }
    .buttonStyle(.grey)
    .fixedSize()
  }

  private var oldPronouns: some View {
    HStack(spacing: Look.space1) {
      Text("\(Labels.pronounsChanged) ·").help(Labels.pronounsChangedTip)
      Button(Labels.dismiss) { model.does { try await $0.pronounsDismissed($1, at: line.at) } }
        .buttonStyle(.bare)
        .fontWeight(.semibold)
    }
    .font(.system(size: Look.textXs))
    .foregroundStyle(Look.score2Text)
  }
}

/// Return, or leaving it, keeps the change. Escape puts the sentence back.
private struct EditSentence: View {
  @State var text: String
  /// As it was when the box opened, however the sentence changes under it.
  @State private var was: String
  /// Nil for Escape, and for words left as they were: newer ones may have come from another device.
  let done: (String?) -> Void
  @State private var isOver = false
  @FocusState private var hasKeyboard: Bool

  init(text: String, done: @escaping (String?) -> Void) {
    _text = State(initialValue: text)
    _was = State(initialValue: text)
    self.done = done
  }

  var body: some View {
    TextField(Labels.editSentence, text: $text, axis: .vertical)
      .labelsHidden()
      .textFieldStyle(.plain)
      .font(.system(size: Look.textMd))
      .padding(.horizontal, Look.space2)
      .padding(.vertical, 3)
      .background(Look.surface, in: .rect(cornerRadius: 6))
      .overlay { RoundedRectangle(cornerRadius: 6).stroke(Look.activeFill, lineWidth: 2) }
      .focused($hasKeyboard)
      .onSubmit { end(text) }
      .onExitCommand { end(nil) }
      .onChange(of: hasKeyboard) { was, now in if was, !now { end(text) } }
      .onDisappear { end(text) }
      .onAppear { hasKeyboard = true }
  }

  private func end(_ typed: String?) {
    guard !isOver else { return }
    isOver = true
    done(typed == was ? nil : typed)
  }
}

/// More of the bank's sentences for the same fact, each with how many classmates have it.
private struct OtherWays: View {
  let line: Rules.LineDrawn
  let place: Rules.CommentPlace
  let model: WriteCommentsModel
  let close: () -> Void
  @State private var ways: [Rules.WayDrawn]?

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      if let ways {
        ForEach(ways, id: \.id) { way in
          Look.dividerSubtle.frame(height: 1)
          HStack(spacing: Look.space2) {
            Text(way.text).fixedSize(horizontal: false, vertical: true)
            Spacer(minLength: 0)
            if way.uses > 0 { WordChip("\(Int(way.uses))", tip: way.usedIn) }
            Button(Labels.useIt) {
              model.does { try await $0.wayTaken($1, at: line.at, id: way.id) }
              close()
            }
            .buttonStyle(.grey)
          }
          .padding(.vertical, 6)
        }
        if ways.isEmpty { Text(Labels.noOtherWay).padding(.vertical, 6) }
      }
    }
    .font(.system(size: Look.textMd))
    .padding(.leading, Look.space3)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.otherWaysLabel)
    .task(id: line.text) { ways = try? await model.rules.readWays(place, at: line.at) }
  }
}

// MARK: Moving a sentence

/// The sentence being dragged, and how far the others have made way for it (features/reporting/web/drag.ts).
@MainActor @Observable
final class SentenceDrag {
  static let space = "sentences"
  /// How a sentence goes to a new place (features/reporting/web/useGlide.ts).
  static let glide = Animation.timingCurve(0.2, 0.8, 0.2, 1, duration: 0.2)
  struct Place {
    let at: Double
    let list: String
    let group: String
    var frame: CGRect
  }

  /// What the dragged one can pass: another sentence, or a list of them.
  private struct Stop {
    let keys: [String]
    let middle: CGFloat
    let first: Double
    let last: Double
  }

  private(set) var key = ""
  private(set) var by: CGFloat = 0
  private(set) var moved: [String: CGFloat] = [:]
  @ObservationIgnored var places: [String: Place] = [:]
  @ObservationIgnored private var escape: Any?

  /// The others of its list, or, alone in its own, the lists beside it, each whole.
  private var stops: [Stop] {
    guard let own = places[key] else { return [] }
    let mine = places.filter { $0.value.list == own.list && $0.value.group == own.group }
    let isAlone = mine.count < 2
    let beside =
      isAlone
      ? Dictionary(
        grouping: places.filter { !own.group.isEmpty && $0.value.group == own.group && $0.value.list != own.list }
      ) {
        $0.value.list
      }.values.map { Array($0) } : mine.filter { $0.key != key }.map { [$0] }
    return beside.map { held in
      let frame = held.dropFirst().reduce(held[0].value.frame) { $0.union($1.value.frame) }
      let ats = held.map(\.value.at)
      return Stop(keys: held.map(\.key), middle: frame.midY, first: ats.min() ?? 0, last: ats.max() ?? 0)
    }.sorted { $0.middle < $1.middle }
  }

  func move(_ key: String, by: CGFloat) {
    if self.key != key {
      self.key = key
      escape = NSEvent.addLocalMonitorForEvents(matching: .keyDown) { [weak self] event in
        guard event.keyCode == 53 else { return event }
        MainActor.assumeIsolated { self?.stop() }
        return nil
      }
    }
    self.by = by
    guard let own = places[key] else { return }
    let (start, now, tall) = (own.frame.midY, own.frame.midY + by, own.frame.height)
    var made: [String: CGFloat] = [:]
    for stop in stops {
      let shift = stop.middle > start && now > stop.middle ? -tall : stop.middle < start && now < stop.middle ? tall : 0
      for each in stop.keys where shift != 0 { made[each] = shift }
    }
    if moved != made { moved = made }
  }

  /// Let go: the place of the last sentence it passed. Nil when it passed none, or Escape was pressed.
  func drop() -> Double? {
    defer { stop() }
    guard let own = places[key] else { return nil }
    let (start, now) = (own.frame.midY, own.frame.midY + by)
    let down = stops.last { $0.middle > start && now > $0.middle }
    let up = stops.first { $0.middle < start && now < $0.middle }
    return down?.last ?? up?.first
  }

  func stop() {
    (key, by, moved) = ("", 0, [:])
    if let escape { NSEvent.removeMonitor(escape) }
    escape = nil
  }
}

/// Says where a sentence is, and moves it while one is dragged.
private struct Dragged: ViewModifier {
  let line: Rules.LineDrawn
  let list: String
  let group: String
  let drag: SentenceDrag
  @Environment(\.accessibilityReduceMotion) private var isStill

  func body(content: Content) -> some View {
    let isLifted = drag.key == line.key
    content
      .onGeometryChange(for: CGRect.self) {
        $0.frame(in: .named(SentenceDrag.space))
      } action: {
        // Not while one is dragged: they are where they were.
        if drag.key.isEmpty { drag.places[line.key] = .init(at: line.at, list: list, group: group, frame: $0) }
      }
      .onChange(of: line.at) { _, at in
        if let was = drag.places[line.key] {
          drag.places[line.key] = .init(at: at, list: list, group: group, frame: was.frame)
        }
      }
      .onDisappear { drag.places[line.key] = nil }
      .offset(y: isLifted ? drag.by : drag.moved[line.key] ?? 0)
      .shadow(color: .black.opacity(isLifted ? 0.2 : 0), radius: 12, y: 6)
      .zIndex(isLifted ? 1 : 0)
      .animation(isLifted || isStill ? nil : SentenceDrag.glide, value: drag.moved[line.key])
  }
}

/// Drags a sentence within its list, or moves it with the arrow keys.
private struct SentenceGrip: View {
  let line: Rules.LineDrawn
  let model: WriteCommentsModel

  var body: some View {
    let drag = model.visit.drag
    // Six dots, five apart.
    Canvas { drawn, size in
      for dot in 0..<6 {
        let at = CGPoint(x: size.width / 2 - 2.5 + 5 * CGFloat(dot % 2), y: size.height / 2 - 5 + 5 * CGFloat(dot / 2))
        drawn.fill(
          Path(ellipseIn: CGRect(x: at.x - 1.4, y: at.y - 1.4, width: 2.8, height: 2.8)), with: .color(Look.text3))
      }
    }
    .frame(width: 20, height: 28)
    .contentShape(.rect)
    .pointerStyle(drag.key == line.key ? .grabActive : .grabIdle)
    .gesture(
      DragGesture(minimumDistance: 3, coordinateSpace: .named(SentenceDrag.space))
        .onChanged { drag.move(line.key, by: $0.translation.height) }
        .onEnded { _ in if let to = drag.drop() { move(to) } }
    )
    .focusable()
    .onKeyPress(.upArrow) { step(line.up) }
    .onKeyPress(.downArrow) { step(line.down) }
    .help(Labels.moveTip)
    .accessibilityElement()
    .accessibilityLabel(Labels.move)
    .accessibilityAddTraits(.isButton)
    .accessibilityAdjustableAction { _ = step($0 == .increment ? line.down : line.up) }
  }

  private func step(_ to: Double?) -> KeyPress.Result {
    if let to { move(to) }
    return .handled
  }

  private func move(_ to: Double) { model.press { try await $0.sentenceMoved($1, at: line.at, to: to) } }
}
