import SwiftUI

/// A full-width button. `busy`: what it started has not finished.
public struct BigButton: View {
  let title: String, systemImage: String
  var prominent = false
  var busy = false
  let action: () -> Void

  public init(
    _ title: String, systemImage: String, prominent: Bool = false, busy: Bool = false, action: @escaping () -> Void
  ) {
    (self.title, self.systemImage, self.prominent, self.busy, self.action) = (
      title, systemImage, prominent, busy, action
    )
  }

  public var body: some View {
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
public struct Field: ViewModifier {
  public init() {}

  public func body(content: Content) -> some View {
    content
      .padding(12)
      .background(Color.page, in: .rect(cornerRadius: 12))
      .overlay { RoundedRectangle(cornerRadius: 12).stroke(Color.hairline) }
  }
}

/// What went wrong, and what to do. It is read out when it appears.
public struct Message: View {
  let text: String

  public init(text: String) { self.text = text }

  public var body: some View {
    Label(text, systemImage: "exclamationmark.circle.fill")
      .foregroundStyle(Color.missing)
      .padding(.top, 12)
      .onAppear { AccessibilityNotification.Announcement(text).post() }
      .onChange(of: text) { AccessibilityNotification.Announcement(text).post() }
  }
}

/// Two or more lists, one shown at a time: the student page's switch. Apple's own is a full pill whose words do not grow
/// with the text size.
public struct Switcher<Value: Hashable>: View {
  let name: String
  @Binding var chosen: Value
  let choices: [(title: String, value: Value)]
  /// A choice whose title is red: To Do when something is Missing.
  var alert: Value?
  /// Over a list that scrolls behind it: the track is the bars' glass, and the
  /// choice on is grey, as on the tab bar.
  var floats = false
  @Environment(\.accessibilityReduceMotion) private var still
  @Namespace private var space

  public init(
    name: String, chosen: Binding<Value>, choices: [(title: String, value: Value)], alert: Value? = nil,
    floats: Bool = false
  ) {
    (self.name, _chosen, self.choices, self.alert, self.floats) = (name, chosen, choices, alert, floats)
  }

  public var body: some View {
    HStack(spacing: 4) {
      ForEach(choices, id: \.value) { choice in
        let isOn = choice.value == chosen
        Button {
          withAnimation(still ? nil : .snappy(duration: 0.25)) { chosen = choice.value }
        } label: {
          Text(choice.title)
            .font(.subheadline.weight(isOn ? .semibold : .medium))
            .foregroundStyle(choice.value == alert ? Color.missing : Color.ink)
            .multilineTextAlignment(.center)
            .padding(6)
            .frame(maxWidth: .infinity, minHeight: 40, maxHeight: .infinity)
            .background {
              if isOn {
                RoundedRectangle(cornerRadius: 8).fill(floats ? Color(hex: 0x767680).opacity(0.16) : .white)
                  .shadow(color: .black.opacity(floats ? 0 : 0.12), radius: 1.5, y: 1)
                  .matchedGeometryEffect(id: "thumb", in: space)
              }
            }
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(isOn ? .isSelected : [])
      }
    }
    .fixedSize(horizontal: false, vertical: true)
    .padding(3)
    .background(Color(hex: 0x767680).opacity(floats ? 0 : 0.12), in: .rect(cornerRadius: 10))
    .glassEffect(floats ? .regular : .identity, in: .rect(cornerRadius: 10))
    .accessibilityElement(children: .contain)
    .accessibilityLabel(name)
  }
}
