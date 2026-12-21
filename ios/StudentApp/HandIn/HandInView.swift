import FullVisionKit
import PhotosUI
import SwiftUI
import VisionKit

/// Check and Hand In: the pages, the writing and the note, then Hand It In and how it went.
struct HandInView: View {
  let handIn: HandIn
  let piece: Piece
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    NavigationStack {
      Group {
        switch handIn.step {
        case .check: Gather(handIn: handIn, piece: piece)
        case .sending: HandInOutcome(handIn: handIn, look: .sending)
        case .waiting: HandInOutcome(handIn: handIn, look: .waiting)
        case .pageFailed(let at): HandInOutcome(handIn: handIn, look: .pageFailed(at))
        case .expired: HandInOutcome(handIn: handIn, look: .expired)
        case .done(let at): HandInOutcome(handIn: handIn, look: .done(at))
        }
      }
      .navigationTitle(piece.title)
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) { Button("Close", systemImage: "xmark") { dismiss() }.tint(.ink) }
      }
    }
  }
}

private struct Gather: View {
  @Bindable var handIn: HandIn
  let piece: Piece
  @Environment(Session.self) private var session
  @State private var camera = false
  @State private var files = false
  @State private var photos: [PhotosPickerItem] = []
  @State private var writing = false
  @State private var waitingWord: WordFile.Read?
  @State private var together: TeamScreen.Start?
  @FocusState private var noting: Bool

  /// Work Together, on a first hand-in only: not on a revision or a replacement (s/team.ts, blockHtml).
  private var team: TeamWork? { handIn.way == .new ? session.handIns?.team(piece.id) : nil }

  var body: some View {
    let takes = piece.takes
    Screen {
      Text("Check and Hand In").font(.title.bold()).padding(.top, 8).accessibilityAddTraits(.isHeader)
      if piece.work?.late_now == true { late }
      if piece.assessment.description != nil || !(piece.assessment.resources ?? []).isEmpty { about }
      if let team, team.offered { TeamBlock(team: team, open: $together) }
      if handIn.way != .revision, let plan = session.page?.piece(piece.id)?.plan { PlanAsk(plan: plan, handIn: handIn) }
      if !handIn.pages.isEmpty { Pages(handIn: handIn) }
      if let alone = handIn.alone { AloneFileCard(file: alone) { handIn.dropAlone() } }
      if let draft = handIn.writing, draft.hasWords {
        WritingCard(draft: draft, sends: takes.writing) { writing = true }
      }
      if let message = handIn.message { Message(text: message) }
      if handIn.isReading { ProgressView("Getting your pages…").frame(maxWidth: .infinity) }
      if handIn.isFull {
        Text("You can send \(handIn.room) pages at most.")
      } else if handIn.alone == nil {
        waysIn(takes)
      }
      note
      if session.demo != nil {
        Text("This is Demo Mode. Nothing is sent anywhere.").font(.footnote).foregroundStyle(Color.ink2)
      }
    }
    .scrollDismissesKeyboard(.interactively)
    .safeAreaInset(edge: .bottom) {
      BigButton(
        piece.work?.late_now == true ? "Hand It In Late" : "Hand It In", systemImage: "tray.and.arrow.up",
        prominent: true
      ) {
        noting = false
        Task { await handIn.go() }
      }
      .disabled(!handIn.hasSomething || handIn.isReading)
      .padding(.horizontal, 16)
      .padding(.vertical, 10)
      .frame(maxWidth: 720)
      .frame(maxWidth: .infinity)
      .background(.bar)
    }
    .navigationDestination(isPresented: $writing) {
      if let draft = handIn.writing { WritingView(draft: draft, word: waitingWord).onAppear { waitingWord = nil } }
    }
    .navigationDestination(item: $together) { _ in
      if let team { TeamScreen(team: team, title: piece.title, open: $together) }
    }
    .task { await team?.load() }
    .fullScreenCover(isPresented: $camera) {
      PageCamera { scans in
        camera = false
        Task { await handIn.add(scans, straightening: false) }
      }
      .ignoresSafeArea()
    }
    .fileImporter(
      isPresented: $files,
      allowedContentTypes: (takes.files ? [.pdf] : []) + (takes.photos ? [.image] : [])
        + (takes.writing ? [.wordDocument] : []) + (takes.files || takes.writing ? AloneFile.types : []),
      allowsMultipleSelection: true
    ) { chosen in
      guard case .success(var urls) = chosen else { return }
      // A PowerPoint, Excel, Keynote or Numbers file is handed in on its own, as it is (AloneFile.swift).
      if let url = urls.first(where: { AloneFile.kind(of: $0) != nil }) {
        if let file = AloneFile(url) { handIn.choose(file, alongside: urls.count > 1) } else { handIn.couldNotRead() }
        return
      }
      // A Word file becomes Write It Here's writing (s/send-word.ts), opened to check.
      if let word = urls.first(where: { $0.pathExtension.lowercased() == "docx" }), let draft = handIn.writing {
        urls.removeAll { $0.pathExtension.lowercased() == "docx" }
        if let read = try? WordFile.read(word) {
          if draft.hasWords { waitingWord = read } else { draft.bringIn(read) }
          writing = true
        } else {
          handIn.couldNotRead()
        }
      }
      let read = urls.compactMap { url in
        let allowed = url.startAccessingSecurityScopedResource()
        defer { if allowed { url.stopAccessingSecurityScopedResource() } }
        return try? Data(contentsOf: url)
      }
      Task {
        await handIn.add(read)
        if read.count < urls.count { handIn.couldNotRead() }
      }
    }
    .onChange(of: photos) {
      guard !photos.isEmpty else { return }
      let chosen = photos
      photos = []
      Task {
        var read: [Data] = []
        for item in chosen { if let data = try? await item.loadTransferable(type: Data.self) { read.append(data) } }
        await handIn.add(read)
        if read.count < chosen.count { handIn.couldNotRead() }
      }
    }
  }

  private var late: some View {
    Label {
      Text(
        piece.stand == .revise
          ? Day(piece.revision?.revise_by).map { "Revise by " + $0.withWeekday } ?? "Late"
          : piece.due.map { "Due " + $0.withWeekday } ?? "Late")
    } icon: {
      Image(systemName: "clock.fill")
    }
    .fontWeight(.semibold)
    .foregroundStyle(LevelLook(2).text)
    .padding(14)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(LevelLook(2).tint, in: .rect(cornerRadius: 16))
  }

  private var about: some View {
    Card {
      DisclosureGroup {
        VStack(alignment: .leading, spacing: 12) {
          if let words = piece.assessment.description { Text(words) }
          ForEach(piece.assessment.resources ?? [], id: \.id) { HandoutView(handout: $0) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.top, 12)
      } label: {
        Text("See the Assignment").multilineTextAlignment(.leading)
      }
    }
  }

  /// The ways in the teacher left on. Once something is added, Hand It In is the one filled button.
  @ViewBuilder private func waysIn(_ takes: WaysIn) -> some View {
    let first = !handIn.hasSomething
    let scans = takes.photos && VNDocumentCameraViewController.isSupported
    VStack(spacing: 10) {
      if scans { BigButton("Use the Camera", systemImage: "camera", prominent: first) { camera = true } }
      if takes.photos {
        let picker = PhotosPicker(
          selection: $photos, maxSelectionCount: handIn.room - handIn.pages.count, selectionBehavior: .ordered,
          matching: .images,
          preferredItemEncoding: .compatible
        ) {
          Label("Choose Photos", systemImage: "photo.on.rectangle").fontWeight(.semibold).frame(
            maxWidth: .infinity, minHeight: 28)
        }
        .controlSize(.large)
        if first, !scans { picker.buttonStyle(.borderedProminent) } else { picker.buttonStyle(.bordered) }
      }
      if takes.files || takes.photos {
        BigButton("Choose a File", systemImage: "folder", prominent: first && !takes.photos) { files = true }
      }
      if takes.writing, let draft = handIn.writing, !draft.hasWords {
        BigButton("Write It Here", systemImage: "keyboard", prominent: first && !takes.photos && !takes.files) {
          writing = true
        }
      }
    }
    .disabled(handIn.isReading)
  }

  private var note: some View {
    VStack(alignment: .leading, spacing: 8) {
      Text("Note for Your Teacher").font(.headline)
      Fitting(most: HandIn.noteRoom, text: $handIn.note) {
        TextField("Note for Your Teacher", text: $0, prompt: Text(verbatim: ""), axis: .vertical).focused($noting)
      }
      .lineLimit(4...)
      .padding(12)
      .background(.white, in: .rect(cornerRadius: 12))
      .overlay { RoundedRectangle(cornerRadius: 12).stroke(Color.hairline) }
      let left = HandIn.noteRoom - handIn.note.unicodeScalars.count
      if left <= 200 {
        Text(left == 0 ? "No room left in the note." : "\(left) characters left.").font(.footnote).foregroundStyle(
          Color.ink2)
      }
    }
  }
}

/// The pages in order. Hold one to move it or take it out.
private struct Pages: View {
  let handIn: HandIn

  var body: some View {
    LazyVGrid(
      columns: [GridItem(.adaptive(minimum: 100, maximum: 160), spacing: 12, alignment: .top)], alignment: .leading,
      spacing: 12
    ) {
      ForEach(Array(handIn.pages.enumerated()), id: \.element.id) { at, page in
        VStack(spacing: 4) {
          PageThumb(page: page)
            .accessibilityLabel("Page \(at + 1)")
            .contextMenu {
              if at > 0 {
                Button("Move Earlier", systemImage: "arrow.left") { withAnimation { handIn.move(page, by: -1) } }
              }
              if at < handIn.pages.count - 1 {
                Button("Move Later", systemImage: "arrow.right") { withAnimation { handIn.move(page, by: 1) } }
              }
              if !page.whole.isEmpty {
                Button("Use the Whole Photo", systemImage: "crop") { withAnimation { handIn.useWhole(page) } }
              }
              Button("Remove", systemImage: "trash", role: .destructive) { withAnimation { handIn.remove(page) } }
            }
            .overlay(alignment: .topTrailing) {
              Button {
                withAnimation { handIn.remove(page) }
              } label: {
                Image(systemName: "xmark.circle.fill").font(.title2).symbolRenderingMode(.palette).foregroundStyle(
                  .white, Color.black.opacity(0.65))
              }
              .frame(width: 44, height: 44)
              .accessibilityLabel("Remove Page \(at + 1)")
            }
          Text("\(at + 1)").font(.footnote.weight(.semibold)).accessibilityHidden(true)
        }
      }
    }
    let blurry = handIn.pages.indices.filter { handIn.pages[$0].looksBlurry }.map { "\($0 + 1)" }
    if !blurry.isEmpty {
      Label(
        (blurry.count == 1
          ? "Page \(blurry[0]) looks blurry."
          : "Pages \(blurry.formatted(.list(type: .and).locale(Locale(identifier: "en_US")))) look blurry.")
          + " Your teacher may not be able to read \(blurry.count == 1 ? "it" : "them").",
        systemImage: "eye.trianglebadge.exclamationmark"
      )
      .foregroundStyle(LevelLook(2).text)
    }
  }
}

struct PageThumb: View {
  let page: WorkPage

  var body: some View {
    if let image = UIImage(data: page.thumb) {
      Image(uiImage: image)
        .resizable()
        .scaledToFit()
        .clipShape(.rect(cornerRadius: 8))
        .overlay { RoundedRectangle(cornerRadius: 8).stroke(Color.black.opacity(0.16)) }
    }
  }
}

/// The writing's first line and a few after it.
private struct WritingCard: View {
  let draft: Writing
  let sends: Bool
  let edit: () -> Void

  var body: some View {
    Card {
      Pair {
        Text("Your Writing").font(.headline)
      } trailing: {
        Button("Edit", action: edit).buttonStyle(.bordered)
      }
      Text(draft.body.words).lineLimit(4).padding(.top, 6)
      if !sends {
        Text("Your writing is saved. It will not be sent. Your teacher is not taking writing for this assignment.")
          .font(.subheadline).foregroundStyle(Color.ink2).padding(.top, 8)
      }
    }
  }
}

/// Your Plan From Last Time and Did You Do It? (s/send-note.ts, planAsk): the student's own word on their plan, sent with
/// the work, or none.
private struct PlanAsk: View {
  let plan: Plan
  @Bindable var handIn: HandIn

  var body: some View {
    Card {
      Label("Your Plan From Last Time", systemImage: "arrow.uturn.forward.circle.fill")
        .font(.headline).foregroundStyle(Color.action)
      Text(plan.text)
      Text("Did You Do It?").font(.subheadline.weight(.bold)).padding(.top, 6)
      HStack(spacing: 8) {
        ForEach([("yes", "Yes"), ("partly", "Partly"), ("no", "Not This Time")], id: \.0) { value, words in
          let on = handIn.followed == value
          Button(words) { handIn.followed = on ? nil : value }
            .buttonStyle(.bordered)
            .buttonBorderShape(.roundedRectangle(radius: 8))
            .tint(on ? (value == "yes" ? LevelLook(3).line : Color.action) : Color.ink2)
            .fontWeight(on ? .bold : .regular)
            .accessibilityAddTraits(on ? .isSelected : [])
        }
      }
      .accessibilityElement(children: .contain)
      .accessibilityLabel("Did you follow your plan?")
    }
  }
}
