import StudentAPI
import SwiftUI

/// A handout on a card: its first pages side by side, small enough that the next assignment still shows. A tap opens it.
struct HandoutView: View {
  let handout: Components.Schemas.Resource
  @Environment(Session.self) private var session
  @State private var open = false

  var body: some View {
    if let link = handout.url.flatMap(URL.init(string:)), handout.kind == .link, ["http", "https"].contains(link.scheme) {
      Link(destination: link) { name(icon: "link") }
    } else if pages.isEmpty {
      Label(handout.title, systemImage: "doc.text").font(.subheadline.weight(.semibold))
    } else {
      Button { open = true } label: {
        VStack(alignment: .leading, spacing: 8) {
          HStack(spacing: 12) {
            ForEach(pages.prefix(2), id: \.self) { page in
              Image(page)
                .resizable()
                .scaledToFit()
                .background(.white)
                .clipShape(.rect(cornerRadius: 8))
                .overlay { RoundedRectangle(cornerRadius: 8).stroke(Color.black.opacity(0.16)) }
            }
            if pages.count == 1 { Color.clear.frame(height: 1) }
          }
          .frame(maxWidth: 420)
          .accessibilityHidden(true)
          name(icon: "doc.text")
        }
        .contentShape(.rect)
      }
      .buttonStyle(.plain)
      .sheet(isPresented: $open) { HandoutPages(title: handout.title, pages: pages) }
    }
  }

  private func name(icon: String) -> some View {
    Label(handout.title, systemImage: icon).font(.subheadline.weight(.semibold)).foregroundStyle(Color.action)
  }

  /// Demo Mode's pages, the web page's own (assets/sample-handouts). A real handout is a PDF the server sends,
  /// which the app does not fetch yet: its name shows, and never a sample in its place.
  private var pages: [String] {
    guard session.demo != nil else { return [] }
    return switch handout.title {
    case "Study Guide": ["study-guide-1", "study-guide-2"]
    case "Poster Checklist": ["poster-checklist-1", "poster-checklist-2"]
    case "Proposal Planner": ["proposal-planner-1", "proposal-planner-2"]
    case "Lab Safety Checklist": ["safety-checklist-1"]
    default: []
    }
  }
}

private struct HandoutPages: View {
  let title: String
  let pages: [String]
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    NavigationStack {
      ScrollView {
        VStack(spacing: 16) {
          ForEach(Array(pages.enumerated()), id: \.offset) { at, page in
            Image(page).resizable().scaledToFit().background(.white)
              .shadow(color: .black.opacity(0.12), radius: 3, y: 1)
              .accessibilityLabel("Page \(at + 1) of \(pages.count)")
          }
        }
        .padding(16)
      }
      .background(Color.page)
      .navigationTitle(title)
      .navigationBarTitleDisplayMode(.inline)
      .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Close", systemImage: "xmark") { dismiss() }.tint(.ink) } }
    }
  }
}
