import FullVisionKit
import PDFKit
import PhotosUI
import SwiftUI
import TeacherKit
import UniformTypeIdentifiers

private typealias Labels = Rules.NewAssessmentLabels

/// What students open from the assessment. Nothing is kept until it is saved.
struct FormHandouts: View {
  let handouts: Rules.HandoutsShown
  let form: NewForm
  @State private var isPicking = false
  @State private var isAtPhotos = false
  @State private var photos: [PhotosPickerItem] = []

  private static let takes: [UTType] = [.pdf, .html, .plainText, .epub, .image]

  var body: some View {
    Section {
      ForEach(handouts.list, id: \.key, content: line)
      if handouts.isLinkOpen { link }
      Menu("Add", systemImage: "plus") {
        Button("Choose a File", systemImage: "folder") { isPicking = true }
        Button("Choose Photos", systemImage: "photo.on.rectangle") { isAtPhotos = true }
        Button(Labels.addLink, systemImage: "link") { form.did(.openLink) }
      }
      .disabled(handouts.isReading)
    } header: {
      Text(Labels.handouts)
    } footer: {
      FormNote(problem: form.problem(at: "handouts"), hint: handouts.words)
    }
    .fileImporter(isPresented: $isPicking, allowedContentTypes: Self.takes, allowsMultipleSelection: true) {
      if case .success(let files) = $0 { form.read(files.map { file in { PickedHandout.file(file) } }) }
    }
    .photosPicker(
      isPresented: $isAtPhotos, selection: $photos, maxSelectionCount: 20, selectionBehavior: .ordered,
      matching: .images, preferredItemEncoding: .compatible
    )
    .onChange(of: photos) {
      guard !photos.isEmpty else { return }
      form.read(photos.enumerated().map { at, photo in { await PickedHandout.photo(photo, at: at + 1) } })
      photos = []
    }
  }

  private func line(_ one: Rules.HandoutShown) -> some View {
    HStack {
      Label {
        VStack(alignment: .leading, spacing: 2) {
          Text(one.title)
          if !one.about.isEmpty { Text(one.about).font(.footnote).foregroundStyle(Color.ink2) }
        }
      } icon: {
        Image(systemName: one.isLink ? "link" : "doc")
      }
      Spacer()
      Button("Remove \(one.title)", systemImage: "xmark.circle.fill") { form.did(.removeHandout, one.key) }
        .labelStyle(.iconOnly).foregroundStyle(Color.ink2).buttonStyle(.borderless)
    }
  }

  @ViewBuilder private var link: some View {
    FormBox(form: form, label: Labels.pasteAddress, saved: handouts.address, submit: add) {
      form.did(.linkAddress, $0)
    }
    .keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
    FormBox(form: form, label: Labels.linkName, saved: handouts.linkName, submit: add) { form.did(.linkName, $0) }
    HStack {
      Button("Cancel") { form.did(.closeLink) }
      Spacer()
      Button(Labels.addLink, action: add).fontWeight(.semibold)
    }
    .buttonStyle(.borderless)
  }

  private func add() { form.change { try await $0.formLinkAdded() } }
}

extension NewForm {
  /// Files picked for Handouts and Links. The form goes on while they are read.
  func read(_ files: [@Sendable () async -> PickedHandout?]) {
    change { try await $0.formFilesReading(Double(files.count)) }
    Task {
      var picked: [Rules.PickedFile] = []
      for file in files { if let one = await file() { picked.append(one.given(to: door)) } }
      change { [picked] in try await $0.formFilesRead(picked) }
    }
  }
}

/// A file the teacher picked, read. A PDF is made into pages here, as pictures, where the web has a reader of its own.
struct PickedHandout: Sendable {
  let data: Data
  let name: String
  let type: String
  var pages: [Data] = []
  var problem = ""

  /// The most pages a PDF can have, and how long a page's longer side is, in points of its picture.
  private static let most = 20
  private static let side: CGFloat = 1600
  private static let tooMany = "That PDF has more than 20 pages. A PDF can have up to 20 pages."
  private static let locked = "That PDF has a password. Save a copy without one, then add it."
  private static let unread = "That PDF couldn’t be read. Try another copy of it."

  func given(to door: Door) -> Rules.PickedFile {
    Rules.PickedFile(
      file: door.hold(data, type: type), bytes: Double(data.count), name: name, type: type,
      pages: pages.map { Rules.PickedPage(file: door.hold($0, type: "image/jpeg"), bytes: Double($0.count)) },
      problem: problem)
  }

  static func photo(_ item: PhotosPickerItem, at number: Int) async -> PickedHandout? {
    guard let data = try? await item.loadTransferable(type: Data.self),
      let picture = UIImage(data: data)?.jpegData(compressionQuality: 0.85)
    else { return nil }
    return PickedHandout(data: picture, name: "Photo \(number).jpg", type: "image/jpeg")
  }

  static func file(_ file: URL) -> PickedHandout? {
    let isOpened = file.startAccessingSecurityScopedResource()
    defer { if isOpened { file.stopAccessingSecurityScopedResource() } }
    guard let data = try? Data(contentsOf: file) else { return nil }
    let type = UTType(filenameExtension: file.pathExtension)
    var picked = PickedHandout(
      data: data, name: file.lastPathComponent, type: type?.preferredMIMEType ?? "application/octet-stream")
    if type?.conforms(to: .pdf) == true { (picked.pages, picked.problem) = drawn(data) }
    return picked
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
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    format.opaque = true
    return UIGraphicsImageRenderer(size: size, format: format).jpegData(withCompressionQuality: 0.82) { drawing in
      UIColor.white.setFill()
      drawing.fill(CGRect(origin: .zero, size: size))
      // A PDF is drawn from its foot up.
      drawing.cgContext.translateBy(x: 0, y: size.height)
      drawing.cgContext.scaleBy(x: scale, y: -scale)
      page.draw(with: .cropBox, to: drawing.cgContext)
    }
  }
}
