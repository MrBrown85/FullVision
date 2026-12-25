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
