import FullVisionKit
import Compression
import Foundation
import StudentAPI
import UniformTypeIdentifiers

extension UTType {
  static let wordDocument = UTType(importedAs: "org.openxmlformats.wordprocessingml.document")
}

/// A Word file turned into the student's writing (shared/word-writing.ts, docs/plans/word-files-plan.md), on the phone,
/// with Apple's own parts: Compression opens the file and XMLParser reads it. Title and headings, bold, italic and
/// underline, bulleted and numbered lists, tables and links come across; tracked changes come as if accepted, and
/// comments are left out. What cannot come across (pictures, equations) is counted, so the student is told.
enum WordFile {
  struct Refused: Error, Equatable { let words: String }
  struct Read: Equatable {
    let body: WritingBody
    /// What did not come across, as a sentence; nil when everything did.
    let left: String?
    /// The file itself, for the teacher once it is handed in.
    let file: Data
  }

  static let mostXML = 50 * 1024 * 1024

  static func read(_ url: URL) throws(Refused) -> Read {
    let open = url.startAccessingSecurityScopedResource()
    defer { if open { url.stopAccessingSecurityScopedResource() } }
    guard let data = try? Data(contentsOf: url) else { throw unreadable }
    return try read(data)
  }

  static func read(_ data: Data) throws(Refused) -> Read {
    if data.starts(with: [0xD0, 0xCF, 0x11, 0xE0]) {
      throw Refused(
        words:
          "This is an older Word file, or it has a password. In Word, save it as a .docx with no password, then choose it again."
      )
    }
    let zip = Zip(data)
    guard let names = zip?.names else { throw notWord }
    if names.contains(where: { $0.hasPrefix("Index/") }) {
      throw Refused(
        words: "This is a Pages file. In Pages, choose Share, Export and Word, then choose the exported file here.")
    }
    if names.contains("word/vbaProject.bin") {
      throw Refused(words: "This Word file has macros. Save it as a plain .docx, then choose it again.")
    }
    guard let zip, let document = zip.file("word/document.xml") else { throw notWord }
    let reader = DocumentReader(
      styles: StyleNames(zip.file("word/styles.xml")), numbering: Numbering(zip.file("word/numbering.xml")),
      links: Links(zip.file("word/_rels/document.xml.rels")))
    let parser = XMLParser(data: document)
    parser.delegate = reader
    guard parser.parse() else { throw unreadable }
    let body = WritingBody(v: 1, blocks: reader.blocks)
    guard !body.words.isEmpty else { throw Refused(words: "This file contains no words. Choose another file.") }
    return Read(body: body, left: reader.left, file: data)
  }

  private static var notWord: Refused { Refused(words: "This is not a Word file. Choose a .docx file.") }
  private static var unreadable: Refused {
    Refused(words: "This phone could not open the file. Open it in Word or Pages, save it again, and choose it again.")
  }
}

/// The parts of a .docx, which is a zip: its directory read from the end, each part inflated by Apple's Compression.
private struct Zip {
  private let data: Data
  private struct Entry {
    let method: UInt16, size: Int, full: Int, at: Int
  }
  private var entries: [String: Entry] = [:]

  var names: [String] { Array(entries.keys) }

  init?(_ data: Data) {
    self.data = data
    let bytes = [UInt8](data)
    guard bytes.count > 22, bytes.starts(with: [0x50, 0x4B, 0x03, 0x04]) else { return nil }
    guard
      let end = stride(from: bytes.count - 22, through: max(0, bytes.count - 65_557), by: -1).first(where: {
        bytes[$0] == 0x50 && bytes[$0 + 1] == 0x4B && bytes[$0 + 2] == 5 && bytes[$0 + 3] == 6
      })
    else { return nil }
    var at = Int(Self.u32(bytes, end + 16))
    for _ in 0..<Int(Self.u16(bytes, end + 10)) {
      guard at + 46 <= bytes.count, Self.u32(bytes, at) == 0x0201_4B50 else { return nil }
      let nameLength = Int(Self.u16(bytes, at + 28))
      let more = Int(Self.u16(bytes, at + 30)) + Int(Self.u16(bytes, at + 32))
      guard at + 46 + nameLength <= bytes.count else { return nil }
      let name = String(bytes: bytes[(at + 46)..<(at + 46 + nameLength)], encoding: .utf8) ?? ""
      entries[name] = Entry(
        method: Self.u16(bytes, at + 10), size: Int(Self.u32(bytes, at + 20)), full: Int(Self.u32(bytes, at + 24)),
        at: Int(Self.u32(bytes, at + 42)))
      at += 46 + nameLength + more
    }
  }

  func file(_ name: String) -> Data? {
    guard let entry = entries[name], entry.full <= WordFile.mostXML else { return nil }
    let bytes = [UInt8](data[entry.at..<min(data.count, entry.at + 30)])
    guard bytes.count == 30, Self.u32(bytes, 0) == 0x0403_4B50 else { return nil }
    let start = entry.at + 30 + Int(Self.u16(bytes, 26)) + Int(Self.u16(bytes, 28))
    guard start + entry.size <= data.count else { return nil }
    let packed = data[start..<(start + entry.size)]
    if entry.method == 0 { return Data(packed) }
    guard entry.method == 8 else { return nil }
    return try? (Data(packed) as NSData).decompressed(using: .zlib) as Data
  }

  private static func u16(_ b: [UInt8], _ at: Int) -> UInt16 { UInt16(b[at]) | UInt16(b[at + 1]) << 8 }
  private static func u32(_ b: [UInt8], _ at: Int) -> UInt32 {
    UInt32(b[at]) | UInt32(b[at + 1]) << 8 | UInt32(b[at + 2]) << 16 | UInt32(b[at + 3]) << 24
  }
}
