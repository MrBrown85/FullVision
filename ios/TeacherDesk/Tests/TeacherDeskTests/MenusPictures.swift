import AppKit
import SwiftUI
import Testing

@testable import TeacherDesk

extension ControlsPictures {
  @Test(.enabled(if: GradebookPictures.folder != nil), arguments: looks)
  func takesMenus(_ look: NSAppearance.Name) async throws {
    try await takeStates("action-menu--closed", look) { account("Ms. Brown") }
    try await take("action-menu--open", look, opens: true) { account("Ms. Brown") }
    try await take("action-menu--more", look) {
      HouseMenu("More", systemImage: "ellipsis") { Button("Print") {} }
        .labelStyle(.iconOnly).menuIndicator(.hidden).menuKind(.more)
    }
    try await take("action-menu--long-name", look) {
      account("Mrs. Alexandra Featherstonehaugh-Ramirez").frame(width: 220)
    }
    try await take("action-menu--icons-and-groups", look, opens: true) {
      HouseMenu("Class") {
        Button("Duplicate Class", systemImage: "doc.on.doc") {}
        Divider()
        Button("Archive Class", systemImage: "archivebox") {}
        Button("Delete Class") {}.disabled(true).help("Delete Class appears here once a class is archived.")
      }
      .redLines("Archive Class", "Delete Class")
    }
    try await takeStates("choice-menu--closed", look) { sort }
    try await take("choice-menu--open", look, opens: true) { sort }
    try await take("choice-menu--counts", look, opens: true) {
      HouseMenu("Show: All, 26") {
        Toggle("To Return", isOn: .constant(false)).badge(3)
        Toggle("Returned", isOn: .constant(false)).badge(Text("0"))
        Toggle("All", isOn: .constant(true)).badge(26)
      }
    }
    try await takeStates("picker--full", look) { course("sci").frame(width: 220) }
    try await take("picker--full-open", look, opens: true) { course("sci").frame(width: 220) }
    try await take("picker--long-name", look) { course("ela").frame(width: 220) }
    try await take("picker--small", look) { course("sci").controlSize(.small).frame(width: 220) }
  }

  private func account(_ name: String) -> some View {
    HouseMenu(name, systemImage: "person") {
      Button("Report a Problem") {}
      Button("Reset Demo Data") {}
      Button("Sign Out") {}.keyboardShortcut("q", modifiers: [.command, .shift])
      Menu("Move To") { Button("Science 8") {} }
    }
    .redLines("Reset Demo Data", "Sign Out")
  }

  private var sort: some View {
    HouseMenu("Sort: Last Name", systemImage: "arrow.up.arrow.down") {
      Picker("Sort", selection: .constant("Last Name")) {
        ForEach(["First Name", "Last Name", "Grade, Lowest First", "Most Missing Work", "Flagged First"], id: \.self) {
          Text($0).tag($0)
        }
      }
      .pickerStyle(.inline).labelsHidden()
    }
  }

  private func course(_ chosen: String) -> some View {
    HousePicker("Select course", selection: .constant(chosen)) {
      Text("Science 8").tag("sci")
      Text("English Language Arts 10: Literary Studies and New Media, Block D").tag("ela")
    }
  }
}

extension ControlsPictures {
  @Test(.enabled(if: GradebookPictures.folder != nil), arguments: looks)
  func takesTogglesAndSteppers(_ look: NSAppearance.Name) async throws {
    let kinds: [(String, DeskToggle)] = [("switch", .houseSwitch), ("tick", .houseTick), ("pressed-chip", .housePress)]
    for (name, style) in kinds {
      func toggle(_ isOn: Bool) -> some View { Toggle("Show Missing", isOn: .constant(isOn)).toggleStyle(style) }
      try await takeStates("\(name)--off", look) { toggle(false) }
      try await take("\(name)--on", look) { toggle(true) }
      try await take("\(name)--cant-change", look) { toggle(true).disabled(true) }
      try await take("\(name)--named", look) { VStack { toggle(true) }.labelsVisibility(.visible) }
    }
    try await takeStates("stepper--anumber", look, at: 0.85) { stepper }
  }

  private var stepper: some View {
    HouseStepper(name: "Points") {
    } less: {
    } middle: {
      TextField("Points", text: .constant("2")).frame(width: 48)
    }
  }
}

/// The boxes, over a page as big as the smallest window.
extension ControlsPictures {
  @Test(.enabled(if: GradebookPictures.folder != nil), arguments: looks)
  func takesBoxes(_ look: NSAppearance.Name) async throws {
    let words = "What you typed isn’t saved yet. If you leave now, it will be lost."
    try await takeBox("box--danger", look) { page in
      page.asks("Unsaved Changes", isPresented: .constant(true)) {
        Button("Leave Anyway", role: .destructive) {}
        Button("Cancel", role: .cancel) {}
      } message: {
        Text(words)
      }
    }
    try await takeBox("box--plain", look) { page in
      page.asks("Sign Out", isPresented: .constant(true)) {
        Button("Sign Out") {}
        Button("Cancel", role: .cancel) {}
      } message: {
        Text("Everything is saved.")
      }
    }
  }

  private func takeBox(
    _ name: String, _ look: NSAppearance.Name, @ViewBuilder _ page: (Color) -> some View
  ) async throws {
    try await take(name, look, after: .milliseconds(700), opens: true) { page(Look.bg).frame(width: 760, height: 480) }
  }
}
