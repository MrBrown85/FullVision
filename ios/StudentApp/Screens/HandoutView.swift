import FullVisionKit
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
      .sheet(isPresented: $open) {
        HandoutDocumentView(title: handout.title) { await session.handouts?.document(handout) }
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
