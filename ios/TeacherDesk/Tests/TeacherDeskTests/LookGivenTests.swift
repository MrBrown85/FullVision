import AppKit
import Testing

@testable import TeacherDesk

/// The colours a Core Competency's chip arrives with, against what the web draws for the same words.
@MainActor
struct LookGivenTests {
  @Test(arguments: [
    ("var(--score-3)", [46, 125, 50], [48, 209, 88]),
    ("var(--score-4)", [21, 101, 192], [10, 132, 255]),
    ("color-mix(in srgb, #e67700 65%, var(--text))", [160, 88, 11], [235, 163, 86]),
    ("color-mix(in srgb, var(--score-3) 65%, var(--text))", [40, 91, 43], [117, 222, 144]),
    ("color-mix(in srgb, var(--score-4) 65%, var(--text))", [24, 76, 136], [92, 172, 252]),
  ])
  func aCoreCompetencysColoursAreTheWebs(_ css: String, day: [Double], night: [Double]) throws {
    // One colour, drawn by day and by night: it is not worked out once and kept.
    let colour = try #require(Look.given(css))
    for (look, web) in [(NSAppearance.Name.aqua, day), (.darkAqua, night)] {
      var drawn: NSColor?
      NSAppearance(named: look)?.performAsCurrentDrawingAppearance { drawn = colour.usingColorSpace(.sRGB) }
      let seen = try #require(drawn)
      for (part, value) in zip([seen.redComponent, seen.greenComponent, seen.blueComponent], web) {
        #expect(abs(part * 255 - value) <= 1, "\(css) in \(look.rawValue)")
      }
    }
  }

  @Test func aMixThatCannotBeReadIsNone() {
    #expect(Look.given("color-mix(in srgb, var(--nobody) 65%, var(--text))") == nil)
    #expect(Look.given("color-mix(in srgb, #e67700, var(--text))") == nil)
  }
}
