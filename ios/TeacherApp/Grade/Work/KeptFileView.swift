import FullVisionKit
import QuickLook
import SwiftUI

/// A Word, Pages, PowerPoint, Excel, Keynote or Numbers file kept as it was sent: opened in Quick Look, which can share
/// it on to its own app.
struct KeptFileView: View {
  private struct Link: Decodable, Sendable { let url: String, name: String }
  let page: GradePage
  let kept: CardWork.Kept
  @Environment(Teacher.self) private var teacher
  @State private var opened: URL?
  @State private var busy = false
  @State private var failed = false

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      Label(kept.what, systemImage: "doc").font(.headline)
      Text("It can’t be marked up in FullVision. Open it here, or share it to \(kept.app).").foregroundStyle(Color.ink2)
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
    guard let link: Link = await teacher.grade("keptFile", page.aid, page.sid), let data = await data(link.url) else {
      failed = true
      return
    }
    let name = link.name.replacing("/", with: "-")
    opened = TemporaryFiles.write(data, name: name)
    failed = opened == nil
  }

  private func data(_ address: String) async -> Data? {
    if let sample = teacher.engine.picture(address) { return sample }
    guard let url = URL(string: address), url.scheme == "https" else { return nil }
    let answer = try? await URLSession(configuration: .ephemeral).data(from: url)
    return (answer?.1 as? HTTPURLResponse)?.statusCode == 200 ? answer?.0 : nil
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
