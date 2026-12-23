import FullVisionKit
import SwiftUI

/// The class's name and block, and the gear, at the top of every tab.
struct ClassHeader: ViewModifier {
  let page: ClassPage
  @Environment(Session.self) private var session
  @State private var settings = false

  func body(content: Content) -> some View {
    content
      .navigationTitle(page.name)
      .navigationSubtitle(ClassPage.line(page.block, offline: session.offlineSince))
      .toolbarTitleDisplayMode(.inlineLarge)
      .toolbar {
        if page.reply.classes.count > 1 { ToolbarItem(placement: .topBarTrailing) { ClassesButton(page: page) } }
        ToolbarItem(placement: .topBarTrailing) {
          Button("Settings", systemImage: "gearshape") { settings = true }.tint(.ink)
        }
      }
      .sheet(isPresented: $settings) { SettingsView(page: page) }
      .onChange(of: session.followed) { settings = false }
      .refreshable { await session.lookAgain(force: true) }
  }
}

/// An iPad's tabs sit where the title would be, so the page names the class itself.
struct ClassName: View {
  let page: ClassPage
  @Environment(\.horizontalSizeClass) private var width
  @Environment(Session.self) private var session

  var body: some View {
    if width == .regular {
      HStack(alignment: .firstTextBaseline, spacing: 10) {
        Text(page.name).font(.largeTitle.bold()).accessibilityAddTraits(.isHeader)
        Text(ClassPage.line(page.block, offline: session.offlineSince)).font(.title3).foregroundStyle(Color.ink2)
      }
    }
  }
}

extension ClassPage {
  /// The block, and when the page kept on the phone was read when that is what shows: "Block B · Offline, from 8:15 AM".
  static func line(_ block: String, offline since: Date?, now: Date = Date()) -> String {
    guard let since else { return block }
    let when =
      Calendar.current.isDate(since, inSameDayAs: now)
      ? since.formatted(date: .omitted, time: .shortened) : since.formatted(.dateTime.month(.abbreviated).day())
    return [block, "Offline, from " + when].filter { !$0.isEmpty }.joined(separator: " · ")
  }
}

struct DemoNote: View {
  @Environment(Session.self) private var session

  var body: some View {
    if session.demo != nil { note }
  }

  private var note: some View {
    Text("This is Demo Mode. Cece and her results are samples.")
      .font(.footnote)
      .foregroundStyle(Color.ink2)
      .multilineTextAlignment(.center)
      .frame(maxWidth: .infinity)
  }
}
