import SwiftUI

/// The class's name and block, and the gear, at the top of every tab.
struct ClassHeader: ViewModifier {
  let page: ClassPage
  @State private var settings = false

  func body(content: Content) -> some View {
    content
      .navigationTitle(page.name)
      .navigationSubtitle(page.block)
      .toolbarTitleDisplayMode(.inlineLarge)
      .toolbar {
        ToolbarItem(placement: .topBarTrailing) {
          Button("Settings", systemImage: "gearshape") { settings = true }.tint(.ink)
        }
      }
      .sheet(isPresented: $settings) { SettingsView() }
  }
}

/// An iPad's tabs sit where the title would be, so the page names the class itself.
struct ClassName: View {
  let page: ClassPage
  @Environment(\.horizontalSizeClass) private var width

  var body: some View {
    if width == .regular {
      HStack(alignment: .firstTextBaseline, spacing: 10) {
        Text(page.name).font(.largeTitle.bold()).accessibilityAddTraits(.isHeader)
        Text(page.block).font(.title3).foregroundStyle(Color.ink2)
      }
    }
  }
}

struct DemoNote: View {
  var body: some View {
    Text("This is Demo Mode. Cece and her results are samples.")
      .font(.footnote)
      .foregroundStyle(Color.ink2)
      .multilineTextAlignment(.center)
      .frame(maxWidth: .infinity)
  }
}
