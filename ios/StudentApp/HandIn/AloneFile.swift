import FullVisionKit
import StudentAPI
import SwiftUI
import UniformTypeIdentifiers

/// What file-start is asked for.
struct AloneStart {
  var way: Way, piece: String, kind: String, bytes: Int, note: String?, followed: String?, request: String
}

/// A PowerPoint, Excel, Keynote or Numbers file, handed in on its own as it is, for the teacher to download (s/send-kept.ts;
/// Colin, Dec 19 2026: "student should be able to submit powerpoint files and excel docs as well. they don't need to
/// convert to anything"). The server checks it is one before it is in (kept-file-check.ts).
struct AloneFile: Equatable {
  typealias Kind = FileKind
  static let kinds = FileKind.kept
  /// What Choose a File offers for them.
  static var types: [UTType] { kinds.compactMap(\.uti) }
  static let most = 20 * 1024 * 1024

  let name: String
  let kind: Kind
  let data: Data

  static func kind(of url: URL) -> Kind? { kinds.first { $0.ending == url.pathExtension.lowercased() } }

  /// The file at a URL from Files; nil when it can't be read.
  init?(_ url: URL) {
    guard let kind = Self.kind(of: url) else { return nil }
    let allowed = url.startAccessingSecurityScopedResource()
    defer { if allowed { url.stopAccessingSecurityScopedResource() } }
    guard let data = try? Data(contentsOf: url) else { return nil }
    (name, self.kind, self.data) = (url.lastPathComponent, kind, data)
  }
  init(name: String, kind: Kind, data: Data) { (self.name, self.kind, self.data) = (name, kind, data) }

  /// Why it can't be handed in here, or nil.
  func cant(way: Way, with others: Bool) -> String? {
    if data.count > Self.most { return "This file is larger than 20 MB. Save it as a PDF and choose the PDF." }
    if way == .revision {
      return
        "A revision cannot be \(kind.app == "Excel" ? "an" : "a") \(kind.app) file. Save it as a PDF and choose the PDF."
    }
    if others { return "Hand in your \(kind.app) file on its own. Remove the pages and writing first." }
    return nil
  }

  /// file-start, the file to its link, file-finish: when it was handed in.
  func handIn(_ asked: AloneStart, server: any StudentServer, me: SignedIn) async throws(Refusal) -> Date {
    let started = try await server.fileStart(asked, me)
    if started.state == "sent" { return Date() }
    guard let link = started.upload_url.flatMap(URL.init(string:)) else { throw Refusal() }
    try await server.putFile(data, type: kind.type, at: link)
    let done = try await server.fileFinish(started.submission_id, me)
    return Day.moment(done.sent_at) ?? Date()
  }
}

/// The file on Check and Hand In: its name, what it is, that the teacher gets it as it is, and Remove.
struct AloneFileCard: View {
  let file: AloneFile
  let remove: () -> Void

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      HStack(spacing: 12) {
        Image(
          systemName: file.kind.app == "Excel" || file.kind.app == "Numbers" ? "tablecells" : "rectangle.on.rectangle"
        )
        .font(.title2)
        .foregroundStyle(Color.action)
        .frame(width: 44, height: 44)
        .background(Color.action.opacity(0.12), in: .rect(cornerRadius: 12))
        .accessibilityHidden(true)
        VStack(alignment: .leading, spacing: 2) {
          Text(file.name).font(.headline).lineLimit(2)
          Text("\(file.kind.what) · \(file.data.count.formatted(.byteCount(style: .file)))")
            .font(.subheadline).foregroundStyle(Color.ink2)
        }
        Spacer(minLength: 0)
        Button("Remove", systemImage: "xmark.circle.fill", action: remove)
          .labelStyle(.iconOnly).font(.title3).foregroundStyle(Color.ink2)
      }
      Text("Your teacher receives this file unchanged, to open in \(file.kind.app).")
        .font(.subheadline).foregroundStyle(Color.ink2)
    }
    .padding(16)
    .background(Color(uiColor: .secondarySystemGroupedBackground), in: .rect(cornerRadius: 12))
    .accessibilityElement(children: .contain)
  }
}
