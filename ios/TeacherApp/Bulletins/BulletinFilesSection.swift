import FullVisionKit
import PhotosUI
import SwiftUI

/// A bulletin's files in Write a Bulletin: a sent one's own, then the new ones, each with Remove, and Add a File.
struct BulletinFilesSection: View {
  @Bindable var draft: BulletinDraft
  @State private var fromPhotos = false
  @State private var fromFiles = false
  @State private var photo: PhotosPickerItem?

  var body: some View {
    Section {
      ForEach(draft.editing?.files.filter { !draft.removed.contains($0.id) } ?? [], id: \.id) { file in
        row(file.isPhoto ? "Photo" : "PDF", title: file.title, pages: file.pages) { draft.removed.append(file.id) }
      }
      ForEach(draft.files) { file in
        row(file.kind == "pdf" ? "PDF" : "Photo", title: file.title, pages: file.pages.count) {
          draft.files.removeAll { $0.id == file.id }
        }
      }
      Menu {
        Button("Photo Library", systemImage: "photo.on.rectangle") { fromPhotos = true }
        Button("Files", systemImage: "folder") { fromFiles = true }
      } label: {
        Label("Add a File", systemImage: "paperclip")
      }
      .disabled(draft.busy)
    }
    .photosPicker(isPresented: $fromPhotos, selection: $photo, matching: .images, preferredItemEncoding: .compatible)
    .fileImporter(isPresented: $fromFiles, allowedContentTypes: [.image, .pdf]) { chosen in
      guard case .success(let url) = chosen else { return }
      let allowed = url.startAccessingSecurityScopedResource()
      defer { if allowed { url.stopAccessingSecurityScopedResource() } }
      if let data = try? Data(contentsOf: url) {
        draft.add(data, named: url.lastPathComponent)
      } else {
        draft.message = "That file couldn't be used. Choose a photo or a PDF."
      }
    }
    .onChange(of: photo) {
      guard let chosen = photo else { return }
      photo = nil
      Task {
        if let data = try? await chosen.loadTransferable(type: Data.self) {
          draft.add(data, named: "Photo")
        } else {
          draft.message = "That file couldn't be used. Choose a photo or a PDF."
        }
      }
    }
  }

  private func row(_ kind: String, title: String, pages: Int, remove: @escaping () -> Void) -> some View {
    let name = title.isEmpty ? kind : title
    // A photo from the library has no name of its own: its kind is said once.
    let words = [kind, name == kind ? nil : name, "\(pages) \(pages == 1 ? "Page" : "Pages")"]
    return HStack {
      Text(words.compactMap(\.self).joined(separator: " · "))
      Spacer()
      Button("Remove", role: .destructive, action: remove).accessibilityLabel("Remove \(name)")
        .disabled(draft.busy)
    }
    .buttonStyle(.borderless)
  }
}
