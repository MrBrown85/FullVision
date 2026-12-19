import SwiftUI
import UIKit
import UniformTypeIdentifiers

/// The share sheet's screen: FullVision's own list of pieces, in SwiftUI.
final class ShareViewController: UIViewController {
  override func viewDidLoad() {
    super.viewDidLoad()
    let providers = (extensionContext?.inputItems as? [NSExtensionItem] ?? []).flatMap { $0.attachments ?? [] }
    let sharing = Sharing(providers: providers) { [weak self] in
      self?.extensionContext?.completeRequest(returningItems: nil)
    }
    let host = UIHostingController(rootView: ShareView(sharing: sharing))
    addChild(host)
    host.view.frame = view.bounds
    host.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    view.addSubview(host.view)
    host.didMove(toParent: self)
  }
}

/// One share: its photos and PDFs copied into a tray, then given to the piece the student picks.
@MainActor @Observable
final class Sharing {
  enum Step: Equatable { case reading, picking, added(String), nothing }

  private(set) var step = Step.reading
  private(set) var photos = 0
  private(set) var pdfs = 0
  let pieces: [Shelf.Piece]
  private let shelf = Shelf()
  private let tray: URL
  private let done: () -> Void

  init(providers: [NSItemProvider], done: @escaping () -> Void) {
    (self.done, pieces) = (done, shelf.pieces())
    tray = shelf.tray()
    Task { await read(providers) }
  }

  /// "2 photos and a PDF"
  var what: String {
    let p = photos == 1 ? "a photo" : "\(photos) photos"
    let f = pdfs == 1 ? "a PDF" : "\(pdfs) PDFs"
    return [photos > 0 ? p : "", pdfs > 0 ? f : ""].filter { !$0.isEmpty }.joined(separator: " and ")
  }

  var isAdded: Bool { if case .added = step { true } else { false } }

  /// A piece takes every kind that was shared.
  func takes(_ piece: Shelf.Piece) -> Bool { (photos == 0 || piece.photos) && (pdfs == 0 || piece.files) }

  private func read(_ providers: [NSItemProvider]) async {
    for (at, provider) in providers.prefix(20).enumerated() {
      let pdf = provider.hasItemConformingToTypeIdentifier(UTType.pdf.identifier)
      guard pdf || provider.hasItemConformingToTypeIdentifier(UTType.image.identifier) else { continue }
      let name = String(format: "%02d", at) + (pdf ? ".pdf" : ".image")
      if await copy(provider, pdf ? .pdf : .image, to: tray.appending(path: name)) {
        if pdf { pdfs += 1 } else { photos += 1 }
      }
    }
    step = photos + pdfs == 0 ? .nothing : .picking
  }

  /// The file, copied while the system holds it open for us.
  private func copy(_ provider: NSItemProvider, _ type: UTType, to place: URL) async -> Bool {
    await withCheckedContinuation { (done: CheckedContinuation<Bool, Never>) in
      _ = provider.loadFileRepresentation(for: type, openInPlace: false) { url, _, _ in
        guard let url else { return done.resume(returning: false) }
        done.resume(returning: (try? FileManager.default.copyItem(at: url, to: place)) != nil)
      }
    }
  }

  func pick(_ piece: Shelf.Piece) {
    guard (try? shelf.put(tray, on: piece)) != nil else { return }
    step = .added(piece.title)
  }

  func cancel() {
    shelf.drop(tray)
    done()
  }

  func finish() { done() }
}
