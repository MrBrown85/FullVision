import FullVisionKit
import PhotosUI
import SwiftUI
import VisionKit

/// Where pages come from: Apple's document camera, photos or files.
enum PageSource: String, CaseIterable, Identifiable {
  case camera = "Use the Camera"
  case photos = "Choose Photos"
  case files = "Choose a File"

  var id: String { rawValue }
  var icon: String {
    switch self {
    case .camera: "camera"
    case .photos: "photo.on.rectangle"
    case .files: "folder"
    }
  }
  /// The document camera is not in the simulator.
  @MainActor static var offered: [PageSource] {
    allCases.filter { $0 != .camera || VNDocumentCameraViewController.isSupported }
  }
}

/// The ways in, as a menu's items.
struct PageSourceItems: View {
  let pick: (PageSource) -> Void

  var body: some View {
    ForEach(PageSource.offered) { source in
      Button(source.rawValue, systemImage: source.icon) { pick(source) }
    }
  }
}

extension View {
  /// Opens `source`'s own picker, and hands over the files chosen, in order. A photo from the library or a file is
  /// squared up to the page in it; the camera has done it already.
  func pageSource(
    _ source: Binding<PageSource?>, chosen: @escaping (_ files: [Data], _ straightening: Bool) async -> Void
  ) -> some View {
    modifier(PagePicker(source: source, chosen: chosen))
  }
}

private struct PagePicker: ViewModifier {
  @Binding var source: PageSource?
  let chosen: ([Data], Bool) async -> Void
  @State private var photos: [PhotosPickerItem] = []

  private func shows(_ one: PageSource) -> Binding<Bool> {
    Binding {
      source == one
    } set: {
      if !$0, source == one { source = nil }
    }
  }

  func body(content: Content) -> some View {
    content
      .fullScreenCover(isPresented: shows(.camera)) {
        PageCamera { scans in
          source = nil
          if !scans.isEmpty { Task { await chosen(scans, false) } }
        }
        .ignoresSafeArea()
      }
      .photosPicker(
        isPresented: shows(.photos), selection: $photos, maxSelectionCount: 30, selectionBehavior: .ordered,
        matching: .images, preferredItemEncoding: .compatible
      )
      .fileImporter(
        isPresented: shows(.files), allowedContentTypes: [.pdf, .image], allowsMultipleSelection: true
      ) { picked in
        guard case .success(let urls) = picked, !urls.isEmpty else { return }
        // One that can't be opened is handed on empty, so it is said and not passed over.
        let files = urls.map { url in
          let allowed = url.startAccessingSecurityScopedResource()
          defer { if allowed { url.stopAccessingSecurityScopedResource() } }
          return (try? Data(contentsOf: url)) ?? Data()
        }
        Task { await chosen(files, true) }
      }
      .onChange(of: photos) {
        guard !photos.isEmpty else { return }
        let items = photos
        photos = []
        Task {
          var files: [Data] = []
          for item in items { files.append((try? await item.loadTransferable(type: Data.self)) ?? Data()) }
          await chosen(files, true)
        }
      }
  }
}

/// A page's small picture.
struct Thumb: View {
  let page: WorkPage?
  var width: CGFloat = 44

  var body: some View {
    Group {
      if let image = page.flatMap({ UIImage(data: $0.thumb) }) {
        Image(uiImage: image).resizable().scaledToFit()
      } else {
        Color.page.aspectRatio(0.75, contentMode: .fit)
      }
    }
    .frame(width: width)
    .clipShape(.rect(cornerRadius: 6))
    .overlay { RoundedRectangle(cornerRadius: 6).stroke(Color.hairline) }
    .accessibilityHidden(true)
  }
}

/// Replace Them deletes what the student handed in, so it asks first, in the phone page's words.
struct ReplaceAsk: ViewModifier {
  @Binding var about: Waiting.Conflict?
  let replace: () -> Void

  func body(content: Content) -> some View {
    content.confirmationDialog(
      about?.line ?? "",
      isPresented: Binding {
        about != nil
      } set: {
        if !$0 { about = nil }
      },
      titleVisibility: .visible, presenting: about
    ) { _ in
      Button("Replace Them", role: .destructive, action: replace)
      Button("Cancel", role: .cancel) {}
    } message: { conflict in
      Text(conflict.warning)
    }
  }
}
