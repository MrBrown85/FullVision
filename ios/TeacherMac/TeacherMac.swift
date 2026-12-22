import SwiftUI
import TeacherDesk
import TeacherKit

/// The teacher's app on a Mac. Its screens are TeacherDesk, which the iPad app will show too.
@main
struct TeacherMac: App {
  @State private var desk: Desk

  init() {
    // One that can't be opened, as on a full disk, still lets the teacher work, until the app is closed.
    let store = Store(url: Store.url) ?? Store(url: .temporaryDirectory.appending(path: "store.sqlite"))!
    _desk = State(initialValue: Desk(store: store))
  }

  var body: some Scene {
    Window("FullVision", id: "main") { DeskWindow(desk: desk) }
      .defaultSize(width: 1440, height: 900)
      .commands { DeskCommands(desk: desk) }
  }
}
