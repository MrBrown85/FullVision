import FullVisionKit
import Foundation
import StudentAPI
import Testing

@testable import StudentApp

/// A Word file becomes the student's writing on the phone: lab.docx is in Word's own shape (a Title and a heading
/// style, a numbering part, a table, a link, a picture, an equation and a tracked deletion), zipped as Word zips it.
@Suite struct WordFileTests {
  private let lab = URL(filePath: #filePath).deletingLastPathComponent().appending(path: "lab.docx")

  @Test func aWordFileBecomesTheWritingItHolds() throws {
    let read = try WordFile.read(Data(contentsOf: lab))
    #expect(
      read.body
        == WritingBody(
          v: 1,
          blocks: [
            .init(t: "h1", c: [.init(x: "My Lab")]),
            .init(t: "h2", c: [.init(x: "Question")]),
            .init(
              t: "p",
              c: [
                .init(x: "Plants grew "), .init(x: "faster", b: true), .init(x: " with "),
                .init(x: "music", i: true, u: true), .init(x: "."),
              ]),
            .init(t: "ul", items: [.init(c: [.init(x: "Two pots")]), .init(c: [.init(x: "Beans")], lvl: 1)]),
            .init(t: "ol", items: [.init(c: [.init(x: "Plant")]), .init(c: [.init(x: "Measure")])]),
            .init(
              t: "table",
              rows: [
                [.init(c: [.init(x: "Pot")]), .init(c: [.init(x: "Height")])],
                [.init(c: [.init(x: "Music")]), .init(c: [.init(x: "12 cm")])],
              ]),
            .init(t: "p", c: [.init(x: "See "), .init(x: "my notes", a: "https://fullvision.ca/notes")]),
          ]))
    #expect(read.left == "1 picture and 1 equation didn’t come across.")
  }

  @Test func whatIsNotAWordFileSaysWhy() {
    #expect(throws: WordFile.Refused(words: "That is not a Word file. Choose a .docx file.")) {
      try WordFile.read(Data("plain words".utf8))
    }
    #expect(
      throws: WordFile.Refused(
        words:
          "This is an older Word file, or it has a password. In Word, save it as a .docx with no password, then choose it again."
      )
    ) { try WordFile.read(Data([0xD0, 0xCF, 0x11, 0xE0, 0, 0, 0, 0])) }
  }
}
