@testable import FullVisionKit
import StudentAPI
import Testing
import UIKit

@testable import StudentApp

/// Write in FullVision's word processor keeps the web page's writing as it is: what goes into the editor comes back the same.
@MainActor @Suite struct RichTextTests {
  @Test func everyKindOfFormattingComesBackUnchanged() {
    let body = WritingBody(
      v: 1,
      blocks: [
        .init(t: "h1", c: [.init(x: "My Proposal")]),
        .init(t: "h2", c: [.init(x: "Question")]),
        .init(
          t: "p",
          c: [
            .init(x: "Will "), .init(x: "plants", b: true), .init(x: " grow "), .init(x: "faster", i: true, u: true),
            .init(x: " with "), .init(x: "CO", h: "y"), .init(x: "2", sub: true), .init(x: "?"),
          ]),
        .init(t: "ul", items: [.init(c: [.init(x: "beans")]), .init(c: [.init(x: "two pots")], lvl: 1)]),
        .init(t: "ol", items: [.init(c: [.init(x: "plant")]), .init(c: [.init(x: "measure")])]),
        .init(
          t: "table", rows: [[.init(c: [.init(x: "Pot")]), .init(c: [])], [.init(c: [.init(x: "A")]), .init(c: [])]]),
        .init(t: "p", c: [.init(x: "See "), .init(x: "fullvision.ca", a: "https://fullvision.ca")]),
      ])
    let text = RichText.string(body, width: 320)
    #expect(RichText.body(text) == body)
  }

  @Test func aHighlightRaisedTextAndASymbolSetHereAreKeptAsTheWebPageKeepsThem() {
    let draft = Writing(server: FakeServer(), me: SignedIn(token: "t", enrollment: "e"), piece: "p", revising: false)
    let editing = Editing(draft)
    let view = UITextView(usingTextLayoutManager: true)
    editing.view = view
    view.attributedText = RichText.string(WritingBody(plain: "CO2 is a gas"), width: 320)
    view.selectedRange = NSRange(location: 0, length: 2)
    editing.highlight("g")
    view.selectedRange = NSRange(location: 2, length: 1)
    editing.raise("sub")
    view.selectedRange = NSRange(location: 12, length: 0)
    view.insertText(" ≈")
    #expect(
      RichText.body(view.attributedText)
        == WritingBody(
          v: 1, blocks: [.init(t: "p", c: [.init(x: "CO", h: "g"), .init(x: "2", sub: true), .init(x: " is a gas ≈")])])
    )
    // Chosen again, each goes back.
    view.selectedRange = NSRange(location: 2, length: 1)
    editing.raise("sub")
    view.selectedRange = NSRange(location: 0, length: 2)
    editing.highlight(nil)
    #expect(RichText.body(view.attributedText) == WritingBody(plain: "CO2 is a gas ≈"))
  }

  @Test func aTitleAndANumberedListAreReadFromHowTheyLook() {
    let text = NSMutableAttributedString(string: "Lab\n", attributes: RichText.base("h1"))
    let list = NSTextList(markerFormat: .numbered, options: 0)
    text.append(NSAttributedString(string: "one\n", attributes: RichText.base("p", lists: [list])))
    text.append(NSAttributedString(string: "two", attributes: RichText.base("p", lists: [list])))
    #expect(
      RichText.body(text)
        == WritingBody(
          v: 1,
          blocks: [
            .init(t: "h1", c: [.init(x: "Lab")]),
            .init(t: "ol", items: [.init(c: [.init(x: "one")]), .init(c: [.init(x: "two")])]),
          ]
        ))
  }
}
