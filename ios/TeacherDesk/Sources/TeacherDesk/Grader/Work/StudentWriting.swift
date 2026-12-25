import SwiftUI
import TeacherKit

private typealias Labels = Rules.GraderLabels

/// What a student typed, on a white sheet the width of a page, and the comments pinned to it beside it
/// (features/grader/web/pane/Writing.tsx).
struct WritingRow: View {
  let cell: Door.Cell
  let writing: Rules.ShownWriting
  let takesPins: Bool
  let grader: Grader
  @State private var pins: WritingPins
  @State private var opened: Door.OpenedWriting?
  /// Its words at the size they are read at.
  @State private var words: WrittenWords?
  @State private var hasFailed = false
  @State private var tries = 0
  /// The Word file it came from is kept.
  @State private var hasWord = false
  /// Where each comment's words are, down the sheet.
  @State private var places: [Door.PinId: Double] = [:]

  init(cell: Door.Cell, writing: Rules.ShownWriting, takesPins: Bool, grader: Grader) {
    (self.cell, self.writing, self.takesPins, self.grader) = (cell, writing, takesPins, grader)
    _pins = State(initialValue: WritingPins(grader, cell, writing.id))
  }

  private var look: WorkLook { grader.work.look }
  /// The words keep a size to read at, and grow with the zoom.
  private var zoom: Double { (look.laid?.zoom ?? 100) / 100 }

  /// Where the comments go. In Side by Side, and with none, there is no room for them.
  private var cards: Rules.WorkLaid.Cards { pins.cards.isEmpty ? .hidden : look.laid?.cards ?? .hidden }
  private var size: Rules.Room? { cards == .beside ? look.laid?.narrower : look.laid?.writing }

  var body: some View {
    let width: CGFloat = size?.width ?? 480
    row {
      whole.frame(width: width)
      if cards != .hidden {
        PinCards(pins: pins, places: places, isUnder: cards == .under, inset: 32 * zoom)
          .frame(width: cards == .under ? width : 248)
      }
    }
    .foregroundStyle(Look.text)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(writing.by.isEmpty ? Labels.writing : writing.by)
    .task(id: tries) { await open() }
    .task { hasWord = (try? await grader.desk.door.hasWordFile(cell, id: writing.id)) ?? false }
    .onChange(of: zoom) { words = opened.map { WrittenWords($0.blocks, zoom: zoom) } }
  }

  private var row: AnyLayout {
    cards == .under
      ? AnyLayout(VStackLayout(alignment: .leading, spacing: Look.space2))
      : AnyLayout(HStackLayout(alignment: .top, spacing: Look.space4))
  }

  private var whole: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      if !writing.by.isEmpty {
        Text(writing.by).font(.system(size: Look.textMd, weight: .semibold)).accessibilityAddTraits(.isHeader)
      }
      if hasWord {
        Download(
          classId: cell.classId, id: writing.id, words: Labels.downloadWord, failed: Labels.wordFailed,
          door: grader.desk.door)
      }
      sheet(least: size?.height ?? 480)
    }
  }

  private func sheet(least: Double) -> some View {
    VStack(alignment: .leading, spacing: 0) {
      if let words {
        WritingText(words: words, pins: pins, takesPins: takesPins, look: look, isPicking: look.isPicking) {
          places = $0
        }
      } else {
        WorkSaid(
          words: hasFailed ? Labels.writingFailed : Labels.writingOpening, again: hasFailed ? { again() } : nil
        )
        .frame(maxWidth: .infinity)
      }
    }
    .padding(.horizontal, 36 * zoom)
    .padding(.vertical, 32 * zoom)
    .frame(maxWidth: .infinity, minHeight: least, alignment: .topLeading)
    // Paper, white with dark words by night too.
    .environment(\.colorScheme, .light)
    .background { Color.white.shadow(color: .black.opacity(0.12), radius: 6, y: 2) }
  }

  private func open() async {
    let came = (try? await grader.desk.door.openWriting(cell, id: writing.id)) ?? nil
    guard !Task.isCancelled else { return }
    (opened, hasFailed) = (came, came == nil)
    words = came.map { WrittenWords($0.blocks, zoom: zoom) }
    if came != nil, takesPins { await pins.open() }
  }

  private func again() {
    hasFailed = false
    tries += 1
  }
}

/// The comments on a writing, a card for each, level with its words (features/grader/web/pane/PinCards.tsx).
private struct PinCards: View {
  let pins: WritingPins
  let places: [Door.PinId: Double]
  let isUnder: Bool
  /// How far down the sheet its words start.
  let inset: Double
  @State private var heights: [Door.PinId: Double] = [:]
  @State private var tops: [Door.PinId: Double] = [:]

  var body: some View {
    Group {
      if isUnder {
        VStack(spacing: Look.space2) { ForEach(pins.cards, content: card) }
      } else {
        ZStack(alignment: .topLeading) {
          ForEach(pins.cards) { pin in
            card(pin)
              .onGeometryChange(for: Double.self) {
                $0.size.height
              } action: {
                heights[pin.id] = $0
              }
              .padding(.top, tops[pin.id] ?? max(0, (places[pin.id] ?? 0) + inset - 10))
              .zIndex(pin.isLit ? 1 : 0)
          }
        }
        .task(id: asked) {
          let (asked, cards) = (asked, pins.cards)
          let now = await pins.tops(asked)
          guard !Task.isCancelled, now.count == cards.count else { return }
          tops = Dictionary(uniqueKeysWithValues: zip(cards.map(\.id), now))
        }
      }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.pins)
  }

  private var asked: [Rules.CardAt] {
    pins.cards.map { Rules.CardAt(words: (places[$0.id] ?? 0) + inset - 10, height: heights[$0.id] ?? 44) }
  }

  @ViewBuilder private func card(_ pin: Rules.PinCard) -> some View {
    Group {
      if pin.id == pins.shown?.writing {
        PinEditor(pins: pins, pin: pin, text: pins.shown?.typed ?? "").id(pin.id)
      } else {
        PinShown(pins: pins, pin: pin)
      }
    }
    .font(.system(size: Look.textSm))
    .padding(Look.space3)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(Look.surface, in: .rect(cornerRadius: Look.radius))
    .overlay { if pin.isLit { RoundedRectangle(cornerRadius: Look.radius).strokeBorder(Look.active, lineWidth: 2) } }
    .shadow(color: .black.opacity(0.12), radius: 5, y: 2)
  }
}

private struct PinNumber: View {
  let pin: Rules.PinCard

  var body: some View {
    Chip(words: String(Int(pin.number)), ink: Look.demoPillText, fill: Look.demoPillBg)
  }
}

private struct PinShown: View {
  let pins: WritingPins
  let pin: Rules.PinCard

  var body: some View {
    let name = "\(Labels.comment) \(Int(pin.number))"
    VStack(alignment: .leading, spacing: Look.space2) {
      Button {
        pins.press(pin.id)
      } label: {
        HStack(alignment: .firstTextBaseline, spacing: Look.space2) {
          PinNumber(pin: pin)
          Text(pin.text).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
          Spacer(minLength: 0)
        }
        .contentShape(.rect)
      }
      .buttonStyle(.plain)
      .accessibilityLabel("\(name): \(pin.text)")
      .accessibilityAddTraits(pin.isLit ? .isSelected : [])
      if pin.isLit {
        HStack(spacing: Look.space2) {
          if pin.canBank { Button(Labels.addToBank) { pins.bank(pin) } }
          Spacer(minLength: 0)
          Button("\(Labels.edit) \(name)", systemImage: "pencil") { pins.edit(pin.id) }.help(Labels.edit)
            .labelStyle(.iconOnly)
          Button("\(Labels.delete) \(name)", systemImage: "trash") { pins.remove(pin.id) }.help(Labels.delete)
            .labelStyle(.iconOnly)
        }
        .buttonStyle(.borderless)
      }
    }
  }
}

/// The card of a comment being written: Return and Escape keep it, Shift and Return start a line, and × drops it
/// (features/grader/web/pane/PinEditor.tsx).
private struct PinEditor: View {
  let pins: WritingPins
  let pin: Rules.PinCard
  @State var text: String
  @State private var bank: [Rules.BankOffer] = []
  @State private var isOpen = false
  @FocusState private var isIn: Bool

  private static let longest = 1000

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      HStack {
        PinNumber(pin: pin)
        Spacer()
        Button(Labels.close, systemImage: "xmark", action: pins.drop).labelStyle(.iconOnly).buttonStyle(.borderless)
          .help(Labels.close)
      }
      TextField(Labels.addComment, text: $text, axis: .vertical)
        .textFieldStyle(.plain)
        .lineLimit(3...12)
        .focused($isIn)
        .onSubmit { pins.keep(text) }
        .onExitCommand { pins.keep(text) }
        .onChange(of: text) { was, now in
          text = now.fitted(in: Self.longest, over: was)
          pins.type(text)
        }
        .accessibilityLabel("\(Labels.comment) \(Int(pin.number))")
        .padding(Look.space2)
        .background(Look.controlFill, in: .rect(cornerRadius: Look.radiusSm))
      HStack {
        if !bank.isEmpty {
          Button(Labels.fromBank) { isOpen = true }
            .buttonStyle(.borderless)
            .popover(isPresented: $isOpen, arrowEdge: .bottom) {
              BankList(levels: [BankShelf(name: "", level: 0, picks: bank)]) {
                (text, isOpen) = ($0, false)
                isIn = true
              }
            }
        }
        Spacer()
        Button(Labels.comment) { pins.keep(text) }.buttonStyle(.borderedProminent)
      }
    }
    .task { bank = await pins.bank() }
    .onAppear { DispatchQueue.main.async { isIn = true } }
  }
}
