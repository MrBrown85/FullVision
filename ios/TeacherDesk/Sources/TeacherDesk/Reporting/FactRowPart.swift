import SwiftUI
import TeacherKit

private typealias Labels = Rules.ReportingLabels

/// A fact with its mark, and under it what the comment says of it (features/reporting/web/FactRow.tsx).
struct FactRow: View {
  let fact: Rules.FactDrawn
  let box: Rules.BoxDrawn
  let writing: Rules.WritingShown
  let model: WriteCommentsModel
  /// Opens the box to write a sentence in.
  let write: () -> Void
  @State private var isEditingLine = false
  @State private var showsOwed = false

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      if let line = fact.classLine {
        ClassLineRow(fact: fact, line: line, model: model, isEditing: $isEditingLine)
      } else if !fact.name.isEmpty {
        Look.dividerSubtle.frame(height: 1)
        row
      }
      SentenceList(
        lines: fact.lines, id: fact.id, group: box.isGrouped ? "\(box.key)" : "", writing: writing, model: model,
        onClassLine: fact.classLine == nil ? nil : { isEditingLine = true })
      if !fact.owed.isEmpty { owed }
    }
  }

  private var row: some View {
    let isLit = fact.habit?.keys.contains(model.visit.lit) == true
    return Group {
      if let attendance = fact.attendance {
        AttendanceFields(saved: attendance, model: model) { name }
      } else {
        // On one line where it fits. Else its chips and buttons go under its name.
        ViewThatFits(in: .horizontal) {
          HStack(spacing: fact.habit == nil ? 10 : Look.space2) {
            name
            chips
            measure
            say
          }
          VStack(alignment: .trailing, spacing: Look.space1) {
            HStack(spacing: 10) {
              name
              measure
            }
            HStack(spacing: 10) {
              chips
              say
            }
          }
        }
      }
    }
    .padding(.vertical, 3)
    .frame(minHeight: 34)
    .overlay {
      if isLit { RoundedRectangle(cornerRadius: 9).stroke(Look.activeFill.opacity(0.45), lineWidth: 2) }
    }
  }

  private var name: some View {
    FactName(name: fact.name, quote: fact.quote, tip: fact.tip)
      .frame(minWidth: 120, idealWidth: 170, maxWidth: .infinity, alignment: .leading)
  }

  private var chips: some View {
    ForEach(fact.chips, id: \.text) { chip in
      WordChip(chip.text, chip.look == .said ? .own : chip.look == .up ? .up : .plain)
    }
  }

  @ViewBuilder private var measure: some View {
    if let bar = fact.bar {
      Capsule().fill(Look.controlFill)
        .overlay(alignment: .leading) { box.key.colour.frame(width: 120 * bar) }
        .frame(width: 120, height: 8)
        .clipShape(.capsule)
        .accessibilityHidden(true)
    }
    if let habit = fact.habit { HabitSlider(habit: habit, name: fact.name, model: model) }
    if !fact.value.isEmpty {
      Text(fact.value).font(.system(size: Look.textBase, weight: .bold))
        .frame(minWidth: fact.habit == nil ? 60 : 88, alignment: .trailing)
    }
    if let habit = fact.habit { habitSwitch(habit) }
  }

  /// Whether the comment names the habit.
  @ViewBuilder private func habitSwitch(_ habit: Rules.HabitDrawn) -> some View {
    let look = Toggle("", isOn: .constant(habit.isIn)).labelsHidden().toggleStyle(.houseSwitch)
    Toggle(
      "\(Labels.inTheComment): \(fact.name)",
      isOn: Binding {
        habit.isIn
      } set: { isOn in
        model.press { try await $0.habitSwitched($1, key: habit.key, isOn: isOn) }
      }
    )
    .labelsHidden()
    .toggleStyle(.houseSwitch)
    .disabled(habit.isLocked)
    // One that can't be moved yet is as clear as the rest. At nothing at all VoiceOver would lose it.
    .opacity(habit.isLocked ? 0.01 : 1)
    .overlay { if habit.isLocked { look.allowsHitTesting(false).focusable(false).accessibilityHidden(true) } }
    .help(Labels.inTheComment)
  }

  @ViewBuilder private var say: some View {
    if fact.isWanting {
      WordChip(Labels.noSentenceYet)
      Button(Labels.writeOne, action: write).buttonStyle(.grey).help(fact.writeTip)
    } else if let asked = fact.say {
      TintedButton(fact.sayName) { model.press { try await $0.factSaid($1, asked: asked) } }
    }
  }

  /// The work labelled Missing, and the work handed in late.
  @ViewBuilder private var owed: some View {
    Button(showsOwed ? Labels.hideThem : fact.seeOwed) { showsOwed.toggle() }
      .buttonStyle(.grey)
      .padding(.bottom, Look.space2)
    if showsOwed {
      ForEach(fact.owed) { piece in
        Look.dividerSubtle.frame(height: 1)
        HStack(spacing: 10) {
          Text(piece.title).fixedSize(horizontal: false, vertical: true)
          Spacer(minLength: 0)
          if !piece.isMissing { WordChip(Labels.late) }
          Button(Labels.openPiece) { model.grade(piece.id.rawValue) }.buttonStyle(.grey).help(Labels.openPieceTip)
        }
        .font(.system(size: Look.textBase))
        .padding(.leading, Look.space4)
        .padding(.vertical, Look.space1)
      }
    }
  }
}

struct FactName: View {
  let name: String
  var quote = ""
  var tip = ""

  var body: some View {
    VStack(alignment: .leading, spacing: 1) {
      Text(name).font(.system(size: Look.textMd, weight: .semibold)).help(tip)
      if !quote.isEmpty { Text(quote).font(.system(size: Look.textBase)) }
    }
    .fixedSize(horizontal: false, vertical: true)
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

/// What stands in a line of the boxes: small and grey (features/reporting/web/SentenceLine.module.css, `button`).
struct GreyButton: ButtonStyle {
  /// Its picture alone, on a square.
  var isSquare = false

  func makeBody(configuration: Configuration) -> some View {
    Face(isPressed: configuration.isPressed, isSquare: isSquare) { configuration.label }
  }

  private struct Face<Words: View>: View {
    let isPressed: Bool
    let isSquare: Bool
    @ViewBuilder let words: Words
    @State private var isOver = false

    var body: some View {
      words
        .font(.system(size: Look.textSm, weight: .semibold))
        .lineLimit(1)
        .padding(.horizontal, isSquare ? 0 : 11)
        .frame(width: isSquare ? 26 : nil, height: 26)
        .background(isOver ? Look.controlFillHover : Look.controlFill, in: .rect(cornerRadius: 7))
        .contentShape(.rect)
        .opacity(isPressed ? 0.7 : 1)
        .animation(Look.easeOut(Look.durationMicro), value: isPressed)
        .onHover { isOver = $0 }
    }
  }
}

extension ButtonStyle where Self == GreyButton {
  static var grey: GreyButton { GreyButton() }
  static var greySquare: GreyButton { GreyButton(isSquare: true) }
}

/// Say This, Name This One and Quote This.
struct TintedButton: View {
  let words: String
  let press: () -> Void

  init(_ words: String, _ press: @escaping () -> Void) { (self.words, self.press) = (words, press) }

  var body: some View {
    Button(action: press) {
      Text(words)
        .font(.system(size: Look.textSm, weight: .semibold))
        .foregroundStyle(Look.btnTintText)
        .padding(.horizontal, 11)
        .frame(height: 26)
        .background(Look.btnTint, in: .rect(cornerRadius: 7))
        .contentShape(.rect)
    }
    .buttonStyle(.bare)
    .fixedSize()
  }
}

/// One habit's rating, Rarely to Consistently (features/reporting/web/HabitSlider.tsx).
private struct HabitSlider: View {
  let habit: Rules.HabitDrawn
  let name: String
  let model: WriteCommentsModel
  @State private var dragged: Double?
  @FocusState private var hasKeyboard: Bool

  private static let stops = 4.0
  private static let width: CGFloat = 128

  var body: some View {
    let shown = dragged ?? habit.rating
    HStack(spacing: 3) {
      ForEach(0..<Int(Self.stops), id: \.self) { stop in
        RoundedRectangle(cornerRadius: 4)
          .fill(Double(stop) < shown ? Look.partHabits : Look.segTrack)
          .frame(height: 8)
      }
    }
    .frame(width: Self.width, height: 24)
    .contentShape(.rect)
    .gesture(drag)
    .focusable()
    .focused($hasKeyboard)
    .onKeyPress(phases: [.down, .repeat], action: key)
    .accessibilityElement()
    .accessibilityLabel(name)
    .accessibilityValue(habit.word)
    .accessibilityAdjustableAction { rate(min(Self.stops, max(1, habit.rating + ($0 == .increment ? 1 : -1)))) }
  }

  private func stop(at place: CGFloat) -> Double {
    max(1, min(Self.stops, (place / Self.width * Self.stops).rounded(.up)))
  }

  /// A press goes to the nearest stop, and one on the stop already chosen clears it. A drag is saved where it is let go.
  private var drag: some Gesture {
    DragGesture(minimumDistance: 0)
      .onChanged { if abs($0.translation.width) >= 4 || dragged != nil { dragged = stop(at: $0.location.x) } }
      .onEnded { ended in
        let (wasDrag, chosen) = (dragged != nil, stop(at: ended.location.x))
        dragged = nil
        hasKeyboard = true
        if chosen != habit.rating { rate(chosen) } else if !wasDrag { rate(0) }
      }
  }

  private func key(_ press: KeyPress) -> KeyPress.Result {
    guard press.modifiers.isDisjoint(with: [.command, .option, .control]) else { return .ignored }
    let next: Double
    switch press.key {
    case .leftArrow, .downArrow: next = max(1, habit.rating - 1)
    case .rightArrow, .upArrow: next = min(Self.stops, habit.rating + 1)
    case .home: next = 1
    case .end: next = Self.stops
    case .delete, .deleteForward: next = 0
    default:
      guard let typed = Double(press.characters), (1...Self.stops).contains(typed) else { return .ignored }
      next = typed
    }
    rate(next)
    return .handled
  }

  private func rate(_ rating: Double) {
    guard rating != habit.rating else { return }
    model.does { try await $0.habitRated($1, key: habit.key, rating: rating) }
  }
}

/// The two totals, copied from the teacher's own attendance. Neither is saved until both can be.
private struct AttendanceFields<Name: View>: View {
  let saved: Rules.AttendanceDrawn
  let model: WriteCommentsModel
  @ViewBuilder let name: Name
  @State private var absent = ""
  @State private var late = ""
  @State private var isWrong = false
  @FocusState private var hasKeyboard: Bool

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      HStack(spacing: 10) {
        name
        field(Labels.absent, $absent, isLow: saved.isAbsentLow)
        field(Labels.timesLate, $late, isLow: saved.isLateLow)
      }
      let words = isWrong ? Labels.attendanceWrong : saved.words
      if !words.isEmpty {
        Text(words)
          .font(.system(size: Look.textSm))
          .foregroundStyle(isWrong || saved.isAbsentLow || saved.isLateLow ? Look.score2Text : Look.text)
          .fixedSize(horizontal: false, vertical: true)
          .padding(.bottom, Look.space1)
          .spoken(words)
      }
    }
    .onAppear(perform: show)
    .onChange(of: saved) { if !hasKeyboard { show() } }
    .onChange(of: hasKeyboard) { if !hasKeyboard, !isWrong { show() } }
  }

  private func show() {
    absent = saved.absences.map { "\(Int($0))" } ?? ""
    late = saved.lates.map { "\(Int($0))" } ?? ""
  }

  /// The boxes say something else than what is saved: the teacher's typing, not `show`.
  private var isTyped: Bool {
    absent != (saved.absences.map { "\(Int($0))" } ?? "") || late != (saved.lates.map { "\(Int($0))" } ?? "")
  }

  private func field(_ label: String, _ text: Binding<String>, isLow: Bool) -> some View {
    HStack(spacing: Look.space2) {
      Text(label).font(.system(size: Look.textBase)).fixedSize().accessibilityHidden(true)
      TextField(label, text: text)
        .labelsHidden()
        .textFieldStyle(.house)
        .focused($hasKeyboard)
        .multilineTextAlignment(.trailing)
        .frame(width: 64)
        .overlay {
          if isLow { RoundedRectangle(cornerRadius: Look.radiusSm).strokeBorder(Look.score2, lineWidth: 1.5) }
        }
        .help("\(label) \(Labels.attendanceTip)")
        .onChange(of: text.wrappedValue) { if isTyped { save() } }
    }
  }

  private func save() {
    let (absent, late) = (absent, late)
    model.does { rules, place in
      let isSaved = try await rules.attendanceTyped(place, absent: absent, late: late)
      isWrong = !isSaved
    }
  }
}
