import FullVisionKit
import SwiftUI
import TeacherKit

/// Split the Scan: how many pages each student has, the blank ones left out, and whose
/// each piece is. A name read from a page is only offered; a tap puts it on.
struct PiecesView: View {
  let work: AddWork
  let check: () -> Void
  /// The piece being named, by its first page.
  @FocusState private var naming: Double?
  @Environment(\.scenePhase) private var phase

  var body: some View {
    Group {
      if let sheet = work.sheet, let scan = sheet.shown.scan?.split {
        ScrollViewReader { scroll in
          Screen(lazy: true) {
            ForEach([work.refused ?? "", scan.said].filter { !$0.isEmpty }, id: \.self) { Message(text: $0) }
            settings(scan).padding(.top, 12)
            ForEach(scan.page.pieces, id: \.first) { piece in
              PieceCard(work: work, scan: scan, piece: piece, naming: $naming) { next(after: piece, scroll) }
                .id(piece.first)
            }
            if scan.page.pieces.isEmpty { everyPageOut(scan) }
          }
          .scrollDismissesKeyboard(.interactively)
        }
        .safeAreaInset(edge: .bottom) { if naming == nil, scan.page.named > 0 { checkBar(sheet, scan) } }
        // Stopped while the app is away; the names still to read are read on coming back.
        .task(id: phase == .active ? scan.page.pieces.map { work.look(ofPage: $0.first)?.photo } : []) {
          if phase == .active { await work.readNames() }
        }
      }
    }
    .navigationTitle("Split the Scan")
    .navigationBarTitleDisplayMode(.inline)
  }

  /// Its pages, to keep one of.
  private func everyPageOut(_ scan: Rules.SplitShown) -> some View {
    Card {
      Text(Rules.AddWorkLabels.everyPageOut)
      let sheets = scan.looks.map { PageTiles.Sheet(no: $0.no, isOut: true, mayLeaveOut: false) }
      PageTiles(work: work, scan: scan, sheets: sheets).padding(.top, 12)
    }
  }

  private func settings(_ scan: Rules.SplitShown) -> some View {
    Card {
      VStack(alignment: .leading, spacing: 12) {
        if !scan.setup.isEmpty {
          Text(scan.setup).font(.subheadline)
          Button(Rules.AddWorkLabels.startFresh) { Task { await work.cut(.fresh, 0) } }
            .buttonStyle(.bordered).tint(.actionOnTint)
        }
        Stepper(
          value: Binding {
            Int(scan.perStudent)
          } set: { per in
            Task { await work.cut(.per, Double(per)) }
          }, in: 1...30
        ) {
          Text("Pages per Student: \(Int(scan.perStudent))").fontWeight(.semibold)
        }
        Toggle(
          "Leave Out Blank Pages",
          isOn: Binding {
            scan.leavesBlanksOut
          } set: { on in
            Task { await work.cut(.blanks, on) }
          })
        Text(scan.page.blanks).font(.subheadline)
        Toggle(
          "Class List Order",
          isOn: Binding {
            scan.isInListOrder
          } set: { on in
            Task { await work.cut(.listOrder, on) }
          })
        if scan.page.isOrderWrong { Text(scan.page.order).font(.subheadline).foregroundStyle(Color.missing) }
        Divider()
        Text(scan.page.line)
        Text("\(Int(scan.page.named)) named · \(Int(scan.page.toName)) to name").fontWeight(.semibold)
        if !scan.page.stickers.isEmpty { Text(scan.page.stickers) }
      }
    }
  }

  private func checkBar(_ sheet: Rules.PhoneAddWork, _ scan: Rules.SplitShown) -> some View {
    VStack(spacing: 8) {
      if scan.page.onTwo > 0 {
        Text("Change one of the names on two pieces first.").font(.subheadline).foregroundStyle(Color.missing)
      }
      BigButton(sheet.checkWords, systemImage: "checklist", prominent: true, action: check)
        .disabled(sheet.check == nil)
    }
    .padding(.horizontal, 16)
    .padding(.vertical, 10)
    .background(.bar)
  }

  /// On to the next piece with no name, the top again after the last.
  private func next(after piece: Rules.PieceShown, _ scroll: ScrollViewProxy) {
    let waiting = work.pieces.filter { $0.studentId == nil && $0.first != piece.first }
    let to = (waiting.first { $0.at > piece.at } ?? waiting.first)?.first
    withAnimation { if let to { scroll.scrollTo(to, anchor: .top) } }
    if naming != nil { naming = to }
  }
}

/// One piece: the top of its first page, whose it is, and its pages.
private struct PieceCard: View {
  let work: AddWork
  let scan: Rules.SplitShown
  let piece: Rules.PieceShown
  @FocusState.Binding var naming: Double?
  let done: () -> Void
  @State private var top: UIImage?
  @State private var typed = ""
  @State private var fits: [Rules.NameOffer] = []

  private var offered: Rules.PieceName? { work.sheet?.names.first { $0.first == piece.first && $0.studentId != nil } }
  private var photo: String { scan.looks.first { $0.no == piece.first }?.photo ?? "" }

  var body: some View {
    Card {
      VStack(alignment: .leading, spacing: 12) {
        if let top {
          Image(uiImage: top).resizable().scaledToFit().clipShape(.rect(cornerRadius: 8))
            .accessibilityLabel("Top of page \(Int(piece.first))")
        }
        Text(piece.title).font(.subheadline.weight(.semibold))
        if let offered, let student = offered.studentId {
          BigButton("\(offered.name)?", systemImage: "text.viewfinder") { take(student) }.tint(.actionOnTint)
            .accessibilityLabel("Name read: \(offered.name). Put it on this piece.")
        }
        name
        if !piece.note.isEmpty {
          Text(piece.note).font(.subheadline).foregroundStyle(piece.isTwice ? Color.missing : Color.ink)
        }
        if piece.isBySticker { Label("By Sticker", systemImage: "qrcode").font(.subheadline) }
        if !piece.sticker.isEmpty { Text(piece.sticker).font(.subheadline) }
        if piece.mayUseSticker {
          Button("Use Sticker") { Task { await work.cut(.letGo, piece.at) } }
            .buttonStyle(.bordered).tint(.actionOnTint)
        }
        PageTiles(
          work: work, scan: scan,
          sheets: piece.sheets.map { PageTiles.Sheet(no: $0.no, isOut: $0.isOut, mayLeaveOut: $0.mayLeaveOut) })
        Flow {
          if piece.mayFewer { Button("One Page Fewer") { Task { await work.cut(.fewer, piece.at) } } }
          if piece.mayMore { Button("One Page More") { Task { await work.cut(.more, piece.at) } } }
        }
        .buttonStyle(.bordered).tint(.actionOnTint)
      }
    }
    .task(id: photo) { top = await work.top(ofPage: piece.first) }
    .onChange(of: piece.name, initial: true) { typed = piece.name }
    // Leaving the box half typed puts back the name it had.
    .onChange(of: naming) { if naming != piece.first { (typed, fits) = (piece.name, []) } }
  }

  @ViewBuilder private var name: some View {
    TextField(
      "Who is on piece \(Int(piece.at) + 1)", text: $typed, prompt: Text("Type a name").foregroundStyle(Color.ink2)
    )
    .focused($naming, equals: piece.first)
    .textInputAutocapitalization(.words)
    .autocorrectionDisabled()
    .submitLabel(.next)
    .modifier(Field())
    .task(id: typed) { fits = naming == piece.first && typed != piece.name ? await work.fits(piece, typed) : [] }
    .onSubmit { Task { await submit() } }
    ForEach(fits, id: \.studentId) { fit in
      Button {
        take(fit.studentId)
      } label: {
        Text(fit.on.isEmpty ? fit.words : "\(fit.words) \(fit.on)")
          .frame(maxWidth: .infinity, minHeight: 28, alignment: .leading)
      }
      .buttonStyle(.bordered).tint(.actionOnTint)
    }
  }

  /// Return takes a name only when the letters fit exactly one student.
  private func submit() async {
    if typed == piece.name { return done() }
    guard await work.typed(piece, typed) else {
      naming = piece.first
      return
    }
    fits = []
    done()
  }

  private func take(_ student: Door.StudentId) {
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
  let scan: Rules.SplitShown
  let sheets: [Sheet]

  struct Sheet {
    let no: Double
    let isOut: Bool, mayLeaveOut: Bool
  }

  var body: some View {
    Flow(spacing: 12) {
      ForEach(sheets, id: \.no) { sheet in
        Menu {
          if sheet.isOut {
            Button("Keep", systemImage: "plus") { Task { await work.cut(.keep, sheet.no) } }
          } else {
            Button("Turn", systemImage: "rotate.right") { Task { await work.cut(.turn, sheet.no) } }
            if sheet.mayLeaveOut {
              Button("Leave Out", systemImage: "minus") { Task { await work.cut(.leaveOut, sheet.no) } }
            }
          }
        } label: {
          VStack(spacing: 4) {
            Thumb(image: work.thumb(work.look(ofPage: sheet.no)?.thumb), width: 64).opacity(sheet.isOut ? 0.35 : 1)
              .overlay { if scan.turning.contains(sheet.no) { ProgressView() } }
            Text(sheet.isOut ? "Left Out" : "\(Int(sheet.no))").font(.footnote.weight(.semibold)).foregroundStyle(
              Color.ink)
          }
        }
        .accessibilityLabel("Page \(Int(sheet.no))" + (sheet.isOut ? ", blank, left out" : ""))
      }
    }
  }
}
