import FullVisionKit
import SwiftUI

/// Split the Scan (teacher-mobile/split-scan.ts): how many pages each student has, the blank ones left out, and whose
/// each piece is. A name read from a page is only offered; a tap puts it on.
struct PiecesView: View {
  let work: AddWork
  let check: () -> Void
  /// The piece being named, by its first page.
  @FocusState private var naming: Int?
  @Environment(\.scenePhase) private var phase

  var body: some View {
    Group {
      if let scan = work.sheet?.scan {
        ScrollViewReader { scroll in
          Screen(lazy: true) {
            if let words = work.refused { Message(text: words) }
            settings(scan).padding(.top, 12)
            ForEach(scan.pieces) { piece in
              PieceCard(work: work, scan: scan, piece: piece, naming: $naming) { next(after: piece, scroll) }
                .id(piece.id)
            }
            if !scan.loose.isEmpty {
              Card {
                Text("Every page is left out as blank. Keep a page, or turn off Leave Out Blank Pages.")
                PageTiles(work: work, tiles: scan.loose).padding(.top, 12)
              }
            }
          }
          .scrollDismissesKeyboard(.interactively)
        }
        .safeAreaInset(edge: .bottom) { if naming == nil, scan.named > 0 { checkBar(scan) } }
        // Stopped while the app is away; the names still to read are read on coming back.
        .task(id: phase == .active ? scan.pieces.map(\.key) : []) { if phase == .active { await work.readNames() } }
      }
    }
    .navigationTitle("Split the Scan")
    .navigationBarTitleDisplayMode(.inline)
  }

  private func settings(_ scan: Waiting.Scan) -> some View {
    Card {
      VStack(alignment: .leading, spacing: 12) {
        Stepper(
          value: Binding {
            scan.per
          } set: { per in
            Task { await work.cut("setPer", "\(per)") }
          }, in: 1...scan.most
        ) {
          Text("Pages per Student: \(scan.per)").fontWeight(.semibold)
        }
        Toggle(
          "Leave Out Blank Pages",
          isOn: Binding {
            scan.leaveOut
          } set: { on in
            Task { await work.cut("setLeaveOut", "\(on)") }
          })
        if !scan.blanks.isEmpty { Text(scan.blanks).font(.subheadline) }
        Toggle(
          "Class List Order",
          isOn: Binding {
            scan.byList
          } set: { on in
            Task { await work.cut("setOrder", on ? "'list'" : "'typed'") }
          })
        if !scan.listRefusal.isEmpty { Text(scan.listRefusal).font(.subheadline).foregroundStyle(Color.missing) }
        Divider()
        Text(scan.line)
        Text("\(scan.named) named · \(scan.unnamed) to name").fontWeight(.semibold)
        if !scan.stickers.isEmpty { Text(scan.stickers) }
      }
    }
  }

  private func checkBar(_ scan: Waiting.Scan) -> some View {
    VStack(spacing: 8) {
      if scan.twice > 0 {
        Text("Change one of the names on two pieces first.").font(.subheadline).foregroundStyle(Color.missing)
      }
      BigButton(scan.check, systemImage: "checklist", prominent: true) {
        Task {
          await work.check()
          check()
        }
      }
      .disabled(!scan.canCheck || !work.turning.isEmpty)
    }
    .padding(.horizontal, 16)
    .padding(.vertical, 10)
    .background(.bar)
  }

  /// On to the next piece with no name, the top again after the last.
  private func next(after piece: Waiting.Cut, _ scroll: ScrollViewProxy) {
    let pieces = work.sheet?.scan?.pieces ?? []
    let waiting = pieces.filter { $0.sid.isEmpty && $0.first != piece.first }
    let to = (waiting.first { $0.at > piece.at } ?? waiting.first)?.first
    withAnimation { if let to { scroll.scrollTo(to, anchor: .top) } }
    if naming != nil { naming = to }
  }
}

/// One piece: the top of its first page, whose it is, and its pages.
private struct PieceCard: View {
  let work: AddWork
  let scan: Waiting.Scan
  let piece: Waiting.Cut
  @FocusState.Binding var naming: Int?
  let done: () -> Void
  @State private var top: UIImage?
  @State private var typed = ""
  @State private var fits: [Waiting.Fit] = []

  var body: some View {
    Card {
      VStack(alignment: .leading, spacing: 12) {
        if let top {
          Image(uiImage: top).resizable().scaledToFit().clipShape(.rect(cornerRadius: 8))
            .accessibilityLabel("Top of page \(piece.first)")
        }
        Text("Piece \(piece.at + 1) · \(piece.range)").font(.subheadline.weight(.semibold))
        if let offered = piece.offered {
          BigButton("\(offered.name)?", systemImage: "text.viewfinder") { take(offered.id) }.tint(.actionOnTint)
            .accessibilityLabel("Name read: \(offered.name). Put it on this piece.")
        }
        name
        if !piece.note.isEmpty {
          Text(piece.note).font(.subheadline).foregroundStyle(piece.twice ? Color.missing : Color.ink)
        }
        if piece.bySticker { Label("By Sticker", systemImage: "qrcode").font(.subheadline) }
        if piece.useSticker {
          Button("Use Sticker") { Task { await work.cut("useSticker", "\(piece.at)") } }
            .buttonStyle(.bordered).tint(.actionOnTint)
        }
        PageTiles(work: work, tiles: piece.pages)
        Flow {
          if piece.fewer { Button("One Page Fewer") { Task { await work.cut("fewer", "\(piece.at)") } } }
          if piece.more { Button("One Page More") { Task { await work.cut("more", "\(piece.at)") } } }
        }
        .buttonStyle(.bordered).tint(.actionOnTint)
      }
    }
    .task(id: piece.key) { if let page = work.pages[piece.key] { top = await PageReading.top(page) } }
    .onChange(of: piece.name, initial: true) { typed = piece.name }
    // Leaving the box half typed puts back the name it had.
    .onChange(of: naming) { if naming != piece.first { (typed, fits) = (piece.name, []) } }
  }

  @ViewBuilder private var name: some View {
    TextField("Who is on piece \(piece.at + 1)", text: $typed, prompt: Text("Type a name").foregroundStyle(Color.ink2))
      .focused($naming, equals: piece.first)
      .textInputAutocapitalization(.words)
      .autocorrectionDisabled()
      .submitLabel(.next)
      .modifier(Field())
      .task(id: typed) { fits = naming == piece.first && typed != piece.name ? await work.fits(piece, typed) : [] }
      .onSubmit { Task { await submit() } }
    ForEach(fits) { fit in
      Button {
        take(fit.id)
      } label: {
        Text(fit.on.isEmpty ? fit.name : "\(fit.name) · \(fit.on)")
          .frame(maxWidth: .infinity, minHeight: 28, alignment: .leading)
      }
      .buttonStyle(.bordered).tint(.actionOnTint)
    }
  }

  /// Return takes a name only when the letters fit exactly one student.
  private func submit() async {
    if typed == piece.name { return done() }
    if typed.trimmingCharacters(in: .whitespaces).isEmpty { return take("") }
    let fits = await work.fits(piece, typed)
    if fits.count == 1 { take(fits[0].id) } else { naming = piece.first }
  }

  private func take(_ student: String) {
    Task {
      await work.name(piece, student)
      fits = []
      done()
    }
  }
}

/// A piece's pages. A tap turns one, keeps a blank one or leaves it out.
private struct PageTiles: View {
  let work: AddWork
  let tiles: [Waiting.Tile]

  var body: some View {
    Flow(spacing: 12) {
      ForEach(tiles) { tile in
        Menu {
          if tile.out {
            Button("Keep", systemImage: "plus") { keep(tile, true) }
          } else {
            Button("Turn", systemImage: "rotate.right") { Task { await work.turn(tile) } }
            if tile.blank { Button("Leave Out", systemImage: "minus") { keep(tile, false) } }
          }
        } label: {
          VStack(spacing: 4) {
            Thumb(page: work.pages[tile.key], width: 64).opacity(tile.out ? 0.35 : 1)
              .overlay { if work.turning.contains(tile.no) { ProgressView() } }
            Text(tile.out ? "Left Out" : "\(tile.no)").font(.footnote.weight(.semibold)).foregroundStyle(Color.ink)
          }
        }
        .accessibilityLabel(tile.out ? "Page \(tile.no), blank, left out" : "Page \(tile.no)")
      }
    }
  }

  private func keep(_ tile: Waiting.Tile, _ on: Bool) { Task { await work.cut("keep", "\(tile.no)", "\(on)") } }
}
