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
        case .sending: Outcome(handIn: handIn, look: .sending)
        case .waiting: Outcome(handIn: handIn, look: .waiting)
        case .pageFailed(let at): Outcome(handIn: handIn, look: .pageFailed(at))
        case .expired: Outcome(handIn: handIn, look: .expired)
        case .done(let at): Outcome(handIn: handIn, look: .done(at))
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
  @FocusState private var noting: Bool

  var body: some View {
    let takes = piece.takes
    Screen {
      Text("Check and Hand In").font(.title.bold()).padding(.top, 8).accessibilityAddTraits(.isHeader)
      if piece.work?.late_now == true { late }
      if piece.assessment.description != nil || !(piece.assessment.resources ?? []).isEmpty { about }
      if !handIn.pages.isEmpty { Pages(handIn: handIn) }
      if let draft = handIn.writing, draft.hasWords { WritingCard(draft: draft, sends: takes.writing) { writing = true } }
      if let message = handIn.message { Message(text: message) }
      if handIn.isReading { ProgressView("Getting your pages…").frame(maxWidth: .infinity) }
      if handIn.isFull { Text("You can send \(handIn.room) pages at most.") } else { waysIn(takes) }
      note
      if session.demo != nil { Text("This is Demo Mode. Nothing is sent anywhere.").font(.footnote).foregroundStyle(Color.ink2) }
    }
    .scrollDismissesKeyboard(.interactively)
    .safeAreaInset(edge: .bottom) {
      BigButton(piece.work?.late_now == true ? "Hand It In Late" : "Hand It In", systemImage: "tray.and.arrow.up", prominent: true) {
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
    .navigationDestination(isPresented: $writing) { if let draft = handIn.writing { WritingView(draft: draft) } }
    .fullScreenCover(isPresented: $camera) {
      PageCamera { scans in
        camera = false
        Task { await handIn.add(scans) }
      }
      .ignoresSafeArea()
    }
    .fileImporter(
      isPresented: $files, allowedContentTypes: (takes.files ? [.pdf] : []) + (takes.photos ? [.image] : []),
      allowsMultipleSelection: true
    ) { chosen in
      guard case .success(let urls) = chosen else { return }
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
      Text(piece.stand == .revise ? Day(piece.revision?.revise_by).map { "Revise by " + $0.withWeekday } ?? "Late" : piece.due.map { "Due " + $0.withWeekday } ?? "Late")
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
  @ViewBuilder private func waysIn(_ takes: (photos: Bool, files: Bool, writing: Bool)) -> some View {
    let first = !handIn.hasSomething
    let scans = takes.photos && VNDocumentCameraViewController.isSupported
    VStack(spacing: 10) {
      if scans { BigButton("Use the Camera", systemImage: "camera", prominent: first) { camera = true } }
      if takes.photos {
        let picker = PhotosPicker(
          selection: $photos, maxSelectionCount: handIn.room - handIn.pages.count, selectionBehavior: .ordered, matching: .images,
          preferredItemEncoding: .compatible
        ) {
          Label("Choose Photos", systemImage: "photo.on.rectangle").fontWeight(.semibold).frame(maxWidth: .infinity, minHeight: 28)
        }
        .controlSize(.large)
        if first, !scans { picker.buttonStyle(.borderedProminent) } else { picker.buttonStyle(.bordered) }
      }
      if takes.files || takes.photos {
        BigButton("Choose a File", systemImage: "folder", prominent: first && !takes.photos) { files = true }
      }
      if takes.writing, let draft = handIn.writing, !draft.hasWords {
        BigButton("Write It Here", systemImage: "keyboard", prominent: first && !takes.photos && !takes.files) { writing = true }
      }
    }
    .disabled(handIn.isReading)
  }

  private var note: some View {
    VStack(alignment: .leading, spacing: 8) {
      Text("Note for Your Teacher").font(.headline)
      TextField("Note for Your Teacher", text: $handIn.note, prompt: Text(verbatim: ""), axis: .vertical)
        .lineLimit(4...)
        .focused($noting)
        .padding(12)
        .background(.white, in: .rect(cornerRadius: 12))
        .overlay { RoundedRectangle(cornerRadius: 12).stroke(Color.hairline) }
      let left = HandIn.noteRoom - handIn.note.count
      if left <= 200 {
        Text(left == 0 ? "No room left in the note." : "\(left) characters left.").font(.footnote).foregroundStyle(Color.ink2)
      }
    }
  }
}

/// The pages in order. Hold one to move it or take it out.
private struct Pages: View {
  let handIn: HandIn

  var body: some View {
    LazyVGrid(columns: [GridItem(.adaptive(minimum: 100, maximum: 160), spacing: 12, alignment: .top)], alignment: .leading, spacing: 12) {
      ForEach(Array(handIn.pages.enumerated()), id: \.element.id) { at, page in
        VStack(spacing: 4) {
          PageThumb(page: page)
            .accessibilityLabel("Page \(at + 1)")
            .contextMenu {
              if at > 0 { Button("Move Earlier", systemImage: "arrow.left") { withAnimation { handIn.move(page, by: -1) } } }
              if at < handIn.pages.count - 1 {
                Button("Move Later", systemImage: "arrow.right") { withAnimation { handIn.move(page, by: 1) } }
              }
              Button("Remove", systemImage: "trash", role: .destructive) { withAnimation { handIn.remove(page) } }
            }
            .overlay(alignment: .topTrailing) {
              Button { withAnimation { handIn.remove(page) } } label: {
                Image(systemName: "xmark.circle.fill").font(.title2).symbolRenderingMode(.palette).foregroundStyle(.white, Color.black.opacity(0.65))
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
        (blurry.count == 1 ? "Page \(blurry[0]) looks blurry." : "Pages \(blurry.formatted(.list(type: .and).locale(Locale(identifier: "en_US")))) look blurry.")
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
        Button(draft.canEdit ? "Edit" : "Read", action: edit).buttonStyle(.bordered)
      }
      Text(draft.body.words).lineLimit(4).padding(.top, 6)
      if !sends {
        Text("Your writing is saved. It will not be sent. Your teacher is not taking writing for this assignment.")
          .font(.subheadline).foregroundStyle(Color.ink2).padding(.top, 8)
      }
    }
  }
}

/// Where a hand-in stands once Hand It In is pressed.
private struct Outcome: View {
  enum Look: Equatable { case sending, waiting, pageFailed(Int), expired, done(Date) }

  let handIn: HandIn
  let look: Look
  @Environment(Session.self) private var session
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    ScrollView {
      VStack(spacing: 20) {
        Image(systemName: icon)
          .font(.system(size: 64))
          .foregroundStyle(colour)
          .symbolEffect(.bounce, value: look == .sending)
          .accessibilityHidden(true)
        Text(title).font(.title.bold()).accessibilityAddTraits(.isHeader)
        if !words.isEmpty { Text(words) }
        if look == .sending, !handIn.pages.isEmpty {
          ProgressView(value: Double(handIn.upCount), total: Double(handIn.pages.count)).frame(maxWidth: 280)
        } else if look == .sending {
          ProgressView()
        }
        ScrollView(.horizontal) {
          HStack(spacing: 10) {
            ForEach(Array(handIn.pages.enumerated()), id: \.element.id) { at, page in
              PageThumb(page: page)
                .frame(height: 110)
                .overlay(alignment: .bottomTrailing) { mark(at, page) }
                .accessibilityLabel("Page \(at + 1)" + (page.isUp || isDone ? ", sent" : look == .pageFailed(at) ? ", didn’t send" : ""))
            }
          }
          .padding(6)
        }
        .scrollBounceBehavior(.basedOnSize, axes: .horizontal)
        .defaultScrollAnchor(.center, for: .alignment)
        buttons
      }
      .multilineTextAlignment(.center)
      .padding(24)
      .frame(maxWidth: 520)
      .frame(maxWidth: .infinity)
    }
    .background(Color.page)
    .onAppear(perform: say)
    .onChange(of: look, say)
  }

  private func say() { if look != .sending { AccessibilityNotification.Announcement(title).post() } }
  private var isDone: Bool { if case .done = look { true } else { false } }
  private var one: Bool { handIn.pages.count == 1 }

  private var title: String {
    switch look {
    case .sending: "Handing In…"
    case .waiting: "Not Handed In Yet"
    case .pageFailed(let at): "Page \(at + 1) Wasn’t Handed In"
    case .expired: "Not Handed In"
    case .done: "Handed In"
    }
  }
  private var words: String {
    let device = UIDevice.current.userInterfaceIdiom == .pad ? "iPad" : "iPhone"
    switch look {
    case .sending: return handIn.pages.isEmpty ? "" : "\(handIn.upCount) of \(handIn.pages.count) sent"
    case .waiting where handIn.pages.isEmpty: return "Your writing is saved. It will be handed in when you’re back online."
    case .waiting:
      return (one ? "Your photo is" : "Your \(handIn.pages.count) photos are") + " saved on this \(device). \(one ? "It’ll" : "They’ll") send when you’re back online."
    case .pageFailed:
      let by = handIn.finishBy.map { " Finish by " + Day.withTime($0) + ", or you’ll need to send \(one ? "it" : "them all") again." } ?? ""
      return "Your pages are still on this \(device)." + by + " Your teacher sees your work once every page is sent."
    case .expired:
      return "This took too long and was stopped. Your \(handIn.pages.isEmpty ? "writing is" : one ? "photo is" : "photos are") still here. Hand it in again."
    case .done(let at): return Day.withTime(at)
    }
  }
  private var icon: String {
    switch look {
    case .sending: "tray.and.arrow.up"
    case .waiting: "wifi.slash"
    case .pageFailed: "exclamationmark.circle.fill"
    case .expired: "clock.badge.exclamationmark"
    case .done: "checkmark.circle.fill"
    }
  }
  private var colour: Color {
    switch look {
    case .sending: .action
    case .waiting, .expired: LevelLook(2).line
    case .pageFailed: .missing
    case .done: .handedIn
    }
  }

  @ViewBuilder private func mark(_ at: Int, _ page: WorkPage) -> some View {
    if page.isUp || isDone {
      Image(systemName: "checkmark.circle.fill").symbolRenderingMode(.palette).foregroundStyle(.white, LevelLook(3).line).offset(x: 6, y: 6)
    } else if look == .pageFailed(at) {
      Image(systemName: "exclamationmark.circle.fill").symbolRenderingMode(.palette).foregroundStyle(.white, Color.missing).offset(x: 6, y: 6)
    }
  }

  private func back() {
    dismiss()
    session.showOnAssignments(handIn.piece)
  }

  @ViewBuilder private var buttons: some View {
    VStack(spacing: 10) {
      switch look {
      case .sending: EmptyView()
      case .waiting:
        BigButton("Try Again Now", systemImage: "arrow.clockwise", prominent: true) { Task { await handIn.go() } }
        BigButton("Back to Assignments", systemImage: "list.bullet", action: back)
      case .pageFailed(let at):
        BigButton("Hand In Page \(at + 1) Again", systemImage: "arrow.clockwise", prominent: true) { Task { await handIn.go() } }
        if handIn.pages.indices.contains(at) {
          BigButton("Remove Page \(at + 1)", systemImage: "trash") { handIn.remove(handIn.pages[at]) }
        }
        Text("If it keeps failing, show your teacher this screen.").font(.footnote).foregroundStyle(Color.ink2)
      case .expired: BigButton("Hand It In Again", systemImage: "tray.and.arrow.up", prominent: true) { Task { await handIn.go() } }
      case .done: BigButton("Back to Assignments", systemImage: "list.bullet", prominent: true, action: back)
      }
    }
    .padding(.top, 8)
  }
}
