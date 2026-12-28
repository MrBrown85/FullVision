import CoreML
import CryptoKit
import FullVisionKit
import PDFKit
import TeacherKit
import UIKit
import Vision

/// Files made into pages on this phone, and what Vision reads on them. Nothing here leaves the phone.
nonisolated enum PageReading {
  struct Page: Sendable {
    let page: WorkPage
    /// How much its picture changes: the web's blank-page check decides from it.
    var change: Double { UIImage(data: page.thumb).map(WorkPage.sharpness) ?? 1000 }
  }

  /// Why a file can't be used, and the words for it.
  struct Refused: Error {
    let why: Rules.WhyUnread
    let words: String
  }
  private static let unreadable = Refused(why: .unreadable, words: "That file couldn't be used. Try another photo.")

  static let mostInAScan = 150, mostInAFile = 20 * 1024 * 1024
  private static let tooLong = Refused(why: .tooLong, words: "That PDF is too long to add here.")

  /// The files' pages in order, a PDF's one at a time so a long scan shows how far it has got; and why one was refused.
  /// `scan`: a pile to split, which has a most of its own.
  static func read(
    _ files: [Data], scan: Bool, straightening: Bool, step: @escaping @MainActor (_ page: Int, _ of: Int) -> Void
  ) async -> (pages: [Page], refused: Refused?) {
    let opened: [(file: Data, pdf: PDFDocument?)]
    switch open(files) {
    case .success(let all): opened = all
    case .failure(let refused): return ([], refused)
    }
    let total = opened.reduce(0) { $0 + ($1.pdf?.pageCount ?? 1) }
    guard !scan || total <= mostInAScan else { return ([], tooLong) }
    var pages: [Page] = []
    for (file, pdf) in opened {
      for at in 0..<(pdf?.pageCount ?? 1) {
        guard !Task.isCancelled else {
          return ([], Refused(why: .unreadable, words: "Reading stopped before the last page. Add the pages again."))
        }
        await step(pages.count + 1, total)
        let page = autoreleasepool { () -> Page? in
          let data = pdf.map { alone($0, at) } ?? file
          guard let data, let page = try? WorkPage.pages(ofFile: data, straightening: straightening).first else {
            return nil
          }
          return Page(page: page)
        }
        guard let page else { return (pages, unreadable) }
        pages.append(page)
      }
    }
    return (pages, nil)
  }

  /// Each file, with its PDF when it is one; or why one can't be used.
  private static func open(_ files: [Data]) -> Result<[(file: Data, pdf: PDFDocument?)], Refused> {
    var opened: [(file: Data, pdf: PDFDocument?)] = []
    for file in files {
      guard file.starts(with: Data("%PDF-".utf8)) else {
        opened.append((file, nil))
        continue
      }
      guard let pdf = PDFDocument(data: file) else {
        return .failure(unreadable)
      }
      guard !pdf.isLocked else {
        return .failure(Refused(why: .locked, words: "That PDF has a password. Save a copy without one, then add it."))
      }
      guard pdf.pageCount <= mostInAScan, file.count <= mostInAFile else {
        return .failure(tooLong)
      }
      opened.append((file, pdf))
    }
    return .success(opened)
  }

  /// One page of a PDF, as a PDF of its own.
  private static func alone(_ pdf: PDFDocument, _ at: Int) -> Data? {
    guard let page = pdf.page(at: at) else { return nil }
    let one = PDFDocument()
    one.insert(page, at: 0)
    return one.dataRepresentation()
  }

  /// Every code on a page, and whether it is upside down: a sticker is put on the right way up.
  static func codes(_ jpeg: Data) async -> [Rules.CodeSeen] {
    let request = VNDetectBarcodesRequest()
    #if targetEnvironment(simulator)
      // The newer ones find nothing in the simulator.
      request.revision = 1
    #endif
    request.symbologies = [.qr]
    try? VNImageRequestHandler(data: jpeg).perform([request])
    return (request.results ?? []).compactMap { code in
      code.payloadStringValue.map {
        let isUpsideDown = code.topLeft.x > code.bottomRight.x && code.topLeft.y < code.bottomRight.y
        return Rules.CodeSeen(text: $0, isUpsideDown: isUpsideDown)
      }
    }
  }

  /// The lines written on the top quarter of a page, where a name goes; nil when Vision failed to read it, which is not
  /// the same as a page with no words. A failed read is tried once more on the processor alone.
  static func topLines(_ jpeg: Data, names: [String]) async -> [String]? {
    for onCPU in [false, true] {
      let request = VNRecognizeTextRequest()
      request.recognitionLevel = .accurate
      request.usesLanguageCorrection = false
      request.customWords = names
      request.regionOfInterest = CGRect(x: 0, y: 0.75, width: 1, height: 0.25)
      if onCPU, let cpu { request.setComputeDevice(cpu, for: .main) }
      do {
        try VNImageRequestHandler(data: jpeg).perform([request])
        return (request.results ?? []).compactMap { $0.topCandidates(1).first?.string }
      } catch {
        continue
      }
    }
    return nil
  }

  private static var cpu: MLComputeDevice? {
    MLComputeDevice.allComputeDevices.first { if case .cpu = $0 { true } else { false } }
  }

  /// The top of a page as a picture, wide enough to read the name on it.
  static func top(_ jpeg: Data) async -> UIImage? {
    guard let image = UIImage(data: jpeg)?.cgImage else { return nil }
    let width = Double(image.width)
    let top = CGRect(x: 0, y: 0, width: width, height: min(Double(image.height), width * 0.3))
    return image.cropping(to: top).map(UIImage.init(cgImage:))
  }

  /// A quarter turn clockwise.
  static func turned(_ jpeg: Data) async -> Page? {
    guard let image = UIImage(data: jpeg)?.cgImage else { return nil }
    let turned = UIImage(cgImage: image, scale: 1, orientation: .right)
    guard let data = turned.jpegData(compressionQuality: 0.92), let page = WorkPage.photo(data) else { return nil }
    return Page(page: page)
  }
}

extension PageReading.Page {
  var key: String { page.id.uuidString }

  /// The page as the data layer takes it. Its pictures stay the app's own files.
  @MainActor func made(_ door: Door) -> Rules.MadeWorkPage {
    Rules.MadeWorkPage(
      photo: door.hold(page.jpeg), photoBytes: Double(page.jpeg.count), thumb: door.hold(page.thumb),
      thumbBytes: Double(page.thumb.count),
      hash: SHA256.hash(data: page.jpeg).map { String(format: "%02x", $0) }.joined(), width: Double(page.width),
      height: Double(page.height))
  }
}
