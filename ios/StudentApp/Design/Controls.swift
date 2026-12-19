import SwiftUI

/// A full-width button. `busy`: what it started has not finished.
struct BigButton: View {
  let title: String, systemImage: String
  var prominent = false
  var busy = false
  let action: () -> Void

  init(_ title: String, systemImage: String, prominent: Bool = false, busy: Bool = false, action: @escaping () -> Void) {
    (self.title, self.systemImage, self.prominent, self.busy, self.action) = (title, systemImage, prominent, busy, action)
  }

  var body: some View {
    if prominent { button.buttonStyle(.borderedProminent) } else { button.buttonStyle(.bordered) }
  }

  private var button: some View {
    Button(action: action) {
      Group {
        if busy { ProgressView().accessibilityLabel("Loading") } else { Label(title, systemImage: systemImage) }
      }
      .fontWeight(.semibold)
      .frame(maxWidth: .infinity, minHeight: 28)
    }
    .controlSize(.large)
    .disabled(busy)
  }
}

/// A text box's outline.
struct Field: ViewModifier {
  func body(content: Content) -> some View {
    content
      .padding(12)
      .background(Color.page, in: .rect(cornerRadius: 12))
      .overlay { RoundedRectangle(cornerRadius: 12).stroke(Color.hairline) }
  }
}

/// What went wrong, and what to do. It is read out when it appears.
struct Message: View {
  let text: String

  var body: some View {
    Label(text, systemImage: "exclamationmark.circle.fill")
      .foregroundStyle(Color.missing)
      .padding(.top, 12)
      .onAppear { AccessibilityNotification.Announcement(text).post() }
      .onChange(of: text) { AccessibilityNotification.Announcement(text).post() }
  }
}
