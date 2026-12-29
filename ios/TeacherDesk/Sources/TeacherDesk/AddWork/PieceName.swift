import SwiftUI
import TeacherKit

private typealias Labels = Rules.AddWorkLabels

/// Whose piece it is: a few letters, then Return, and the next piece is ready (features/add-work/web/useNaming.ts).
struct PieceName: View {
  let piece: Rules.PieceShown
  let count: Int
  let model: AddWorkModel
  let at: FocusState<PieceFocus?>.Binding
  let keys: KeysOnTheWay
  let go: (Int) -> Void
  let next: (Int) -> Void
  /// The first of its pages and buttons, which ↓ goes to.
  let first: String?
  let see: () -> Void
  @State private var typed = ""
  /// Letters are being typed, and not taken yet.
  @State private var isTyping = false
  @State private var offers: [Rules.NameOffer] = []
  @State private var lit = 0
  @State private var isPicked = false

  private var place: Int { Int(piece.at) }
  private var rules: Rules { model.desk.door.rules }

  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      TextField(
        "Who is on piece \(place + 1)",
        text: Binding {
          isTyping ? typed : piece.name
        } set: {
          type($0)
        }, prompt: Text(Labels.typeName)
      )
      .labelsHidden()
      .accessibilityLabel("Who is on piece \(place + 1)")
      .textFieldStyle(.house)
      .fontWeight(piece.isFromList && !isTyping ? .medium : .semibold)
      .opacity(piece.isFromList && !isTyping ? 0.75 : 1)
      .focused(at, equals: .name(place))
      .onKeyPress(phases: .down) { keyed($0) }
      // With no list open it leaves Split the Scan, as it does from anywhere else on it.
      .onExitCommand {
        if !offers.isEmpty { return letGo() }
        Task { _ = await model.leaveScan() }
      }
      .onChange(of: at.wrappedValue) { _, now in if now != .name(place) { letGo() } }
      .popover(isPresented: .constant(!offers.isEmpty && at.wrappedValue == .name(place)), arrowEdge: .bottom) { list }
      Text(piece.note.isEmpty ? " " : piece.note).font(.system(size: Look.textXs))
        .fontWeight(piece.isTwice ? .semibold : .regular).foregroundStyle(piece.isTwice ? Look.danger : Look.text3)
    }
  }

  private var list: some View {
    VStack(alignment: .leading, spacing: 0) {
      ForEach(Array(offers.enumerated()), id: \.element.studentId) { index, offer in
        Button {
          took { try await $0.nameChosen(piece.at, studentId: offer.studentId) }
        } label: {
          Text("\(offer.words) \(Text(offer.on).foregroundStyle(Look.text3))").font(.system(size: Look.textSm))
            .frame(maxWidth: .infinity, alignment: .leading).padding(Look.space2)
            .background(index == lit ? Look.activeLight : .clear, in: .rect(cornerRadius: Look.radiusSm))
            .contentShape(.rect)
        }
        .buttonStyle(.bare).focusable(false)
      }
    }
    .padding(Look.space1)
    .frame(minWidth: 316)
  }

  private func letGo() { (isTyping, typed, offers, lit, isPicked) = (false, "", [], 0, false) }

  private func type(_ letters: String) {
    guard letters != (isTyping ? typed : piece.name) else { return }
    (isTyping, typed, lit, isPicked) = (true, letters, 0, false)
    Task {
      let found = (try? await rules.namesTyped(piece.at, letters: letters)) ?? []
      if isTyping, typed == letters { offers = found }
    }
  }

  private var isResting: Bool { !isTyping || typed.trimmingCharacters(in: .whitespaces).isEmpty }

  private func keyed(_ press: KeyPress) -> KeyPress.Result {
    guard press.modifiers.isDisjoint(with: [.command, .control, .option]) else { return .ignored }
    switch press.key {
    case .return: enter()
    // Shift and Tab has a letter of its own.
    case .tab, "\u{19}": return tab(to: place + (press.modifiers.contains(.shift) ? -1 : 1))
    case .downArrow where offers.isEmpty: at.wrappedValue = first.map { .button(place, $0) }
    case .downArrow: light(1)
    case .upArrow: light(-1)
    case .space where isResting: see()
    default:
      switch press.characters {
      case "[": give(.fewer)
      case "]": give(.more)
      default: return .ignored
      }
    }
    return .handled
  }

  private func light(_ by: Int) {
    guard !offers.isEmpty else { return }
    (lit, isPicked) = ((lit + by + offers.count) % offers.count, true)
  }

  private func give(_ does: Rules.SplitDoes) {
    letGo()
    model.split(does, piece.at)
  }

  /// Takes the one lit. Letters that fit nobody stay; a box with nothing typed goes on to the next.
  private func enter() {
    guard isTyping else { return next(place) }
    let (letters, lit, isPicked, isEmpty) = (typed, lit, isPicked, isResting)
    took(goesOn: isEmpty) {
      try await $0.nameKeyed(.return, at: piece.at, letters: letters, lit: Double(lit), isPicked: isPicked)
    }
  }

  /// To the next piece, with the student when only one fits. Past the last, the keyboard goes on by itself.
  private func tab(to other: Int) -> KeyPress.Result {
    let isThere = (0..<count).contains(other)
    if isTyping {
      let letters = typed
      keys.leave()
      Task {
        _ = try? await rules.nameKeyed(.tab, at: piece.at, letters: letters, lit: 0, isPicked: false)
        await model.read()
        letGo()
        if isThere { go(other) } else { next(place) }
      }
      return .handled
    }
    guard isThere else { return .ignored }
    go(other)
    return .handled
  }

  private func took(goesOn: Bool = false, _ take: @escaping (Rules) async throws -> Rules.NameTaken) {
    keys.leave()
    Task {
      let isTaken = (try? await take(rules))?.isTaken == true
      await model.read()
      guard isTaken || goesOn else { return keys.stay() }
      letGo()
      next(place)
    }
  }
}
