import FullVisionKit
import PDFKit
import StudentAPI
import SwiftUI

/// A handout on a card: its first pages side by side, small enough that the next assignment still shows. A tap opens it.
struct HandoutView: View {
  let handout: Resource
  @Environment(Session.self) private var session
  @State private var open = false

  var body: some View {
    switch handout.kind {
    case .link:
      if let url = handout.url.flatMap(URL.init(string:)), ["http", "https"].contains(url.scheme?.lowercased()) {
        Link(destination: url) { name(icon: "link") }
      }
    case .pdf:
      Button {
        open = true
      } label: {
        VStack(alignment: .leading, spacing: 8) {
          HStack(alignment: .top, spacing: 12) {
            ForEach(0..<min(count, 2), id: \.self) { HandoutPreview(handout: handout, at: $0, open: open) }
            if count == 1 { Color.clear.frame(height: 1) }
          }
          .frame(maxWidth: 420)
          .accessibilityHidden(true)
          name(icon: "doc.text")
          if count > 2 { Text("\(count) pages").font(.footnote).foregroundStyle(Color.ink2) }
        }
        .contentShape(.rect)
      }
      .buttonStyle(.plain)
      .sheet(isPresented: $open) {
        PagesReader(title: handout.title, shares: true) { await session.handouts?.file(handout)?.pdf }
      }
    case .html, .txt, .epub:
      Button {
        open = true
      } label: {
        name(icon: handout.kind == .html ? "globe" : handout.kind == .epub ? "book.closed" : "doc.plaintext")
      }
      .buttonStyle(.plain)
      .sheet(isPresented: $open) { HandoutDocumentView(handout: handout) }
    }
  }

  private var count: Int { max(1, handout.page_count ?? 1) }

  private func name(icon: String) -> some View {
    Label(handout.title, systemImage: icon).font(.subheadline.weight(.semibold)).foregroundStyle(Color.action)
  }
}

/// One page, small. A white sheet of US Letter's shape until it comes. One that did not is asked for again when the
/// handout is opened or closed, or the class is read again.
private struct HandoutPreview: View {
  let handout: Resource
  let at: Int
  let open: Bool
  @Environment(Session.self) private var session
  @State private var image: UIImage?

  var body: some View {
    Group {
      if let image {
        Image(uiImage: image).resizable().scaledToFit()
      } else {
        Color.white.aspectRatio(8.5 / 11, contentMode: .fit)
      }
    }
    .clipShape(.rect(cornerRadius: 8))
    .overlay { RoundedRectangle(cornerRadius: 8).stroke(Color.black.opacity(0.16)) }
    .task(id: Moment(open: open, readAt: session.readAt)) {
      if image == nil { image = await session.handouts?.preview(handout, at) }
    }
  }
}

private struct Moment: Equatable { let open: Bool, readAt: Date }

/// What the teacher shared, to read and zoom, and a handout to print and save.
struct PagesReader: View {
  let title: String
  var shares = false
  /// The page it opens at, from 0.
  var at = 0
  let load: () async -> Data?
  @Environment(\.dismiss) private var dismiss
  @State private var pdf: Data?
  @State private var failed = false
  @State private var tries = 0

  var body: some View {
    NavigationStack {
      Group {
        if let pdf {
          PDFReader(pdf: pdf, at: at).ignoresSafeArea(edges: .bottom)
        } else if failed {
          ContentUnavailableView {
            Label("This Didn’t Load", systemImage: "wifi.exclamationmark")
          } description: {
            Text("Check your internet and try again.")
          } actions: {
            Button("Try Again", systemImage: "arrow.clockwise") { tries += 1 }.buttonStyle(.borderedProminent)
          }
        } else {
          ProgressView("Getting the pages…")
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
