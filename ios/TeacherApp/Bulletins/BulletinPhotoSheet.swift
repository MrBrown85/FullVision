import FullVisionKit
import PhotosUI
import SwiftUI
import VisionKit

/// Post a Photo of the board (tab-bulletins.ts): Apple's document camera squares it, then a caption and Post. A phone
/// with no document camera (the simulator) chooses a photo instead.
struct BulletinPhotoSheet: View {
  let model: Bulletins
  @Environment(\.dismiss) private var dismiss
  @State private var draft = BulletinDraft()
  @State private var page: WorkPage?
  @State private var camera = false
  @State private var photo: PhotosPickerItem?

  private let hasCamera = VNDocumentCameraViewController.isSupported

  var body: some View {
    NavigationStack {
      Group {
        if let page, let image = UIImage(data: page.jpeg) { shot(image) } else { empty }
      }
      .navigationTitle("Post a Photo")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() }.disabled(draft.busy) }
        if page != nil {
          ToolbarItem(placement: .confirmationAction) {
            if draft.busy {
              ProgressView().accessibilityLabel("Sending")
            } else {
              Button("Post") { Task { await post() } }.fontWeight(.semibold)
            }
          }
        }
      }
    }
    .interactiveDismissDisabled(draft.busy)
    .fullScreenCover(isPresented: $camera) {
      PageCamera { scans in
        camera = false
        if let first = scans.first { take(first) }
      }
      .ignoresSafeArea()
    }
    .onAppear { camera = hasCamera && page == nil }
    .onChange(of: photo) {
      guard let chosen = photo else { return }
      photo = nil
      Task {
        if let data = try? await chosen.loadTransferable(type: Data.self) { take(data) } else { refuse() }
      }
    }
  }

  private var empty: some View {
    ContentUnavailableView {
      Label("Take a photo of the board.", systemImage: "camera")
    } description: {
      Text(draft.message)
    } actions: {
      choose("Take a Photo", "Choose a Photo")
    }
  }

  private func shot(_ image: UIImage) -> some View {
    Form {
      Image(uiImage: image).resizable().scaledToFit().frame(maxWidth: .infinity, maxHeight: 380)
        .accessibilityLabel("The photo to post")
      Section("Caption") {
        TextField("Caption", text: $draft.words, prompt: Text("Add a line (optional)"), axis: .vertical)
      }
      Section {
        choose("Retake", "Choose Another Photo")
      } footer: {
        Text("Check the photo for students’ faces before you post.").foregroundStyle(Color.ink)
      }
      if !draft.message.isEmpty { Text(draft.message) }
    }
  }

  @ViewBuilder private func choose(_ take: String, _ pick: String) -> some View {
    if hasCamera {
      Button(take, systemImage: "camera") { camera = true }.disabled(draft.busy)
    } else {
      PhotosPicker(selection: $photo, matching: .images, preferredItemEncoding: .compatible) {
        Label(pick, systemImage: "photo.on.rectangle")
      }
      .disabled(draft.busy)
    }
  }

  private func take(_ data: Data) {
    guard let taken = WorkPage.photo(data) else { return refuse() }
    page = taken
    draft.message = ""
  }

  private func refuse() { draft.message = "That photo couldn't be used. Try another." }

  private func post() async {
    guard let page else { return }
    draft.files = [BulletinDraft.NewFile(kind: "photo", title: "Photo of the Board", pages: [page])]
    if await model.post(draft) { dismiss() }
  }
}
