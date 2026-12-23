import SwiftUI
import TeacherKit

/// Download All My Data: one spreadsheet of every class, which the web's own code makes (data-api/allMyData.ts).
struct DownloadAllMyData: View {
  @Environment(Desk.self) private var desk
  @Environment(\.savePanel) private var savePanel

  var body: some View { Button("Download All My Data") { Task { await desk.downloadAllMyData(in: savePanel) } } }
}

extension Desk {
  func downloadAllMyData(in panel: SavePanel) async {
    let door = door
    // Asked for twice, it is made once. When it can't be made, the line on screen says so.
    guard let made = try? await door.makeAllMyData(), let file = door.take(made.address) else { return }
    await panel.save(made.name, file)
  }
}

/// Which class is loading while the file is made, or that it could not be.
struct MakingLine: View {
  @Environment(Desk.self) private var desk
  @State private var words = ""

  var body: some View {
    Group { if !words.isEmpty { UndoMessage(words: words, undo: nil) } }
      .task(id: desk.version) { words = (try? await desk.door.readMaking()) ?? "" }
      .spoken(words.isEmpty ? nil : words)
  }
}
