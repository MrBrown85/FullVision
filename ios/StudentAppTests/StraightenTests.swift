import FullVisionKit
import CoreGraphics
import Testing
import UIKit

@testable import StudentApp

/// A photo of a page on a desk, chosen from the library, is squared up to the page; one that is all page is left alone.
@MainActor @Suite struct StraightenTests {
  /// A white sheet with lines of "writing", turned a little, on a dark wooden desk.
  static func photo(turned: Double, sheet: CGSize = CGSize(width: 850, height: 1100)) -> CGImage {
    let size = CGSize(width: 1500, height: 2000)
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    return UIGraphicsImageRenderer(size: size, format: format).image { drawn in
      let context = drawn.cgContext
      UIColor(red: 0.35, green: 0.25, blue: 0.18, alpha: 1).setFill()
      context.fill(CGRect(origin: .zero, size: size))
      context.translateBy(x: size.width / 2, y: size.height / 2)
      context.rotate(by: turned * .pi / 180)
      let page = CGRect(x: -sheet.width / 2, y: -sheet.height / 2, width: sheet.width, height: sheet.height)
      UIColor.white.setFill()
      context.fill(page)
      UIColor.black.setFill()
      for line in 0..<18 {
        context.fill(
          CGRect(x: page.minX + 80, y: page.minY + 100 + CGFloat(line) * 50, width: sheet.width - 200, height: 8))
      }
    }.cgImage!
  }

  @Test func aTiltedPageIsSquaredUpToTheSheet() throws {
    let straight = try #require(Straighten.page(Self.photo(turned: 12)))
    let shape = Double(straight.width) / Double(straight.height)
    #expect(abs(shape - 850.0 / 1100.0) < 0.08)
    // The desk is gone: the corners are the page's white.
    let page = WorkPage.photo(UIImage(cgImage: straight).jpegData(compressionQuality: 0.9)!)
    #expect(page != nil)
  }

  @Test func aSquaredPageCanGoBackToTheWholePhoto() async throws {
    let jpeg = try #require(UIImage(cgImage: Self.photo(turned: 8)).jpegData(compressionQuality: 0.9))
    let handIn = HandIn(
      piece: "p", title: "Lab", way: .new, writes: false, server: FakeServer(),
      me: SignedIn(token: "t", enrollment: "e"),
      outbox: nil, ended: { _ in }, changed: {})
    await handIn.add([jpeg])
    let squared = try #require(handIn.pages.first)
    let whole = try #require(squared.whole.first)
    #expect(Double(squared.width) / Double(squared.height) < 0.85 && whole.width == 1500 && whole.height == 2000)
    handIn.useWhole(squared)
    #expect(handIn.pages.map(\.id) == [whole.id])
    await handIn.add([jpeg], straightening: false)
    #expect(handIn.pages.last?.whole.isEmpty == true && handIn.pages.last?.width == 1500)
  }

  @Test func aPhotoThatIsAllPageIsLeftAsItIs() {
    #expect(Straighten.page(Self.photo(turned: 0, sheet: CGSize(width: 1500, height: 2000))) == nil)
  }

  @Test func theAreaInsideFourCorners() {
    let square = [CGPoint(x: 0, y: 0), CGPoint(x: 2, y: 0), CGPoint(x: 2, y: 2), CGPoint(x: 0, y: 2)]
    #expect(Straighten.area(square) == 4)
  }
}
