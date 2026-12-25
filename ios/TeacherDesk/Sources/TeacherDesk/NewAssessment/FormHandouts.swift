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
    VStack(alignment: .leading, spacing: Look.space2) {
      FormLabel(words: Labels.handouts)
      if !handouts.list.isEmpty {
        VStack(spacing: Look.space1) { ForEach(handouts.list, id: \.key, content: line) }
      }
      if handouts.isLinkOpen { link }
      HStack(spacing: Look.space2) {
        DashedButton(words: Labels.addFile) { isPicking = true }.disabled(handouts.isReading)
        DashedButton(words: Labels.addALink) { model.did(.openLink) }.disabled(handouts.isLinkOpen)
        FormNote(hint: Labels.aboutFiles).padding(.leading, Look.space1)
      }
      FormNote(problem: model.problem(at: "handouts"), hint: handouts.words)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .fileImporter(isPresented: $isPicking, allowedContentTypes: Self.takes, allowsMultipleSelection: true) {
      if case .success(let files) = $0 { model.read(files) }
    }
    .dropDestination(for: URL.self) { files, _ in
      let picked = files.filter(\.isFileURL)
      if !handouts.isReading, !picked.isEmpty { model.read(picked) }
      return !picked.isEmpty
    }
  }

  private func line(_ one: Rules.HandoutShown) -> some View {
    HStack(spacing: Look.space2) {
      Image(systemName: one.isLink ? "link" : "doc").accessibilityHidden(true)
      Text("\(one.title) \(Text(one.about).font(.system(size: Look.textSm)).foregroundStyle(Look.text2))")
        .frame(maxWidth: .infinity, alignment: .leading)
      Button("\(Shared.remove) \(one.title)", systemImage: "xmark") { model.did(.removeHandout, one.key) }
        .labelStyle(.iconOnly).buttonStyle(.borderless)
        .frame(width: Look.space8, height: Look.space8)
    }
    .font(.system(size: Look.textBase))
    .padding(EdgeInsets(top: Look.space1, leading: Look.space3, bottom: Look.space1, trailing: Look.space1))
    .overlay { RoundedRectangle(cornerRadius: Look.radiusSm).strokeBorder(Look.border) }
  }

  /// Return adds the link, and Escape closes the row, not the form.
  private var link: some View {
    HStack(alignment: .bottom, spacing: Look.space2) {
      FormField(label: Labels.address) {
        FormText(
          label: Labels.address, saved: handouts.address, prompt: Labels.pasteAddress, startsIn: true, submit: add
        ) { model.did(.linkAddress, $0) }
      }
      FormField(label: Labels.linkName) {
        FormText(label: Labels.linkName, saved: handouts.linkName, most: 200, submit: add) {
          model.did(.linkName, $0)
        }
      }
      Button(Labels.addLink, action: add).buttonStyle(.borderedProminent)
      Button(Shared.cancel) { model.did(.closeLink) }
    }
    .textFieldStyle(.roundedBorder)
    .onExitCommand { model.did(.closeLink) }
  }

  private func add() { model.change { try await $0.formLinkAdded() } }
}

/// Dashed, as whatever adds is.
struct DashedButton: View {
  let words: String
  let press: () -> Void
  @State private var isOver = false
  @Environment(\.isEnabled) private var isEnabled

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: Look.radiusSm)
    Button(action: press) {
      Text(words)
        .font(.system(size: Look.textBase, weight: .medium))
        .foregroundStyle(isEnabled ? Look.link : Look.text3)
        .padding(.horizontal, Look.space3)
        .frame(height: Look.space8)
        .background(isOver && isEnabled ? Look.overlayHover : .clear, in: shape)
        .overlay { shape.strokeBorder(Look.border, style: StrokeStyle(lineWidth: 1, dash: [3, 2])) }
        .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .fixedSize()
    .onHover { isOver = $0 }
  }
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
