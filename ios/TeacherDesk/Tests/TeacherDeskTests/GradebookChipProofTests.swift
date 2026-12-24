import AppKit
import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The chips for the filters that are on, on the Mac: lines B11 and B12 of docs/plans/gradebook-parity.md.
@MainActor
struct GradebookChipProofTests {
  let mac: OneMac

  init() throws { mac = try OneMac() }

  private func demo() async throws -> GradebookWindow {
    let desk = try mac.desk()
    await desk.open()
    await desk.startDemo()
    let page = try await GradebookWindow(desk)
    try await until { page.sheet?.shows.count == 4 }
    return page
  }

  // B11: a chip for each filter that is on, one for a whole folder, and "Showing 1 Student". × takes off its own.
  @Test func aChipForEachFilterTakesOffItsOwn() async throws {
    let page = try await GradebookOpened.open(mac)
    let model = page.model
    let has = try #require(await model.filterLists())
    let (whole, some) = (has.competencies.folders[0], has.competencies.folders[1])
    model.narrow(to: [page.shown.sheet.rows[0].student.id])
    model.filter(
      categories: [has.categories[0].id], competencies: whole.competencies.map(\.id) + [some.competencies[0].id],
      modules: [has.modules[0].id])
    await model.read()
    let names = [has.categories[0].name, has.modules[0].name, whole.name, some.competencies[0].name]
    #expect(model.chips.map(\.text) == names + ["Showing 1 Student"])
    model.remove(model.chips[2])
    await model.read()
    #expect(model.chips.map(\.text) == [names[0], names[1], names[3], "Showing 1 Student"])
    #expect(model.choices?.filters.competencies == [some.competencies[0].id])
    model.remove(try #require(model.chips.last))
    await model.read()
    #expect(model.chips.count == 3 && model.choices?.filters.students.isEmpty == true)
    model.clearFilters()
    await model.read()
    #expect(model.chips.isEmpty)
  }

  @Test func pressingAChipBringsItsColumnsBack() async throws {
    let page = try await demo()
    defer { page.close() }
    let all = try #require(page.sheet?.pieces.count)
    let panel = try await page.openFilter()
    try await panel.press(3)
    try await until { page.chips.count == 1 && (page.sheet?.pieces.count ?? all) < all }
    try panel.key("Escape")
    try await until { page.panel == nil }
    let window = try #require(page.grid?.window)
    let had = window.firstResponder
    try page.click(NSPoint(x: page.chips[0].midX, y: page.chips[0].midY))
    try await until { page.sheet?.pieces.count == all && page.chips.isEmpty }
    // To Filter after a click too, as on the web, where Keyboard Navigation is on. Where it is off, it stays.
    if NSApp.isFullKeyboardAccessEnabled {
      try await until { window.keyboardOn == Rules.GradebookLabels.filter }
    } else {
      #expect(window.firstResponder === had)
    }
  }

  // B12: a chip that doesn't fit is left off whole, never cut. One always shows, on a line below if it must.
  @Test func aChipThatDoesNotFitIsLeftOffWhole() async throws {
    let page = try await demo()
    defer { page.close() }
    let panel = try await page.openFilter()
    let list = try #require(panel.list)
    let lines = (0..<list.numberOfRows).filter {
      list.rowView(atRow: $0, makeIfNecessary: true)?.isGroupRowStyle == false
    }
    for line in lines { try await panel.press(line) }
    try panel.key("Escape")
    try await until { page.panel == nil && !page.chips.isEmpty }
    var counts: [Int] = []
    for width in [CGFloat(1920), 1700, 1440, 1280, DeskWindow.narrowest] {
      page.resize(to: width)
      try await Task.sleep(for: .milliseconds(300))
      let (chips, new) = (page.chips, try #require(page.buttonsInBar.last))
      let before = page.buttonsInBar.dropFirst((page.sheet?.shows.count ?? 0) - 1).first
      counts.append(chips.count)
      #expect(new.maxX <= width && chips.allSatisfy { $0.maxX <= new.minX && $0.height == 24 })
      #expect(chips.allSatisfy { chip in chip.midY < (before?.minY ?? 0) || chip.minX >= (before?.maxX ?? 0) })
    }
    #expect(counts[0] > counts[1] && counts.allSatisfy { (1..<lines.count).contains($0) })
  }
}
