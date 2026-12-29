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
  @State private var keys = KeysOnTheWay()
  /// The piece the keyboard is going to. Only those near the window are drawn, and it can't go to one that isn't.
  @State private var wanted: Int?

  private static let shape = [GridItem(.adaptive(minimum: 340), spacing: Look.space4, alignment: .top)]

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
          .padding(Look.space4)
          .frame(maxWidth: .infinity, alignment: .leading)
          .background(Look.surface, in: .rect(cornerRadius: Look.radiusXl))
          .padding(Look.space4)
        }
        LazyVGrid(columns: Self.shape, alignment: .leading, spacing: Look.space4) {
          ForEach(split.page.pieces, id: \.at) { piece in
            PiecePart(
              piece: piece, split: split, looks: looks, model: model, at: $at, keys: keys, go: { go(to: $0) },
              next: next)
          }
        }
        .padding(Look.space4)
      }
      .onChange(of: at) { _, now in
        if case .name(let place) = now { scroll.scrollTo(Double(place)) }
      }
      .onChange(of: wanted) { _, now in if let now { scroll.scrollTo(Double(now)) } }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .background(WindowFound { keys.window = $0 })
    .onDisappear { keys.stay() }
    .onAppear { at = split.page.pieces.first { $0.studentId == nil }.map { .name(Int($0.at)) } }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.pieces)
  }

  private func look(_ sheet: Rules.SheetLook) -> String { sheet.thumb }

  private func go(to piece: Int) {
    wanted = piece
    keys.go {
      if at != .name(piece) { at = .name(piece) }
    } isThere: {
      at == .name(piece) && keys.hasMoved
    }
  }

  /// The next piece with no name after this one, or the first of them.
  private func next(_ from: Int) {
    let pieces = (model.shown?.scan?.split ?? split).page.pieces
    let order = pieces.dropFirst(from + 1) + pieces.prefix(from)
    if let piece = order.first(where: { $0.studentId == nil }) { return go(to: Int(piece.at)) }
    keys.stay()
    at = nil
  }
}

/// One student's piece: the top of its first page, its name, and its pages (features/add-work/web/PieceCard.tsx).
private struct PiecePart: View {
  let piece: Rules.PieceShown
  let split: Rules.SplitShown
  let looks: [Int: Rules.SheetLook]
  let model: AddWorkModel
  let at: FocusState<PieceFocus?>.Binding
  let keys: KeysOnTheWay
  let go: (Int) -> Void
  let next: (Int) -> Void
  @State private var isOver = false

  private var place: Int { Int(piece.at) }

  /// What the arrows go through under the name, in the order it is seen.
  private var stops: [String] {
    let pages = piece.sheets.filter { !$0.isOut }.flatMap { sheet in
      let no = Int(sheet.no)
      return ["page\(no)", "turn\(no)"] + (sheet.mayLeaveOut ? ["out\(no)"] : [])
    }
    return (piece.mayUseSticker ? ["sticker"] : []) + pages + (piece.mayFewer ? ["fewer"] : [])
      + (piece.mayMore ? ["more"] : [])
  }

  private func stop(_ id: String, _ press: @escaping () -> Void) -> PieceStop {
    PieceStop(id: id, place: place, stops: stops, at: at, press: press)
  }

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      if isOver {
        Text("Drop to \(piece.makeIt)").font(.system(size: Look.textSm, weight: .bold)).foregroundStyle(Look.link)
      }
      top
      PieceName(
        piece: piece, count: split.page.pieces.count, model: model, at: at, keys: keys, go: go, next: next,
        first: stops.first,
        see: { see(piece.first) }
      )
      // Letters being typed are for this first page. Cut again, the box starts afresh.
      .id(piece.first)
      sticker
      sheets
      size
    }
    .font(.system(size: Look.textSm))
    .padding(Look.space3)
    .background {
      let isMarked = isOver || piece.isTwice
      RoundedRectangle(cornerRadius: Look.radiusXl).fill(isOver ? Look.activeLight : Look.surface)
        .strokeBorder(
          isOver ? Look.active : isMarked ? Look.danger : Look.dividerMedium, lineWidth: isMarked ? 2 : 1)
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
            .modifier(stop("sticker") { model.split(.letGo, piece.at) })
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
    return ZStack(alignment: .topTrailing) {
      SheetPicture(address: looks[no]?.thumb, model: model).frame(width: 84, height: 112)
        .background(Look.surface)
        .overlay(alignment: .bottom) { foot(of: sheet, no) }
        .clipShape(.rect(cornerRadius: Look.radiusXs))
        .overlay {
          RoundedRectangle(cornerRadius: Look.radiusXs)
            .strokeBorder(sheet.isUpsideDown ? Look.late : Look.border, lineWidth: sheet.isUpsideDown ? 2 : 1)
        }
        .opacity(isTurning ? 0.5 : 1)
        .overlay(alignment: .topLeading) {
          Text("\(no)").font(.system(size: 10, weight: .bold)).foregroundStyle(Look.onFill).padding(.horizontal, 5)
            .background(Look.message, in: .rect(cornerRadius: Look.radiusXs)).padding(2)
        }
        .onTapGesture { see(sheet.no) }
        .modifier(stop("page\(no)") { see(sheet.no) })
      VStack(spacing: 2) {
        Button(isTurning ? "Turning page \(no)" : "Turn page \(no)", systemImage: "rotate.right") {
          model.split(.turn, sheet.no)
        }
        .labelStyle(.iconOnly).buttonStyle(.bare).modifier(OnSheet()).help(Labels.turn).disabled(isTurning)
        .modifier(stop("turn\(no)") { if !isTurning { model.split(.turn, sheet.no) } })
        PageMenu(no: sheet.no, piece: piece, isTurning: split.isTurningEvery, model: model) { see(sheet.no) }
      }
      .padding(2)
    }
    .onDrag {
      guard !split.isTurningEvery else { return NSItemProvider() }
      model.heldPage = no
      return WorkDrop.marked(Self.page)
    }
  }

  /// Across the bottom of a page: that it is upside down, or the way to leave a blank one out.
  @ViewBuilder private func foot(of sheet: Rules.SheetShown, _ no: Int) -> some View {
    if sheet.mayLeaveOut {
      Button {
        model.split(.leaveOut, sheet.no)
      } label: {
        Text(Labels.leaveOut).modifier(SheetWords())
      }
      .buttonStyle(.bare)
      .accessibilityLabel("Leave out page \(no), blank")
      .modifier(stop("out\(no)") { model.split(.leaveOut, sheet.no) })
    } else if sheet.isUpsideDown {
      Text(Labels.upsideDown).modifier(SheetWords())
    }
  }

  /// ‹ and › give it one page fewer or one more.
  private var size: some View {
    HStack(spacing: Look.space2) {
      Button("Give piece \(place + 1) one page fewer", systemImage: "chevron.left") { model.split(.fewer, piece.at) }
        .buttonStyle(PieceStep()).help(Labels.pageFewer).disabled(!piece.mayFewer)
        .modifier(stop("fewer") { model.split(.fewer, piece.at) })
      Text(piece.size).foregroundStyle(Look.text2)
      Button("Give piece \(place + 1) one more page", systemImage: "chevron.right") { model.split(.more, piece.at) }
        .buttonStyle(PieceStep()).help(Labels.pageMore).disabled(!piece.mayMore)
        .modifier(stop("more") { model.split(.more, piece.at) })
    }
    .labelStyle(.iconOnly)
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

/// A page or a button of a piece, which the keyboard reaches with the arrows whatever this Mac's own keyboard setting is.
/// Space and Return press it, and ↑ from the first goes back to the name.
private struct PieceStop: ViewModifier {
  let id: String
  let place: Int
  let stops: [String]
  let at: FocusState<PieceFocus?>.Binding
  let press: () -> Void

  func body(content: Content) -> some View {
    content.focusable(false).background {
      if stops.contains(id) {
        Color.clear.contentShape(.rect).focusable().focused(at, equals: .button(place, id))
          .onKeyPress(keys: [.downArrow, .rightArrow, .upArrow, .leftArrow]) {
            go($0.key == .downArrow || $0.key == .rightArrow ? 1 : -1)
          }
          .onKeyPress(keys: [.space, .return], phases: .down) { _ in
            press()
            return .handled
          }
          .accessibilityHidden(true)
      }
    }
  }

  private func go(_ by: Int) -> KeyPress.Result {
    guard let now = stops.firstIndex(of: id) else { return .ignored }
    if now + by < 0 {
      at.wrappedValue = .name(place)
    } else if stops.indices.contains(now + by) {
      at.wrappedValue = .button(place, stops[now + by])
    }
    return .handled
  }
}

/// Words across the bottom of a page.
private struct SheetWords: ViewModifier {
  func body(content: Content) -> some View {
    content.font(.system(size: 10, weight: .semibold)).foregroundStyle(Look.onFill).padding(2)
      .frame(maxWidth: .infinity).background(Look.message)
  }
}

/// A small button on a page's corner.
private struct OnSheet: ViewModifier {
  func body(content: Content) -> some View {
    content.imageScale(.small).frame(width: 26, height: 26)
      .background { RoundedRectangle(cornerRadius: Look.radiusXs).fill(Look.surface).strokeBorder(Look.border) }
      .contentShape(.rect)
  }
}

/// A round ‹ or ›, grey behind.
private struct PieceStep: ButtonStyle {
  @Environment(\.isEnabled) private var isEnabled

  func makeBody(configuration: Configuration) -> some View {
    configuration.label.font(.system(size: 11, weight: .semibold)).frame(width: 28, height: 28)
      .background(Look.segTrack, in: .circle)
      .contentShape(.circle)
      .opacity(isEnabled ? configuration.isPressed ? 0.7 : 1 : 0.35)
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
      SheetPicture(address: look, model: model).opacity(0.35)
        .frame(width: 84, height: 112).background(Look.surface)
        .overlay(alignment: .bottom) { Text(Labels.blankOut).modifier(SheetWords()) }
        .clipShape(.rect(cornerRadius: Look.radiusXs))
        .overlay { RoundedRectangle(cornerRadius: Look.radiusXs).strokeBorder(Look.border) }
    }
    .buttonStyle(.bare)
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
    HouseMenu {
      Button(Labels.seeFull, action: see)
      if !isTurning {
        ForEach(moves, id: \.at) { move in Button(move.name) { model.split(.move, no, to: move.at) } }
      }
    } label: {
      Image(systemName: "ellipsis").modifier(OnSheet())
    }
    .menuKind(.bare).menuIndicator(.hidden).fixedSize()
    .accessibilityLabel("Page \(Int(no)): See Full Size or Move")
    .task(id: model.shown?.scan?.split?.page) {
      moves = (try? await model.desk.door.rules.movesOff(piece.at)) ?? []
    }
  }
}
