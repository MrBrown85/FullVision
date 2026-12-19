import SwiftUI

/// Hand In To: the student's pieces that take photos or PDFs, by class. Picking one puts the files on it; FullVision
/// shows them in that piece's Check and Hand In when it next opens.
struct ShareView: View {
  let sharing: Sharing
  private static let action = Color(red: 0, green: 0.4, blue: 0.8)

  var body: some View {
    NavigationStack {
      Group {
        switch sharing.step {
        case .reading: ProgressView("Getting Your Files…")
        case .nothing:
          ContentUnavailableView(
            "Nothing FullVision Can Take", systemImage: "doc.questionmark",
            description: Text("Share photos or PDFs to hand them in."))
        case .picking: if sharing.pieces.isEmpty { noPieces } else { list }
        case .added(let title): added(title)
        }
      }
      .navigationTitle("Hand In To")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        if !sharing.isAdded {
          ToolbarItem(placement: .cancellationAction) { Button("Cancel") { sharing.cancel() } }
        }
      }
    }
    .tint(Self.action)
    .buttonBorderShape(.roundedRectangle(radius: 12))
  }

  private var noPieces: some View {
    ContentUnavailableView(
      "Nothing to Hand In", systemImage: "tray",
      description: Text(
        "Open FullVision and sign in with your card. Work that takes photos or PDFs shows here."))
  }

  private var list: some View {
    List {
      Section {
        Text("Pick where your " + sharing.what + " should go.").foregroundStyle(.secondary)
      }
      ForEach(Array(Set(sharing.pieces.map(\.course))).sorted(), id: \.self) { course in
        Section(course) {
          ForEach(sharing.pieces.filter { $0.course == course }) { piece in row(piece) }
        }
      }
    }
  }

  private func row(_ piece: Shelf.Piece) -> some View {
    let fits = sharing.takes(piece)
    return Button {
      sharing.pick(piece)
    } label: {
      VStack(alignment: .leading, spacing: 2) {
        Text(piece.title).fontWeight(.semibold).foregroundStyle(fits ? Color.primary : Color.secondary)
        let line = [
          piece.revise ? "Revision" : "", piece.due, fits ? "" : (piece.photos ? "Photos only" : "PDFs only"),
        ]
        Text(line.filter { !$0.isEmpty }.joined(separator: " · ")).font(.subheadline).foregroundStyle(.secondary)
      }
    }
    .disabled(!fits)
  }

  private func added(_ title: String) -> some View {
    VStack(spacing: 16) {
      Image(systemName: "checkmark.circle.fill").font(.system(size: 56)).foregroundStyle(Self.action)
      Text("Added to " + title).font(.title2.bold()).multilineTextAlignment(.center)
      Text("Open FullVision to check your pages and hand them in.").multilineTextAlignment(.center)
        .foregroundStyle(.secondary)
      Button {
        sharing.finish()
      } label: {
        Text("Done").fontWeight(.semibold).frame(maxWidth: .infinity, minHeight: 28)
      }
      .buttonStyle(.borderedProminent).controlSize(.large)
    }
    .padding(24)
  }
}
