import StudentAPI
import SwiftUI

/// Settings › Reminders (Colin, Dec 21): when the reminder comes, the morning it is due, a notice when work comes back
/// or a bulletin is posted, and which classes remind at all. Every change sets the reminders again at once.
struct ReminderChoices: View {
  let classes: [OpenedClass]
  @Environment(Session.self) private var session

  var body: some View {
    let outside = session.outside
    List {
      Section {
        time("The Day Before", \.dayBefore, otherwise: 16 * 60)
        time("The Morning It’s Due", \.morningOf, otherwise: 7 * 60 + 30)
      } header: {
        Text("Before Work Is Due")
      }
      Section {
        Toggle("Work Comes Back", isOn: choice(\.cameBack))
        Toggle("A Bulletin Is Posted", isOn: choice(\.bulletins))
      } header: {
        Text("Tell Me When")
      } footer: {
        Text(
          "FullVision looks a few times a day, when your iPhone lets it, so a notice can come a while after. It shows the title only, never your result."
        )
      }
      if classes.count > 1 {
        Section("Classes") {
          ForEach(classes, id: \.enrollment_id) { opened in
            Toggle(
              opened.course.name,
              isOn: Binding {
                !outside.choices.isQuiet(opened.enrollment_id)
              } set: { on in
                var new = outside.choices
                if on { new.quiet.remove(opened.enrollment_id) } else { new.quiet.insert(opened.enrollment_id) }
                set(new)
              })
          }
        }
      }
    }
    .navigationTitle("Reminders")
    .navigationBarTitleDisplayMode(.inline)
  }

  /// A switch, and the time under it while it is on.
  @ViewBuilder private func time(_ name: String, _ key: WritableKeyPath<Reminding, Int?>, otherwise: Int) -> some View {
    let at = session.outside.choices[keyPath: key]
    Toggle(
      name,
      isOn: Binding {
        at != nil
      } set: { on in
        var new = session.outside.choices
        new[keyPath: key] = on ? otherwise : nil
        set(new)
      })
    if let at {
      DatePicker(
        "Time",
        selection: Binding {
          Calendar.current.date(bySettingHour: at / 60, minute: at % 60, second: 0, of: Date()) ?? Date()
        } set: { date in
          let parts = Calendar.current.dateComponents([.hour, .minute], from: date)
          var new = session.outside.choices
          new[keyPath: key] = (parts.hour ?? 0) * 60 + (parts.minute ?? 0)
          set(new)
        }, displayedComponents: .hourAndMinute)
    }
  }

  private func choice(_ key: WritableKeyPath<Reminding, Bool>) -> Binding<Bool> {
    Binding {
      session.outside.choices[keyPath: key]
    } set: { on in
      var new = session.outside.choices
      new[keyPath: key] = on
      set(new)
    }
  }

  private func set(_ new: Reminding) {
    session.outside.choose(new)
  }
}
