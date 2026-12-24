import SwiftUI
import TeacherKit
import UniformTypeIdentifiers

private typealias Labels = Rules.AddWorkLabels

/// Where the keyboard is among the pieces: a name's box, or one of a piece's buttons.
enum PieceFocus: Hashable {
  case name(Int)
  case button(Int, String)
}

/// Every piece of the scan, in its order.
struct Pieces: View {
  let split: Rules.SplitShown
  let model: AddWorkModel
  @FocusState private var at: PieceFocus?

  private static let shape = [GridItem(.adaptive(minimum: 280), spacing: Look.space5, alignment: .top)]

  var body: some View {
    let looks = Dictionary(split.looks.map { (Int($0.no), $0) }) { $1 }
    ScrollViewReader { scroll in
      ScrollView {
        if split.page.pieces.isEmpty {
          VStack(alignment: .leading, spacing: Look.space3) {
            Text(Labels.everyPageOut).fixedSize(horizontal: false, vertical: true)
            Wrapping(across: Look.space2, down: Look.space2) {
              ForEach(split.looks, id: \.no) { SheetOut(no: $0.no, look: look($0), model: model) }
            }
          }
          .padding(Look.space5)
        }
        LazyVGrid(columns: Self.shape, alignment: .leading, spacing: Look.space6) {
          ForEach(split.page.pieces, id: \.at) { piece in
            PiecePart(piece: piece, split: split, looks: looks, model: model, at: $at, next: next)
          }
        }
        .padding(Look.space5)
      }
      .onChange(of: at) { _, now in
        if case .name(let place) = now { scroll.scrollTo(Double(place)) }
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .onAppear { at = split.page.pieces.first { $0.studentId == nil }.map { .name(Int($0.at)) } }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.pieces)
  }

  private func look(_ sheet: Rules.SheetLook) -> String { sheet.thumb }

  /// The next piece with no name after this one, or the first of them.
  private func next(_ from: Int) {
    let pieces = split.page.pieces
    let order = pieces.dropFirst(from + 1) + pieces.prefix(from)
    at = order.first { $0.studentId == nil }.map { .name(Int($0.at)) }
  }
}

/// One student's piece: the top of its first page, its name, and its pages (features/add-work/web/PieceCard.tsx).
private struct PiecePart: View {
  let piece: Rules.PieceShown
  let split: Rules.SplitShown
  let looks: [Int: Rules.SheetLook]
  let model: AddWorkModel
  let at: FocusState<PieceFocus?>.Binding
  let next: (Int) -> Void
  @State private var isOver = false

  private var place: Int { Int(piece.at) }

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      top
      PieceName(
        piece: piece, count: split.page.pieces.count, model: model, at: at, next: next, see: { see(piece.first) }
      )
      // Letters being typed are for this first page. Cut again, the box starts afresh.
      .id(piece.first)
      sticker
      sheets
      size
    }
    .font(.system(size: Look.textSm))
    .padding(Look.space2)
    .background(isOver ? Look.activeLight : .clear, in: .rect(cornerRadius: Look.radius))
    .overlay(alignment: .top) {
      if isOver {
        Text("Drop to \(piece.makeIt)").fontWeight(.semibold).foregroundStyle(Look.onFill)
          .padding(Look.space2).background(Look.activeFill, in: .rect(cornerRadius: Look.radiusSm)).padding(Look.space3)
      }
    }
    .onDrop(of: [Self.page], isTargeted: $isOver) { _ in
      guard let no = model.heldPage else { return false }
      model.heldPage = nil
      model.split(.move, Double(no), to: piece.at)
      return true
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(piece.title)
  }

  /// A page of the scan has a type of its own: nothing else can be dropped on a piece.
  private static let page = UTType(importedAs: "ca.fullvision.scan-page")

  private var top: some View {
    Color.clear.aspectRatio(1.8, contentMode: .fit)
      .overlay(alignment: .topLeading) {
        SheetPicture(address: looks[Int(piece.first)]?.photo, model: model, isTop: true)
      }
      .background(Look.surface)
      .clipShape(.rect(cornerRadius: Look.radiusSm))
      .overlay { RoundedRectangle(cornerRadius: Look.radiusSm).strokeBorder(Look.border) }
      .overlay(alignment: .bottomLeading) {
        Text(piece.title).font(.system(size: Look.textXs, weight: .semibold)).foregroundStyle(Look.onFill)
          .padding(.horizontal, Look.space2).padding(.vertical, 2)
          .background(Look.message, in: .rect(cornerRadius: Look.radiusXs)).padding(Look.space2)
      }
      .onTapGesture { see(piece.first) }
  }

  @ViewBuilder private var sticker: some View {
    if piece.isBySticker || !piece.sticker.isEmpty {
      Wrapping(across: Look.space2, down: Look.space1) {
        if piece.isBySticker { Text(Labels.bySticker).bold() }
        if !piece.sticker.isEmpty { Text(piece.sticker) }
        if piece.mayUseSticker {
          Button(Labels.useSticker) { model.split(.letGo, piece.at) }.controlSize(.small)
            .focused(at, equals: .button(place, "sticker"))
        }
      }
      .font(.system(size: Look.textXs)).foregroundStyle(Look.text2)
    }
  }

  private var sheets: some View {
    Wrapping(across: Look.space2, down: Look.space2) {
      ForEach(piece.sheets, id: \.no) { sheet in
        if sheet.isOut {
          SheetOut(no: sheet.no, look: looks[Int(sheet.no)]?.thumb, model: model)
        } else {
          self.sheet(sheet)
        }
      }
    }
  }

  private func sheet(_ sheet: Rules.SheetShown) -> some View {
    let no = Int(sheet.no)
    let isTurning = split.isTurningEvery || split.turning.contains(sheet.no)
    return VStack(spacing: 2) {
      SheetPicture(address: looks[no]?.thumb, model: model).frame(width: 76, height: 98)
        .background(Look.surface)
        .overlay { Rectangle().strokeBorder(sheet.isUpsideDown ? Look.danger : Look.border) }
        .opacity(isTurning ? 0.5 : 1)
        .overlay(alignment: .topLeading) {
          Text("\(no)").font(.system(size: Look.text2xs, weight: .bold)).padding(3).background(Look.surface)
        }
        .onTapGesture { see(sheet.no) }
      HStack(spacing: 2) {
        Button(isTurning ? "Turning page \(no)" : "Turn page \(no)", systemImage: "rotate.right") {
          model.split(.turn, sheet.no)
        }
        .labelStyle(.iconOnly).buttonStyle(.borderless).help(Labels.turn).disabled(isTurning)
        .focused(at, equals: .button(place, "turn\(no)"))
        PageMenu(no: sheet.no, piece: piece, isTurning: split.isTurningEvery, model: model) { see(sheet.no) }
      }
      if sheet.isUpsideDown {
        Text(Labels.upsideDown).font(.system(size: Look.text2xs, weight: .bold)).foregroundStyle(Look.danger)
      }
      if sheet.mayLeaveOut {
        Button(Labels.leaveOut) { model.split(.leaveOut, sheet.no) }.controlSize(.mini)
          .accessibilityLabel("Leave out page \(no), blank")
      }
    }
    .onDrag {
      guard !split.isTurningEvery else { return NSItemProvider() }
      model.heldPage = no
      return WorkDrop.marked(Self.page)
    }
  }

  /// ‹ and › give it one page fewer or one more.
  private var size: some View {
    HStack(spacing: Look.space2) {
      Button("Give piece \(place + 1) one page fewer", systemImage: "chevron.left") { model.split(.fewer, piece.at) }
        .help(Labels.pageFewer).disabled(!piece.mayFewer).focused(at, equals: .button(place, "fewer"))
      Text(piece.size).foregroundStyle(Look.text2)
      Button("Give piece \(place + 1) one more page", systemImage: "chevron.right") { model.split(.more, piece.at) }
        .help(Labels.pageMore).disabled(!piece.mayMore).focused(at, equals: .button(place, "more"))
    }
    .labelStyle(.iconOnly).controlSize(.small)
    .frame(maxWidth: .infinity)
  }

  private func see(_ no: Double) {
    let title = ["Piece \(place + 1)", piece.name].filter { !$0.isEmpty }.joined(separator: ", ")
    let pages = piece.pages.compactMap { page in
      looks[Int(page)].map { (Rules.PageLook.of(photo: $0.photo, thumb: $0.thumb), "Page \(Int(page))") }
    }
    guard !pages.isEmpty else { return }
    model.viewed = AddWorkModel.Viewed(title: title, pages: pages, at: piece.pages.firstIndex(of: no) ?? 0)
  }
}

/// A blank page left out, dimmed in its place. A click keeps it.
private struct SheetOut: View {
  let no: Double
  let look: String?
  let model: AddWorkModel

  var body: some View {
    Button {
      model.split(.keep, no)
    } label: {
      VStack(spacing: 2) {
        SheetPicture(address: look, model: model).frame(width: 76, height: 98).background(Look.surface).opacity(0.45)
          .overlay { Rectangle().strokeBorder(Look.border, style: StrokeStyle(lineWidth: 1, dash: [4, 3])) }
        Text(Labels.blankOut).font(.system(size: Look.text2xs)).foregroundStyle(Look.text2)
      }
    }
    .buttonStyle(.plain)
    .help(Labels.keepPage)
    .accessibilityLabel("Page \(Int(no)), blank, left out. Keep it.")
  }
}

/// See Full Size, and each other piece the page could go to. None while every page is turning.
private struct PageMenu: View {
  let no: Double
  let piece: Rules.PieceShown
  let isTurning: Bool
  let model: AddWorkModel
  let see: () -> Void
  @State private var moves: [Rules.PieceMove] = []

  var body: some View {
    Menu {
      Button(Labels.seeFull, action: see)
      if !isTurning {
        ForEach(moves, id: \.at) { move in Button(move.name) { model.split(.move, no, to: move.at) } }
      }
    } label: {
      Image(systemName: "ellipsis")
    }
    .menuStyle(.button).buttonStyle(.borderless).menuIndicator(.hidden).fixedSize()
    .accessibilityLabel("Page \(Int(no)): See Full Size or Move")
    .task(id: model.shown?.scan?.split?.page) {
      moves = (try? await model.desk.door.rules.movesOff(piece.at)) ?? []
    }
  }
}

/// Whose piece it is: a few letters, then Return, and the next piece is ready (features/add-work/web/useNaming.ts).
private struct PieceName: View {
  let piece: Rules.PieceShown
  let count: Int
  let model: AddWorkModel
  let at: FocusState<PieceFocus?>.Binding
  let next: (Int) -> Void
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
      .textFieldStyle(.roundedBorder)
      .italic(piece.isFromList && !isTyping)
      .focused(at, equals: .name(place))
      .onKeyPress(phases: .down) { keyed($0) }
      .onExitCommand { if !offers.isEmpty { letGo() } }
      .onChange(of: at.wrappedValue) { _, now in if now != .name(place) { letGo() } }
      .popover(isPresented: .constant(!offers.isEmpty && at.wrappedValue == .name(place)), arrowEdge: .bottom) { list }
      Text(piece.note.isEmpty ? " " : piece.note).font(.system(size: Look.textXs))
        .foregroundStyle(piece.isTwice ? Look.danger : Look.text2)
    }
  }

  private var list: some View {
    VStack(alignment: .leading, spacing: 0) {
      ForEach(Array(offers.enumerated()), id: \.element.studentId) { index, offer in
        Button {
          took { try await $0.nameChosen(piece.at, studentId: offer.studentId) }
        } label: {
          Text("\(offer.words) \(Text(offer.on).foregroundStyle(Look.text2))")
            .frame(maxWidth: .infinity, alignment: .leading).padding(6)
            .background(index == lit ? Look.activeLight : .clear, in: .rect(cornerRadius: Look.radiusXs))
            .contentShape(.rect)
        }
        .buttonStyle(.plain).focusable(false)
      }
    }
    .padding(Look.space2)
    .frame(minWidth: 240)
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
    case .tab: return tab(to: place + (press.modifiers.contains(.shift) ? -1 : 1))
    case .downArrow where offers.isEmpty: at.wrappedValue = piece.pages.first.map { .button(place, "turn\(Int($0))") }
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
      Task {
        _ = try? await rules.nameKeyed(.tab, at: piece.at, letters: letters, lit: 0, isPicked: false)
        await model.read()
        letGo()
        if isThere { at.wrappedValue = .name(other) } else { next(place) }
      }
      return .handled
    }
    guard isThere else { return .ignored }
    at.wrappedValue = .name(other)
    return .handled
  }

  private func took(goesOn: Bool = false, _ take: @escaping (Rules) async throws -> Rules.NameTaken) {
    Task {
      let isTaken = (try? await take(rules))?.isTaken == true
      await model.read()
      guard isTaken || goesOn else { return }
      letGo()
      next(place)
    }
  }
}
