import SwiftUI
import TeacherKit

private typealias Labels = Rules.StudentLabels

/// Buttons that narrow a list to one kind, each with how many there are when that is given.
struct ShowChips<Id: Hashable>: View {
  struct Chip: Identifiable {
    let id: Id
    let name: String
    var count: Double?
    /// The level it is for, which gives it a dot. 0 for none.
    var level: Double = 0
  }

  var label = Labels.show
  let chips: [Chip]
  let chosen: Id
  let choose: (Id) -> Void

  var body: some View {
    Wrapping(across: Look.space2, down: Look.space2) {
      ForEach(chips) { chip in
        Toggle(
          isOn: Binding {
            chip.id == chosen
          } set: { _ in
            choose(chip.id)
          }
        ) {
          HStack(spacing: 6) {
            if chip.level > 0 { LevelDot(level: chip.level).clipShape(.circle) }
            if let count = chip.count {
              Text("\(chip.name) \(Text("\(Int(count))").fontWeight(.medium).foregroundStyle(Look.text2))")
            } else {
              Text(chip.name)
            }
          }
        }
        .toggleStyle(ShowChip())
      }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(label)
  }
}

private struct ShowChip: ToggleStyle {
  func makeBody(configuration: Configuration) -> some View {
    Face(isOn: configuration.$isOn) { configuration.label }
  }

  private struct Face<Words: View>: View {
    @Binding var isOn: Bool
    @ViewBuilder let words: Words
    @State private var isOver = false

    var body: some View {
      let shape = RoundedRectangle(cornerRadius: Look.radiusXs)
      Button {
        isOn.toggle()
      } label: {
        words
          .font(.system(size: Look.textSm, weight: .semibold))
          .foregroundStyle(isOn ? Look.link : Look.text)
          .padding(.horizontal, 10)
          .frame(minHeight: 28)
          .background(isOn ? Look.activeLight : Look.surface, in: shape)
          .overlay { shape.strokeBorder(isOn ? Look.active : isOver ? Look.text3 : Look.border) }
          .contentShape(.rect)
      }
      .buttonStyle(.bare)
      .onHover { isOver = $0 }
      .accessibilityAddTraits(isOn ? [.isToggle, .isSelected] : .isToggle)
    }
  }
}

/// A chip for the one thing a list is narrowed to. A press shows all of it.
struct OnlyChip: View {
  let name: String
  let spoken: String
  let clear: () -> Void

  var body: some View {
    Button(action: clear) {
      HStack(spacing: 6) {
        Text(name).lineLimit(1)
        Image(systemName: "xmark").imageScale(.small)
      }
      .font(.system(size: Look.textSm, weight: .semibold))
      .foregroundStyle(Look.link)
      .padding(.horizontal, 10)
      .frame(minHeight: 28)
      .background(Look.activeLight, in: .rect(cornerRadius: Look.radiusXs))
      .contentShape(.rect)
    }
    .buttonStyle(.bare)
    .accessibilityLabel(spoken)
  }
}
