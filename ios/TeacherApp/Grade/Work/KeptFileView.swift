import FullVisionKit
import QuickLook
import SwiftUI
import TeacherKit

/// A Word, Pages, PowerPoint, Excel, Keynote or Numbers file kept as it was sent: opened in Quick Look, which can share
/// it on to its own app.
struct KeptFileView: View {
  let file: Rules.KeptWorkFile
  @Environment(Teacher.self) private var teacher
  @State private var opened: URL?
  @State private var busy = false
  @State private var failed = false

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      Label(file.what, systemImage: "doc").font(.headline)
      Text("It can’t be marked up in FullVision. Open it here, or share it to \(file.app).").foregroundStyle(Color.ink2)
      BigButton(failed ? "It Didn’t Download. Try Again" : "Open the File", systemImage: "eye", busy: busy) {
        Task { await open() }
      }
    }
    .quickLookPreview($opened)
    .onChange(of: opened) { old, new in
      if new == nil, let old { try? FileManager.default.removeItem(at: old.deletingLastPathComponent()) }
    }
  }

  private func open() async {
    (busy, failed) = (true, false)
    defer { busy = false }
    guard let openClass = teacher.openClass,
      let found = (try? await teacher.door.openFile(openClass, id: file.id)) ?? nil, let data = await data(found)
    else {
      failed = true
      return
    }
    let name = found.name.replacing("/", with: "-")
    opened = TemporaryFiles.write(data, name: name)
    failed = opened == nil
  }

  /// One kept here, or one the server lets be had for a minute.
  private func data(_ file: Door.FileToSave) async -> Data? {
    if let here = teacher.door.take(file.address) { return here }
    return await teacher.door.fetch(file.address)
  }
}

/// A student's file while it is open on screen: locked with the phone, and deleted when its screen closes.
enum TemporaryFiles {
  static func write(_ data: Data, name: String) -> URL? {
    let folder = URL.temporaryDirectory.appending(path: "Work-" + UUID().uuidString)
    let url = folder.appending(path: name)
    do {
      try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
      try data.write(to: url, options: .completeFileProtection)
      return url
    } catch {
      return nil
    }
  }
}
