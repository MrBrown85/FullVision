import Foundation
import SwiftUI
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// What the Gradebook says beside a cell and over the page, and how long it stays.
@MainActor @Suite
struct GradebookMessagesTests {
  let mac: OneMac

  init() throws { mac = try OneMac() }

  // A teacher has ten seconds to press Undo on the message (ui/UndoMessage.tsx) and six to read why a score was not saved
  // (web/useTip.ts). The tests give themselves longer.
  @Test func theMessagesStayAsLongAsOnTheWeb() throws {
    let model = GradebookModel(try mac.desk())
    #expect(model.tellsFor == .seconds(10) && model.saysFor == .seconds(6))
  }

  // And then each goes with nothing pressed.
  @Test func theMessagesGoByThemselves() async throws {
    let page = try await GradebookOpened.open(mac)
    let model = page.model
    (model.saysFor, model.tellsFor) = (.milliseconds(50), .milliseconds(50))
    model.say("Not saved.", at: ScoreAt(cell: page.cell(0, 0), rowId: nil), isRefusal: true)
    model.tell(Rules.Told(words: "Marked.", undoes: nil))
    #expect(model.said != nil && model.told != nil)
    try await until { model.said == nil && model.told == nil }
  }

  // In dark the message is near the colour of the card behind it. In light it has an edge only with Increase Contrast.
  @Test(arguments: [NSAppearance.Name.aqua, .darkAqua, .accessibilityHighContrastAqua])
  func theMessageHasAnEdgeWhereItNeedsOne(_ look: NSAppearance.Name) throws {
    // Increase Contrast is the Mac's own setting, which a window's look doesn't change.
    let contrast: ColorSchemeContrast = look == .accessibilityHighContrastAqua ? .increased : .standard
    let message = NSHostingView(
      rootView: UndoMessage(words: "Marked Missing.", undo: {}).environment(\._colorSchemeContrast, contrast))
    message.appearance = NSAppearance(named: look)
    message.frame.size = message.fittingSize
    let picture = try #require(message.bitmapImageRepForCachingDisplay(in: message.bounds))
    message.cacheDisplay(in: message.bounds, to: picture)
    // Its left edge half way up, and just inside that. Under it are 24 points of nothing.
    let middle = Int(Double(picture.pixelsHigh) * (1 - 24 / message.bounds.height) / 2)
    #expect((picture.colorAt(x: 0, y: middle) == picture.colorAt(x: 8, y: middle)) == (look == .aqua))
  }
}
