import SwiftUI

struct SettingsView: View {
  @Environment(Session.self) private var session
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    @Bindable var session = session
    NavigationStack {
      List {
        Section { Label("Signed in as \(session.firstName)", systemImage: "person.crop.circle") }
        if session.pages.count > 1 {
          Section("Switch Class") {
            ForEach(session.pages, id: \.enrollment) { page in
              Button {
                session.switchClass(to: page.enrollment)
                dismiss()
              } label: {
                HStack {
                  VStack(alignment: .leading) {
                    Text(page.name)
                    Text(page.block).font(.subheadline).foregroundStyle(Color.ink2)
                  }
                  Spacer()
                  if page.enrollment == session.page?.enrollment {
                    Image(systemName: "checkmark").fontWeight(.semibold).foregroundStyle(Color.action)
                  }
                }
                .foregroundStyle(Color.ink)
                .contentShape(.rect)
              }
              .accessibilityAddTraits(page.enrollment == session.page?.enrollment ? .isSelected : [])
            }
          }
        }
        Section("Demo Mode") {
          Picker(selection: $session.grading) {
            ForEach(DemoClass.Grading.allCases) { Text($0.label).tag($0) }
          } label: {
            Label("Grading", systemImage: "percent")
          }
        }
      }
      .navigationTitle("Settings")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done", systemImage: "checkmark") { dismiss() } } }
    }
    .presentationDetents([.medium, .large])
  }
}
