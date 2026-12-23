import SwiftUI

/// The menu bar: every page and class, each with its keys.
public struct DeskCommands: Commands {
  private let desk: Desk
  @FocusedValue(\.findStudents) private var find

  public init(desk: Desk) { self.desk = desk }

  public var body: some Commands {
    SidebarCommands()
    CommandGroup(after: .sidebar) {
      ForEach(Array(Page.allCases.enumerated()), id: \.element) { index, page in
        Button(page.name) { desk.place = .page(page) }.keyboardShortcut(key(index))
      }
      .disabled(desk.phase != .open)
      Divider()
    }
    CommandMenu("Class") {
      ForEach(Array(desk.classes.enumerated()), id: \.element.id) { index, choice in
        let isOpen = Binding {
          choice.id == desk.classId
        } set: { _ in
          Task { await desk.openClass(choice.id) }
        }
        if index < 9 {
          Toggle(choice.name, isOn: isOpen).keyboardShortcut(key(index), modifiers: [.command, .control])
        } else {
          Toggle(choice.name, isOn: isOpen)
        }
      }
    }
    CommandGroup(replacing: .importExport) {
      DownloadAllMyData().environment(desk).disabled(desk.phase != .open)
    }
    CommandGroup(after: .textEditing) {
      Button("Find") { find?() }.keyboardShortcut("f").disabled(find == nil)
    }
    CommandGroup(replacing: .help) {
      Link("FullVision Help", destination: Today.help)
      Link("Report a Problem", destination: Today.reportAProblem)
    }
  }

  private func key(_ index: Int) -> KeyEquivalent { KeyEquivalent(Character("\(index + 1)")) }
}
