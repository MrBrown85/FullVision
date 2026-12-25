import AppKit
import Foundation
import Testing

@testable import TeacherDesk
@testable import TeacherKit

extension GradebookPictures {
  /// Class Settings' tabs in a 1440 window, tall enough for most of each.
  @Test(
    .enabled(if: folder != nil), arguments: [NSAppearance.Name.aqua, .darkAqua],
    ["details", "students", "grading", "questionnaires", "student-page", "terms", "competencies", "new"])
  func takesClassSettings(_ look: NSAppearance.Name, _ tab: String) async throws {
    let night = look == .aqua ? "" : "-dark"
    let mac = try OneMac()
    let desk = try mac.desk()
    await desk.open()
    await desk.startDemo()
    let classId = try #require(desk.classId)
    let page = PageInWindow(
      desk, at: .classSettings(classId, tab: tab), look: look, size: NSSize(width: 1440, height: 2400))
    defer { page.close() }
    try await Task.sleep(for: .seconds(4))
    try take(page.spoken.window, "class-\(tab)\(night)")
    if tab == "grading" {
      try page.spoken.press(Rules.ClassSettingsLabels.edit)
      try await Task.sleep(for: .seconds(2))
      try take(page.spoken.window, "class-grading-edit\(night)")
    }
    // Made as narrow as it goes, everything still fits.
    page.spoken.window.setContentSize(NSSize(width: DeskWindow.narrowest, height: 1200))
    try await Task.sleep(for: .seconds(2))
    try take(page.spoken.window, "class-\(tab)-narrow\(night)")
  }
}
