import AppKit
import SwiftUI
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Pictures of Class Results and of the card on an average, light and dark, made as the Gradebook's are.
@MainActor
struct ClassResultsPictures {
  nonisolated static let looks = [NSAppearance.Name.aqua, .darkAqua]

  @Test(.enabled(if: GradebookPictures.folder != nil), arguments: looks)
  func takesItBesideTheGrid(_ look: NSAppearance.Name) async throws {
    let desk = try OneMac().desk()
    await desk.open()
    await desk.startDemo()
    let page = try await GradebookWindow(desk, height: 1000)
    defer { page.close() }
    let window = try #require(page.search?.window)
    window.appearance = NSAppearance(named: look)
    try await until { page.sheet?.rows.count == 27 }
    let grid = try #require(page.grid)
    let column = try #require(grid.column(of: "sci8a4"))
    grid.reveal(Rules.Place(row: Double(grid.shown.layout.rows), column: Double(column)))
    grid.pressAverage(column)
    try await until { grid.marks.openOn != nil }
    try await Task.sleep(for: .seconds(1))
    try GradebookPictures().take(window, "window-\(look.rawValue)")
  }

  @Test(.enabled(if: GradebookPictures.folder != nil), arguments: looks, [380, 460, 720])
  func takesThePanel(_ look: NSAppearance.Name, _ width: CGFloat) async throws {
    let page = try await GridInWindow(OneMac())
    let (desk, results) = (page.desk, page.model.results)
    let window = NSWindow(
      contentRect: NSRect(x: -9000, y: 0, width: width, height: 1000), styleMask: .borderless, backing: .buffered,
      defer: false)
    window.isReleasedWhenClosed = false
    window.appearance = NSAppearance(named: look)
    let host = NSHostingView(rootView: ResultsPanel(results: results).environment(desk))
    host.sizingOptions = []
    window.contentView = host
    window.orderBack(nil)
    defer { window.close() }
    func take(_ name: String) async throws {
      try await Task.sleep(for: .milliseconds(300))
      try GradebookPictures().take(window, "\(name)-\(Int(width))-\(look.rawValue)")
    }
    for (name, id) in [("levels", "sci8a4"), ("points", "sci8q12"), ("done", "sci8q4")] {
      let column = try page.column(id)
      if width == 460, let card = await page.model.averageCard(column, desk) {
        let view = NSHostingView(rootView: AverageCard(card: card))
        let small = NSWindow(
          contentRect: NSRect(origin: .zero, size: view.fittingSize), styleMask: .borderless, backing: .buffered,
          defer: false)
        small.isReleasedWhenClosed = false
        (small.appearance, small.contentView) = (window.appearance, view)
        try GradebookPictures().take(small, "card-\(name)-\(look.rawValue)")
      }
      page.model.pressAverage(column, desk)
      try await page.settle()
      try await take(name)
      if let cell = results.shown?.rows?.rows.last?.cells.last(where: { $0.count > 0 }) {
        results.pick(cell.key, desk)
        try await take("\(name)-picked")
      }
      guard let way = results.shown?.look, results.shown?.spread != nil else { continue }
      results.look(Rules.ResultsLook(by: way.by, chart: .donut), desk)
      try await until { results.shown?.look.chart == .donut }
      results.pick(results.shown?.spread?.slices[1].key, desk)
      try await take("\(name)-donut")
      results.look(Rules.ResultsLook(by: way.by, chart: .dots), desk)
      try await take("\(name)-dots")
    }
    try await page.run(
      "saveAssessments('sci8', getAssessments('sci8').map(a => (a.id === 'sci8q12' ? { ...a, scoreMode: 'dibels' } : a)))"
    )
    page.model.pressAverage(try page.column("sci8q12"), desk)
    try await page.settle()
    try await take("reading")
  }
}

extension GridScroll {
  func column(of work: String) -> Int? {
    shown.layout.columns.firstIndex { shown.sheet.pieces[$0.piece].assessment.id.rawValue == work }
  }
}
