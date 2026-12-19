import PDFKit
import StudentAPI
import SwiftUI

/// A handout on a card: its first pages side by side, small enough that the next assignment still shows. A tap opens it.
struct HandoutView: View {
  let handout: Resource
  @State private var open = false

  var body: some View {
    switch handout.kind {
    case .link:
      if let url = handout.url.flatMap(URL.init(string:)), ["http", "https"].contains(url.scheme?.lowercased()) {
        Link(destination: url) { name(icon: "link") }
      }
    case .pdf:
      Button { open = true } label: {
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
      .sheet(isPresented: $open) { HandoutReader(handout: handout) }
    case .html, .txt, .epub:
      VStack(alignment: .leading, spacing: 2) {
        Label(handout.title, systemImage: "doc.text").font(.subheadline.weight(.semibold))
        Text("This one opens on the web page, not in the app yet.").font(.footnote).foregroundStyle(Color.ink2)
      }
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
      if let image { Image(uiImage: image).resizable().scaledToFit() } else { Color.white.aspectRatio(8.5 / 11, contentMode: .fit) }
    }
    .clipShape(.rect(cornerRadius: 8))
    .overlay { RoundedRectangle(cornerRadius: 8).stroke(Color.black.opacity(0.16)) }
    .task(id: Moment(open: open, readAt: session.readAt)) { if image == nil { image = await session.handouts?.preview(handout, at) } }
  }
}

private struct Moment: Equatable { let open: Bool, readAt: Date }

/// The handout, to read, zoom, print and save.
private struct HandoutReader: View {
  let handout: Resource
  @Environment(Session.self) private var session
  @Environment(\.dismiss) private var dismiss
  @State private var file: HandoutFile?
  @State private var failed = false
  @State private var tries = 0

  var body: some View {
    NavigationStack {
      Group {
        if let file {
          PDFReader(pdf: file.pdf).ignoresSafeArea(edges: .bottom)
        } else if failed {
          ContentUnavailableView {
            Label("The Handout Didn’t Load", systemImage: "wifi.exclamationmark")
          } description: {
            Text("Check your internet and try again.")
          } actions: {
            Button("Try Again", systemImage: "arrow.clockwise") { tries += 1 }.buttonStyle(.borderedProminent)
          }
        } else {
          ProgressView("Getting the handout…")
        }
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .background(Color.page)
      .navigationTitle(handout.title)
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) { Button("Close", systemImage: "xmark") { dismiss() }.tint(.ink) }
        if let file {
          ToolbarItem(placement: .primaryAction) {
            ShareLink(item: file, preview: SharePreview(file.title)) {
              Label("Save or Print", systemImage: "square.and.arrow.up")
            }
            .tint(.ink)
          }
        }
      }
    }
    .task(id: tries) {
      failed = false
      file = await session.handouts?.file(handout)
      failed = file == nil
    }
  }
}

/// Apple's own PDF view: scrolls, zooms, and reads out a PDF that has words in it.
private struct PDFReader: UIViewRepresentable {
  let pdf: Data

  func makeUIView(context: Context) -> PDFView {
    let view = PDFView()
    view.backgroundColor = UIColor(Color.page)
    view.document = PDFDocument(data: pdf)
    view.autoScales = true
    return view
  }
  func updateUIView(_ view: PDFView, context: Context) {}
}
