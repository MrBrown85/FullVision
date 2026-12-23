import UIKit
import XCTest

/// A scan of the class's papers shared into FullVision, split and added in Demo Mode.
final class AddWorkUITests: XCTestCase {
  /// A shelf with one scan on Light Refraction Lab, as the share sheet leaves it: Cece's page, then Mateo's.
  private func shelf() throws -> URL {
    let repo = URL(filePath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
      .deletingLastPathComponent()
    let pdf = UIGraphicsPDFRenderer(bounds: CGRect(x: 0, y: 0, width: 594, height: 792)).pdfData { context in
      for name in ["cell-lab-cece-1", "cell-lab-mateo-1"] {
        context.beginPage()
        UIImage(contentsOfFile: repo.appending(path: "assets/sample-work/\(name).jpg").path())?.draw(
          in: CGRect(x: 0, y: 0, width: 594, height: 792))
      }
    }
    let shelf = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
    let tray = shelf.appending(path: "Inbox/one")
    try FileManager.default.createDirectory(at: tray, withIntermediateDirectories: true)
    try pdf.write(to: tray.appending(path: "000"))
    try Data(#"{"id":"one","course":"sci8","assessment":"sci8a21","at":0}"#.utf8).write(
      to: tray.appending(path: "shared.json"))
    return shelf
  }

  @MainActor
  func testASharedScanIsSplitAndAdded() throws {
    let app = XCUIApplication()
    // On Grade, which puts the groups students made on the piece as it is read. A student in one is not on this sheet,
    // so neither name here is (shared/data-teams-demo.ts).
    app.launchArguments = ["-signedOut", "-td-mobile-tab", "grade"]
    app.launchEnvironment["FV_STORE"] = UUID().uuidString
    app.launchEnvironment["FV_SHELF"] = try shelf().path()
    app.launch()
    XCTAssertTrue(app.buttons["Try Demo Mode"].waitForExistence(timeout: 10))
    app.buttons["Try Demo Mode"].tap()

    XCTAssertTrue(app.navigationBars["Light Refraction Lab"].waitForExistence(timeout: 30))
    app.buttons["Split a Scan"].tap()

    let cece = app.buttons["Name read: Cece Adeyemi. Put it on this piece."]
    XCTAssertTrue(cece.waitForExistence(timeout: 30))
    cece.tap()
    let mateo = app.buttons["Name read: Mateo Cruz. Put it on this piece."]
    XCTAssertTrue(mateo.waitForExistence(timeout: 10))
    mateo.tap()
    XCTAssertTrue(app.buttons["Check the 2 Pieces"].waitForExistence(timeout: 10))
    app.buttons["Check the 2 Pieces"].tap()

    XCTAssertTrue(app.buttons["Add Work for 2 Students"].waitForExistence(timeout: 10))
    app.buttons["Add Work for 2 Students"].tap()
    XCTAssertTrue(app.staticTexts["Added Work for 2 Students"].waitForExistence(timeout: 20))
    XCTAssertTrue(app.buttons["Grade in Scan Order"].exists)
  }
}
