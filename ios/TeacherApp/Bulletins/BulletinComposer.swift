import FullVisionKit
import PhotosUI
import SwiftUI
import TeacherKit
import VisionKit

/// Where a bulletin is written, as Messages and a comment box are: a field at the bottom of the feed that rides on the
/// keyboard. The button beside Search opens this card, with what is attached above the
/// words and a row of tools and Post below them (teacher-mobile/bulletins-write.ts). Edit puts a sent bulletin in it,
/// as Messages' Edit does.
struct BulletinComposer: View {
  let model: Bulletins
  @Bindable var draft: BulletinDraft
  let pieces: [Door.LinkableWork]
  let today: String
  @FocusState private var writing: Bool
  @State private var returned: [Rules.BulletinNotPosted] = []
  @State private var replacing: Rules.BulletinNotPosted?
  @State private var photo: PhotosPickerItem?
  @State private var went = 0
  @Environment(\.accessibilityReduceMotion) private var still

  private struct Opened: Equatable {
    let classId: Door.ClassId?
    let turn: Int
  }

  private let hasCamera = VNDocumentCameraViewController.isSupported
  private var composer: BulletinComposing { model.composer }

  var body: some View {
    @Bindable var composer = model.composer
    // Always there, though empty at rest: it keeps what is written.
    VStack(spacing: 0) {
      if model.isWriting {
        card.padding(.horizontal, 12).padding(.vertical, 8)
          // Search has gone by now, so the card is there at once, and grows out of its place.
          .transition(
            .asymmetric(insertion: still ? .identity : .scale(scale: 0.94, anchor: .bottom), removal: .opacity))
      }
    }
    .animation(.snappy(duration: 0.25), value: model.isWriting)
    .task(id: Opened(classId: model.classId, turn: model.boxTurn)) { await opened() }
    .task(id: draft.kept) { await model.keep(draft) }
    .onChange(of: draft.files.map(\.id)) { model.keepFiles(draft) }
    // A small tap, as a message going gives.
    .sensoryFeedback(.impact(weight: .light), trigger: went)
    .onChange(of: writing) { composer.writing = writing }
    .onChange(of: composer.writing) { if !composer.writing { writing = false } }
    .onDisappear { composer.writing = false }
    .onChange(of: draft.editing?.id) { if draft.editing != nil { composer.calling = true } }
    .onChange(of: composer.linking) { if !composer.linking { composer.calling = true } }
    .onChange(of: draft.words) {
      if draft.words.count > BulletinDraft.wordsMost {
        draft.words = String(draft.words.prefix(BulletinDraft.wordsMost))
      }
    }
    .fullScreenCover(isPresented: $composer.camera) {
      PageCamera { scans in
        composer.camera = false
        for scan in scans { draft.add(scan, named: "Photo") }
      }
      .ignoresSafeArea()
    }
    .photosPicker(
      isPresented: $composer.fromPhotos, selection: $photo, matching: .images, preferredItemEncoding: .compatible
    )
    .fileImporter(isPresented: $composer.fromFiles, allowedContentTypes: [.image, .pdf]) { chosen in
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
    .modifier(LinkAlert(draft: draft, shown: $composer.linking))
    .alert("Put It Back in the Box?", isPresented: .presence($replacing), presenting: replacing) { back in
      Button("Keep What I Have", role: .cancel) {}
      Button("Put It Back") { Task { await putBack(back) } }
    } message: { _ in
      Text("The box holds words you have not posted. What is in the box now is replaced.")
    }
  }

  // MARK: The card

  /// While writing, what is attached above the words and a comment box's tools below them.
  private var card: some View {
    VStack(alignment: .leading, spacing: 10) {
      if draft.editing != nil { editingLine }
      ForEach(returned, id: \.key) {
        NotPostedOffer(back: $0, keep: { putBackOrAsk($0) }, drop: { back in Task { await drop(back) } })
      }
      BulletinAttached(draft: draft, pieces: pieces, today: today, link: { composer.linking = true })
      field.frame(minHeight: 24)
      if !draft.message.isEmpty {
        Text(draft.message).font(.footnote).foregroundStyle(Color.ink).accessibilityAddTraits(.updatesFrequently)
      }
      tools
    }
    .padding(.horizontal, 16).padding(.top, 12).padding(.bottom, 6)
    // Solid, as Messages' field is: the feed's blue bubbles do not show through the words.
    .background(.white, in: .rect(cornerRadius: 26))
    .overlay(RoundedRectangle(cornerRadius: 26).stroke(Color.hairline, lineWidth: 0.5))
    .shadow(color: .black.opacity(0.08), radius: 10, y: 2)
  }

  private var field: some View {
    TextField("Write a Bulletin", text: $draft.words, axis: .vertical)
      .lineLimit(1...7)
      .font(.body)
      .focused($writing)
      .accessibilityLabel("Words")
      .task(id: composer.calling) {
        guard composer.calling else { return }
        // Both at once: with neither, the card would close before the keyboard came.
        (writing, composer.writing) = (true, true)
        composer.calling = false
      }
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
      if hasCamera { tool("camera", "Take a Photo") { composer.camera = true } }
      tool("photo", "Add a Photo") { composer.fromPhotos = true }
      tool("paperclip", "Add a File") { composer.fromFiles = true }
      tool("link", "Add a Link") { composer.linking = true }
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

  // MARK: Doing

  private func post() async {
    let editing = draft.editing != nil
    let done = editing ? await model.save(draft) : await model.post(draft)
    guard done else { return }
    went += 1
    if editing {
      model.editing = nil
      writing = false
    }
  }

  private func refuse() { draft.message = "That file couldn't be used. Choose a photo or a PDF." }

  /// A bulletin that was not posted comes back into an empty box; into one holding words it is only offered.
  private func opened() async {
    returned = await model.notPosted()
    if !draft.busy, draft.editing == nil, draft.isEmpty, let last = returned.last {
      await putBack(last)
      draft.message =
        "This bulletin was not posted, so its words are back in the box."
        + (last.why.isEmpty ? "" : " " + last.why)
    }
  }

  private func putBackOrAsk(_ back: Rules.BulletinNotPosted) {
    if draft.isEmpty { Task { await putBack(back) } } else { replacing = back }
  }

  private func putBack(_ back: Rules.BulletinNotPosted) async {
    draft.fill(back.words)
    draft.message = ""
    await drop(back)
  }

  private func drop(_ back: Rules.BulletinNotPosted) async {
    await model.dropNotPosted(back.key)
    returned.removeAll { $0.key == back.key }
  }
}
