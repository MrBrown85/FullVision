import SwiftUI
import UIKit
import UniformTypeIdentifiers

/// The share sheet's screen: the classes' assessments, in SwiftUI.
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

/// One share: its photos and PDFs copied onto the shelf, then given to the assessment picked.
@MainActor @Observable
final class Sharing {
  enum Step: Equatable { case reading, picking, added(String), nothing, failed }

  private(set) var step = Step.reading
  let courses: [SharedShelf.Course]
  private let shelf = SharedShelf()
  private let tray: URL
  private let done: () -> Void

  init(providers: [NSItemProvider], done: @escaping () -> Void) {
    (self.done, courses, tray) = (done, shelf.courses(), shelf.tray())
    Task { await read(providers) }
  }

  var isAdded: Bool { if case .added = step { true } else { false } }

  /// Every file or none: a page left behind would go unnoticed.
  private func read(_ providers: [NSItemProvider]) async {
    let kinds = providers.compactMap { provider -> (NSItemProvider, UTType)? in
      [UTType.pdf, .image].first { provider.hasItemConformingToTypeIdentifier($0.identifier) }.map { (provider, $0) }
    }
    for (at, (provider, type)) in kinds.enumerated() {
      guard await copy(provider, type, to: tray.appending(path: String(format: "%03d", at))) else {
        step = .failed
        return
      }
    }
    step = kinds.isEmpty ? .nothing : .picking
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

  func pick(_ assessment: SharedShelf.Assessment, of course: SharedShelf.Course) {
    do {
      try shelf.put(tray, on: assessment, of: course)
      step = .added(assessment.title)
    } catch { step = .failed }
  }

  func cancel() {
    shelf.drop(tray.lastPathComponent)
    done()
  }

  func finish() { done() }
}
