import PDFKit
import SwiftUI

/// What the teacher shared, to read and zoom, and a handout to print and save.
public struct PagesReader: View {
  let title: String
  var shares = false
  /// The page it opens at, from 0.
  var at = 0
  let load: () async -> Data?
  @Environment(\.dismiss) private var dismiss
  @State private var pdf: Data?
  @State private var failed = false
  @State private var tries = 0

  public init(title: String, shares: Bool = false, at: Int = 0, load: @escaping () async -> Data?) {
    (self.title, self.shares, self.at, self.load) = (title, shares, at, load)
  }

  public var body: some View {
    NavigationStack {
      Group {
        if let pdf {
          PDFReader(pdf: pdf, at: at).ignoresSafeArea(edges: .bottom)
        } else if failed {
          ContentUnavailableView {
            Label("File Not Loaded", systemImage: "wifi.exclamationmark")
          } description: {
            Text("Check the internet connection and try again.")
          } actions: {
            Button("Try Again", systemImage: "arrow.clockwise") { tries += 1 }.buttonStyle(.borderedProminent)
          }
        } else {
          ProgressView("Loading Pages…")
        }
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .background(Color.page)
      .navigationTitle(title)
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) { Button("Close", systemImage: "xmark") { dismiss() }.tint(.ink) }
        if shares, let pdf {
          let file = HandoutFile(title: title, pdf: pdf)
          ToolbarItem(placement: .primaryAction) {
            ShareLink(item: file, preview: SharePreview(file.title)) {
              Label("Save or Print", systemImage: "square.and.arrow.up")
            }
            .tint(.ink)
          }
        }
      }
    }
    .presentationSizing(.page)
    .task(id: tries) {
      failed = false
      pdf = await load()
      failed = pdf == nil
    }
  }
}

/// Apple's own PDF view: scrolls, zooms, and reads out a PDF that has words in it.
private struct PDFReader: UIViewRepresentable {
  let pdf: Data
  let at: Int

  func makeUIView(context: Context) -> PDFView {
    let view = OpensAt()
    view.backgroundColor = UIColor(Color.page)
    view.document = PDFDocument(data: pdf)
    view.autoScales = true
    view.first = view.document?.page(at: at)
    return view
  }
  func updateUIView(_ view: PDFView, context: Context) {}
}

/// Goes to its first page once it has a size: before that, PDFKit forgets it.
private final class OpensAt: PDFView {
  var first: PDFPage?

  override func layoutSubviews() {
    super.layoutSubviews()
    guard let page = first, bounds.height > 0 else { return }
    first = nil
    DispatchQueue.main.async { self.go(to: page) }
  }
}
