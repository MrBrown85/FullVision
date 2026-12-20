import FullVisionKit
import PhotosUI
import SwiftUI
import VisionKit

/// Where a bulletin is written, as Messages and a comment box are: a field at the bottom of the feed that rides on the
/// keyboard. At rest it is a + and a field; while writing it grows into a card with what is attached above the words
/// and a row of tools and Post below them (teacher-mobile/bulletins-write.ts). Edit puts a sent bulletin in it, as
/// Messages' Edit does.
struct BulletinComposer: View {
  let model: Bulletins
  @Bindable var draft: BulletinDraft
  let pieces: [BulletinFeed.Piece]
  let today: String
  @FocusState private var writing: Bool
  @State private var returned: [ReturnedBulletin] = []
  @State private var replacing: ReturnedBulletin?
  @State private var camera = false
  @State private var fromPhotos = false
  @State private var fromFiles = false
  @State private var photo: PhotosPickerItem?
  @State private var linking = false

  private let hasCamera = VNDocumentCameraViewController.isSupported
  private var open: Bool { writing || !draft.isEmpty || draft.editing != nil || draft.isReminder }

  var body: some View {
    // One field throughout, so it keeps the keyboard as the bar opens into the card around it.
    HStack(alignment: .bottom, spacing: 8) {
      if !open { plus }
      card
    }
    .animation(.snappy(duration: 0.25), value: open)
    .padding(.horizontal, 12).padding(.vertical, 8)
    .task(id: model.cid) { await opened() }
    .onChange(of: draft.editing?.id) { if draft.editing != nil { writing = true } }
    .onChange(of: linking) { if !linking { writing = true } }
    .onChange(of: draft.words) {
      if draft.words.count > BulletinDraft.wordsMost {
        draft.words = String(draft.words.prefix(BulletinDraft.wordsMost))
      }
    }
    .fullScreenCover(isPresented: $camera) {
      PageCamera { scans in
        camera = false
        for scan in scans { draft.add(scan, named: "Photo") }
      }
      .ignoresSafeArea()
    }
    .photosPicker(isPresented: $fromPhotos, selection: $photo, matching: .images, preferredItemEncoding: .compatible)
    .fileImporter(isPresented: $fromFiles, allowedContentTypes: [.image, .pdf]) { chosen in
      guard case .success(let url) = chosen else { return }
      let allowed = url.startAccessingSecurityScopedResource()
      defer { if allowed { url.stopAccessingSecurityScopedResource() } }
      if let data = try? Data(contentsOf: url) { draft.add(data, named: url.lastPathComponent) } else { refuse() }
    }
    .onChange(of: photo) {
      guard let chosen = photo else { return }
      photo = nil
      Task {
        if let data = try? await chosen.loadTransferable(type: Data.self) {
          draft.add(data, named: "Photo")
        } else {
          refuse()
        }
      }
    }
    .modifier(LinkAlert(draft: draft, shown: $linking))
    .alert("Put It Back in the Box?", isPresented: .presence($replacing), presenting: replacing) { back in
      Button("Keep What I Have", role: .cancel) {}
      Button("Put It Back") { Task { await putBack(back) } }
    } message: { _ in
      Text("The box holds words you have not posted. What is in the box now is replaced.")
    }
  }

  // MARK: The bar and the card

  /// At rest, a + for what can go in a bulletin beside the field: Messages' bar.
  private var plus: some View {
    Menu {
      attachments
      Button("Make It a Reminder", systemImage: "pin") {
        draft.isReminder = true
        writing = true
      }
    } label: {
      Image(systemName: "plus").font(.body.weight(.medium)).foregroundStyle(Color.ink)
        .frame(width: 44, height: 44).contentShape(.circle)
    }
    .background(.white, in: .circle)
    .overlay(Circle().stroke(Color.hairline, lineWidth: 0.5))
    .shadow(color: .black.opacity(0.08), radius: 8, y: 2)
    .accessibilityLabel("Add to a Bulletin")
  }

  /// While writing, what is attached above the words and a comment box's tools below them.
  private var card: some View {
    VStack(alignment: .leading, spacing: 10) {
      if open {
        if draft.editing != nil { editingLine }
        ForEach(returned) {
          NotPostedOffer(back: $0, keep: { putBackOrAsk($0) }, drop: { back in Task { await drop(back) } })
        }
        BulletinAttached(draft: draft, pieces: pieces, today: today, link: { linking = true })
      }
      field.frame(minHeight: 24)
      if open {
        if !draft.message.isEmpty {
          Text(draft.message).font(.footnote).foregroundStyle(Color.ink).accessibilityAddTraits(.updatesFrequently)
        }
        tools
      }
    }
    .padding(.horizontal, 16).padding(.top, open ? 12 : 10).padding(.bottom, open ? 6 : 10)
    .frame(minHeight: 44)
    // Solid, as Messages' field is: the feed's blue bubbles do not show through the words.
    .background(.white, in: .rect(cornerRadius: open ? 26 : 22))
    .overlay(RoundedRectangle(cornerRadius: open ? 26 : 22).stroke(Color.hairline, lineWidth: 0.5))
    .shadow(color: .black.opacity(0.08), radius: 10, y: 2)
  }

  private var field: some View {
    TextField("Write a Bulletin", text: $draft.words, axis: .vertical)
      .lineLimit(1...7)
      .font(.body)
      .focused($writing)
      .accessibilityLabel("Words")
  }

  private var editingLine: some View {
    HStack {
      Label("Editing Bulletin", systemImage: "pencil").font(.footnote.weight(.semibold)).foregroundStyle(Color.ink2)
      Spacer()
      Button {
        model.editing = nil
        writing = false
      } label: {
        Image(systemName: "xmark").font(.footnote.weight(.semibold)).foregroundStyle(Color.ink2)
          .frame(width: 32, height: 24).contentShape(.rect)
      }
      .accessibilityLabel("Stop Editing")
      .disabled(draft.busy)
    }
  }

  /// A comment box's row: what can be added, then the two choices, then Post.
  private var tools: some View {
    HStack(spacing: 2) {
      if hasCamera { tool("camera", "Take a Photo") { camera = true } }
      tool("photo", "Add a Photo") { fromPhotos = true }
      tool("paperclip", "Add a File") { fromFiles = true }
      tool("link", "Add a Link") { linking = true }
      Divider().frame(height: 22).padding(.horizontal, 6)
      choice("pin", "Reminder", on: $draft.isReminder)
      choice("face.smiling", "Let Students React", on: $draft.reactions)
      Spacer(minLength: 0)
      send
    }
    .disabled(draft.busy)
  }

  private func tool(_ icon: String, _ name: String, _ act: @escaping () -> Void) -> some View {
    Button(action: act) {
      Image(systemName: icon).font(.body).foregroundStyle(Color.ink2).frame(width: 38, height: 38).contentShape(.rect)
    }
    .accessibilityLabel(name)
  }

  /// A switch drawn as a tool: filled and blue while on.
  private func choice(_ icon: String, _ name: String, on: Binding<Bool>) -> some View {
    Button {
      on.wrappedValue.toggle()
    } label: {
      Image(systemName: on.wrappedValue ? icon + ".fill" : icon).font(.body)
        .foregroundStyle(on.wrappedValue ? Color.action : Color.ink2)
        .frame(width: 38, height: 38).contentShape(.rect)
    }
    .accessibilityLabel(name)
    .accessibilityValue(on.wrappedValue ? "On" : "Off")
    .accessibilityAddTraits(on.wrappedValue ? .isSelected : [])
  }

  @ViewBuilder private var send: some View {
    if draft.busy {
      ProgressView().frame(width: 38, height: 38).accessibilityLabel("Sending")
    } else {
      let saving = draft.editing != nil
      Button {
        Task { await post() }
      } label: {
        Image(systemName: saving ? "checkmark" : "arrow.up").font(.body.weight(.bold)).foregroundStyle(.white)
          .frame(width: 34, height: 34).background(Color.action.opacity(draft.isEmpty ? 0.35 : 1), in: .circle)
      }
      .disabled(draft.isEmpty)
      .accessibilityLabel(saving ? "Save" : "Post")
    }
  }

  @ViewBuilder private var attachments: some View {
    if hasCamera { Button("Take a Photo", systemImage: "camera") { camera = true } }
    Button("Add a Photo", systemImage: "photo") { fromPhotos = true }
    Button("Add a File", systemImage: "paperclip") { fromFiles = true }
    Button("Add a Link", systemImage: "link") { linking = true }
  }

  // MARK: Doing

  private func post() async {
    let editing = draft.editing != nil
    let done = editing ? await model.save(draft) : await model.post(draft)
    guard done else { return }
    if editing {
      model.editing = nil
      writing = false
    }
  }

  private func refuse() { draft.message = "That file couldn't be used. Choose a photo or a PDF." }

  /// A bulletin that was not posted comes back into an empty box; into one holding words it is only offered.
  private func opened() async {
    returned = await model.returned()
    if !draft.busy, draft.editing == nil, draft.isEmpty, let last = returned.last {
      await putBack(last)
      draft.message =
        "This bulletin was not posted, so its words are back in the box."
        + (last.message.isEmpty ? "" : " " + last.message)
    }
  }

  private func putBackOrAsk(_ back: ReturnedBulletin) {
    if draft.isEmpty { Task { await putBack(back) } } else { replacing = back }
  }

  private func putBack(_ back: ReturnedBulletin) async {
    draft.fill(back)
    draft.message = ""
    await drop(back)
  }

  private func drop(_ back: ReturnedBulletin) async {
    await model.dropReturned(back.key)
    returned.removeAll { $0.key == back.key }
  }
}
