import AppKit
import Foundation
import PDFKit
import SwiftUI
import Testing

@testable import TeacherDesk
@testable import TeacherKit

extension GradebookPictures {
  /// The Print Grades box by day and by night, as it opens and at its longest, and two sheets as they print.
  @Test(.enabled(if: folder != nil), arguments: [NSAppearance.Name.aqua, .darkAqua])
  func takesPrintGrades(_ look: NSAppearance.Name) async throws {
    let desk = try OneMac().desk()
    await desk.open()
    await desk.startDemo()
    let model = PrintGradesModel(try #require(desk.classId), shown: nil)
    let window = NSWindow(
      contentRect: NSRect(x: -9000, y: 0, width: 800, height: 600), styleMask: .borderless, backing: .buffered,
      defer: false)
    defer { window.close() }
    window.isReleasedWhenClosed = false
    window.appearance = NSAppearance(named: look)
    window.contentView = NSHostingView(
      rootView: PrintGradesBox(model: model).deskLook().environment(desk).environment(\.controlActiveState, .key))
    window.orderBack(nil)
    window.beKey()
    try await until { model.box != nil }
    try await take(window, model, "print-box-\(look.rawValue)")
    try await printed(model, desk, "print-grades-\(look.rawValue)")
    model.choices?.sheet = .attendance
    model.choices?.paper = .legal
    try await until { model.box?.pages.count == 1 }
    try await take(window, model, "print-attendance-box-\(look.rawValue)")
    try await printed(model, desk, "print-attendance-\(look.rawValue)")
    model.choices?.sheet = .grades
    model.choices?.term = "custom"
    model.choices?.work = .pick
    model.choices?.from = "2026-09-08"
    model.choices?.picked = model.box?.picks.suffix(40).map(\.id) ?? []
    try await until { model.box?.takes.finalGrade == false && model.box?.takes.work == true }
    try await take(window, model, "print-longest-\(look.rawValue)")
  }

  /// A web view is drawn by another process, so its picture is laid over the window's.
  private func take(_ window: NSWindow, _ model: PrintGradesModel, _ name: String) async throws {
    try await Task.sleep(for: .milliseconds(500))
    let page = try #require(model.paper).view
    let cover = NSImageView(image: try await page.takeSnapshot(configuration: nil))
    cover.frame = page.convert(page.bounds, to: window.contentView)
    window.contentView?.addSubview(cover)
    defer { cover.removeFromSuperview() }
    try take(window, name)
  }

  private func printed(_ model: PrintGradesModel, _ desk: Desk, _ name: String) async throws {
    let file = PrintedFile()
    #expect(await model.print(desk, in: file.panel))
    let page = try #require(PDFDocument(url: file.url)?.page(at: 0))
    let size = page.bounds(for: .mediaBox).size
    let picture = page.thumbnail(of: NSSize(width: size.width * 2, height: size.height * 2), for: .mediaBox)
    let bitmap = try #require(picture.tiffRepresentation.flatMap(NSBitmapImageRep.init))
    try #require(bitmap.representation(using: .png, properties: [:]))
      .write(to: try #require(Self.folder).appending(path: name + ".png"))
  }
}
