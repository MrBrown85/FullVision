import FullVisionKit
import SwiftUI

/// Is This You? A birthday or a student number, or the password printed on the card.
struct CheckView: View {
  @Bindable var entry: CardEntry
  @Environment(Session.self) private var session
  @FocusState private var typing: Bool

  var body: some View {
    Screen {
      VStack(spacing: 8) {
        Text(entry.firstName.prefix(1).uppercased())
          .font(.largeTitle.bold())
          .foregroundStyle(.white)
          .frame(width: 80, height: 80)
          .background(Color.action, in: .circle)
          .accessibilityHidden(true)
        Text("Is this you, \(entry.firstName)?").font(.title.bold()).accessibilityAddTraits(.isHeader)
        if let course = entry.card?.course {
          Text([course.name, ClassPage.blockWords(course.block)].filter { !$0.isEmpty }.joined(separator: " · "))
        }
      }
      .multilineTextAlignment(.center)
      .frame(maxWidth: .infinity)
      .padding(.top, 8)
      Card {
        Text(lead).padding(.bottom, 12)
        if entry.byPassword {
          number("Password")
        } else {
          Switcher(
            name: "Check With", chosen: $entry.by, choices: [("Birthday", .birthday), ("Student Number", .number)]
          )
          .padding(.bottom, 12)
          if entry.by == .birthday {
            DatePicker("Birthday", selection: birthday, in: Self.years, displayedComponents: .date)
              .datePickerStyle(.wheel)
              .labelsHidden()
              .environment(\.timeZone, Day.calendar.timeZone)
              .environment(\.calendar, Day.calendar)
              .frame(maxWidth: .infinity)
          } else {
            number(entry.alsoPassword ? "Student Number or Password" : "Student Number")
          }
        }
        if let message = entry.message { Message(text: message) }
      }
      BigButton("Yes", systemImage: "checkmark", prominent: true, busy: entry.busy, action: confirm)
      BigButton("No", systemImage: "xmark") { entry.giveBack() }.disabled(entry.busy)
      if session.demo != nil { Text(demoNote).frame(maxWidth: .infinity).multilineTextAlignment(.center) }
    }
    .scrollDismissesKeyboard(.interactively)
    .navigationBarTitleDisplayMode(.inline)
    .onChange(of: entry.by) { entry.clearMessage() }
  }

  private func number(_ label: String) -> some View {
    VStack(alignment: .leading, spacing: 6) {
      Text(label).font(.headline).accessibilityHidden(true)
      Fitting(most: entry.numberRoom, text: $entry.number) {
        TextField(label, text: $0, prompt: Text(""))
          .accessibilityLabel(label)
          .font(.title2)
          .keyboardType(.numberPad)
          .focused($typing)
          .modifier(Field())
      }
    }
  }

  private func confirm() {
    typing = false
    Task { await entry.confirm(session) }
  }

  /// The wheel starts at 13 years ago. Until it is moved no birthday is given, so a quick Yes never uses up a try.
  private var birthday: Binding<Date> {
    Binding {
      entry.birthday ?? Self.start
    } set: {
      entry.birthday = $0
    }
  }
  private static let start = Day.calendar.date(byAdding: .year, value: -13, to: Day.today.date)!
  private static let years =
    Day.calendar.date(byAdding: .year, value: -25, to: Day.today.date)!...Day.calendar.date(
      byAdding: .year, value: -4, to: Day.today.date)!

  private var lead: String {
    if entry.byPassword { return "To confirm your identity, type the password printed on your card." }
    return "To confirm your identity, enter your birthday or your student number"
      + (entry.alsoPassword ? ", or the password on your card." : ".")
  }
  private var demoNote: String {
    if entry.byPassword { return "This is Demo Mode. The password on the sample card is \(DemoServer.password)." }
    let day = DemoServer.birthday.long
    return
      "This is Demo Mode. Choose Yes to continue, or try Cece’s birthday, \(day), or her student number, \(DemoServer.number)."
  }
}
