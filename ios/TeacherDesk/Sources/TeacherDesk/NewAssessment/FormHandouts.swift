import PDFKit
import SwiftUI
import TeacherKit
import UniformTypeIdentifiers

private typealias Labels = Rules.NewAssessmentLabels

/// What students open from the assessment. Nothing is kept until it is saved (web/Handouts.tsx).
struct FormHandouts: View {
  let handouts: Rules.HandoutsShown
  let model: NewAssessmentModel
  @State private var isPicking = false

  private static let takes: [UTType] = [.pdf, .html, .plainText, .epub, .image]

  var body: some View {
    LabeledContent(Labels.handouts) {
      VStack(alignment: .trailing, spacing: Look.space2) {
        ForEach(handouts.list, id: \.key) { one in
          HStack(spacing: Look.space2) {
            Image(systemName: one.isLink ? "link" : "doc").accessibilityHidden(true)
            Text(one.title).lineLimit(1)
            Text(one.about).foregroundStyle(Look.text2).fixedSize()
            Button("\(Shared.remove) \(one.title)", systemImage: "xmark") { model.did(.removeHandout, one.key) }
              .labelStyle(.iconOnly).buttonStyle(.borderless)
          }
        }
        if handouts.isLinkOpen { link }
        HStack(spacing: Look.space2) {
          Button(Labels.addFile) { isPicking = true }.disabled(handouts.isReading).help(Labels.aboutFiles)
          Button(Labels.addALink) { model.did(.openLink) }.disabled(handouts.isLinkOpen)
          if handouts.isReading { ProgressView().controlSize(.small) }
        }
        FormNote(problem: model.problem(at: "handouts"), hint: handouts.words)
      }
      .frame(maxWidth: .infinity, alignment: .trailing)
    }
    .fileImporter(isPresented: $isPicking, allowedContentTypes: Self.takes, allowsMultipleSelection: true) {
      if case .success(let files) = $0 { model.read(files) }
    }
    .dropDestination(for: URL.self) { files, _ in
      let picked = files.filter(\.isFileURL)
      if !handouts.isReading, !picked.isEmpty { model.read(picked) }
      return !picked.isEmpty
    }
  }

  /// Return adds the link, and Escape closes the row, not the form.
  private var link: some View {
    HStack(spacing: Look.space2) {
      FormText(label: Labels.address, saved: handouts.address, prompt: Labels.pasteAddress, submit: add) {
        model.did(.linkAddress, $0)
      }
      FormText(label: Labels.linkName, saved: handouts.linkName, prompt: Labels.linkName, most: 200, submit: add) {
        model.did(.linkName, $0)
      }
      Button(Labels.addLink, action: add)
      Button(Shared.cancel) { model.did(.closeLink) }
    }
    .labelsHidden()
    .textFieldStyle(.roundedBorder)
    .onExitCommand { model.did(.closeLink) }
  }

  private func add() { model.change { try await $0.formLinkAdded() } }
}

extension NewAssessmentModel {
  /// Files picked for Handouts and Links. The form goes on while they are read.
  func read(_ files: [URL]) {
    change { try await $0.formFilesReading(Double(files.count)) }
    Task { [door = desk.door] in
      var picked: [Door.PickedFile] = []
      for file in files { if let one = await HandoutFile.read(file, for: door) { picked.append(one) } }
      change { [picked] in try await $0.formFilesRead(picked) }
    }
  }
}

/// Reads a file the teacher picked. A PDF is made into pages here, as pictures, where the web has a reader of its own.
enum HandoutFile {
  /// The most pages a PDF can have, and how long a page's longer side is, in points of its picture.
  private static let most = 20
  private static let side: CGFloat = 1600
  private static let tooMany = "That PDF has more than 20 pages. A PDF can have up to 20 pages."
  private static let locked = "That PDF has a password. Save a copy without one, then add it."
  private static let unread = "That PDF couldn’t be read. Try another copy of it."

  static func read(_ file: URL, for door: Door) async -> Door.PickedFile? {
    let isOpened = file.startAccessingSecurityScopedResource()
    defer { if isOpened { file.stopAccessingSecurityScopedResource() } }
    guard let data = try? Data(contentsOf: file) else { return nil }
    let type = UTType(filenameExtension: file.pathExtension)
    let mime = type?.preferredMIMEType ?? "application/octet-stream"
    var (pages, problem): ([Data], String) = ([], "")
    if type?.conforms(to: .pdf) == true { (pages, problem) = await Task.detached { drawn(data) }.value }
    return Door.PickedFile(
      file: door.hold(data, type: mime), bytes: Double(data.count), name: file.lastPathComponent, type: mime,
      pages: pages.map { Door.PickedPage(file: door.hold($0, type: "image/jpeg"), bytes: Double($0.count)) },
      problem: problem)
  }

  private static func drawn(_ data: Data) -> ([Data], String) {
    guard let document = PDFDocument(data: data) else { return ([], unread) }
    if document.isLocked { return ([], locked) }
    if document.pageCount > most { return ([], tooMany) }
    let pages = (0..<document.pageCount).compactMap { document.page(at: $0).flatMap(picture) }
    return pages.isEmpty || pages.count < document.pageCount ? ([], unread) : (pages, "")
  }

  private static func picture(_ page: PDFPage) -> Data? {
    let box = page.bounds(for: .cropBox)
    let scale = side / max(box.width, box.height, 1)
    let turned = page.rotation % 180 != 0
    let size = CGSize(
      width: (turned ? box.height : box.width) * scale, height: (turned ? box.width : box.height) * scale)
    guard
      let canvas = CGContext(
        data: nil, width: Int(size.width), height: Int(size.height), bitsPerComponent: 8, bytesPerRow: 0,
        space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)
    else { return nil }
    canvas.setFillColor(CGColor(gray: 1, alpha: 1))
    canvas.fill(CGRect(origin: .zero, size: size))
    canvas.scaleBy(x: scale, y: scale)
    page.draw(with: .cropBox, to: canvas)
    guard let image = canvas.makeImage() else { return nil }
    return NSBitmapImageRep(cgImage: image).representation(using: .jpeg, properties: [.compressionFactor: 0.82])
  }
}
