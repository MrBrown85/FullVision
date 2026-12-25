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
      top
      PieceName(
        piece: piece, count: split.page.pieces.count, model: model, at: at, next: next, first: stops.first,
        see: { see(piece.first) }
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
    return VStack(spacing: 2) {
      SheetPicture(address: looks[no]?.thumb, model: model).frame(width: 76, height: 98)
        .background(Look.surface)
        .overlay { Rectangle().strokeBorder(sheet.isUpsideDown ? Look.danger : Look.border) }
        .opacity(isTurning ? 0.5 : 1)
        .overlay(alignment: .topLeading) {
          Text("\(no)").font(.system(size: Look.text2xs, weight: .bold)).padding(3).background(Look.surface)
        }
        .onTapGesture { see(sheet.no) }
        .modifier(stop("page\(no)") { see(sheet.no) })
      HStack(spacing: 2) {
        Button(isTurning ? "Turning page \(no)" : "Turn page \(no)", systemImage: "rotate.right") {
          model.split(.turn, sheet.no)
        }
        .labelStyle(.iconOnly).buttonStyle(.borderless).help(Labels.turn).disabled(isTurning)
        .modifier(stop("turn\(no)") { if !isTurning { model.split(.turn, sheet.no) } })
        PageMenu(no: sheet.no, piece: piece, isTurning: split.isTurningEvery, model: model) { see(sheet.no) }
      }
      if sheet.isUpsideDown {
        Text(Labels.upsideDown).font(.system(size: Look.text2xs, weight: .bold)).foregroundStyle(Look.danger)
      }
      if sheet.mayLeaveOut {
        Button(Labels.leaveOut) { model.split(.leaveOut, sheet.no) }.controlSize(.mini)
          .accessibilityLabel("Leave out page \(no), blank")
          .modifier(stop("out\(no)") { model.split(.leaveOut, sheet.no) })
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
        .help(Labels.pageFewer).disabled(!piece.mayFewer)
        .modifier(stop("fewer") { model.split(.fewer, piece.at) })
      Text(piece.size).foregroundStyle(Look.text2)
      Button("Give piece \(place + 1) one more page", systemImage: "chevron.right") { model.split(.more, piece.at) }
        .help(Labels.pageMore).disabled(!piece.mayMore)
        .modifier(stop("more") { model.split(.more, piece.at) })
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
