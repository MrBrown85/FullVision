import SwiftUI

/// The menu bar: every page and class, each with its keys.
public struct DeskCommands: Commands {
  private let desk: Desk

  public init(desk: Desk) { self.desk = desk }

  public var body: some Commands {
    SidebarCommands()
    CommandGroup(after: .sidebar) {
      ForEach(Array(Page.allCases.enumerated()), id: \.element) { index, page in
        Button(page.name) { desk.place = .page(page) }.keyboardShortcut(key(index))
      }
      .disabled(desk.phase != .open || desk.making != nil)
      GradebookViewActions(desk: desk).disabled(desk.isWaiting)
      Divider()
    }
    CommandMenu("Class") {
      Group {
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
        ClassActions(desk: desk)
      }
      // It is for the class it was opened on, and would be lost with the page under it.
      .disabled(desk.making != nil)
    }
    CommandGroup(replacing: .importExport) {
      DownloadAllMyData().environment(desk).disabled(desk.phase != .open)
      GradebookFileActions(desk: desk).disabled(desk.isWaiting)
    }
    CommandGroup(after: .textEditing) {
      FindAction()
    }
    CommandGroup(replacing: .help) {
      Link("FullVision Help", destination: Today.help)
      ReportAProblem(desk: desk).disabled(desk.phase != .open)
    }
  }

  private func key(_ index: Int) -> KeyEquivalent { KeyEquivalent(Character("\(index + 1)")) }
}

/// By itself: a page gives its Find anew each time it is drawn, and the rest of the menu bar isn't made again for that.
private struct FindAction: View {
  @FocusedValue(\.findStudents) private var find

  var body: some View { Button("Find") { find?() }.keyboardShortcut("f").disabled(find == nil) }
}

/// What there is to do on each page. Another class can still be picked while one is on its way, but nothing done to this.
struct ClassActions: View {
  let desk: Desk

  var body: some View {
    Group {
      DashboardActions(desk: desk)
      AssignmentsActions(desk: desk)
      BulletinsActions(desk: desk)
      ObservationsActions(desk: desk)
      ReportingActions(desk: desk)
      StudentActions(desk: desk)
    }
    .disabled(desk.isWaiting)
  }
}
