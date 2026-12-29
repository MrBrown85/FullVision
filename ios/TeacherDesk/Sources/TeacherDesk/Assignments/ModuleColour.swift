import SwiftUI
import TeacherKit

private typealias Labels = Rules.AssignmentsLabels

/// Its colour opens a small set to choose from.
struct ModuleColour: View {
  let folder: Rules.WorkFolder
  let model: AssignmentsModel
  @State private var isOpen = false

  var body: some View {
    Button {
      isOpen.toggle()
    } label: {
      swatch(folder.colour, 16)
    }
    .buttonStyle(.bare)
    .help(Labels.changeColour)
    .accessibilityLabel(Labels.changeColour)
    .popover(isPresented: $isOpen, arrowEdge: .bottom) {
      VStack(alignment: .leading, spacing: Look.space2) {
        choices
        CustomColour(colour: folder.colour) {
          model.colour(Door.ModuleId(rawValue: folder.key), $0)
        } done: {
          isOpen = false
        }
      }
      .fixedSize()
      .padding(Look.space3)
    }
  }

  private var choices: some View {
    LazyVGrid(columns: Array(repeating: GridItem(.fixed(28), spacing: Look.space2), count: 5), spacing: Look.space2) {
      ForEach(Array((model.page?.colours ?? []).enumerated()), id: \.element) { at, colour in
        Button {
          isOpen = false
          model.colour(Door.ModuleId(rawValue: folder.key), colour)
        } label: {
          swatch(colour, 28, round: Look.radiusSm).overlay {
            if colour == folder.colour {
              RoundedRectangle(cornerRadius: 11).inset(by: -3).stroke(Look.text, lineWidth: 2)
            }
          }
        }
        .buttonStyle(.bare)
        .accessibilityLabel("Colour \(at + 1)")
        .accessibilityAddTraits(colour == folder.colour ? .isSelected : [])
      }
    }
  }

  private func swatch(_ colour: String, _ size: CGFloat, round: CGFloat = 5) -> some View {
    RoundedRectangle(cornerRadius: round)
      .fill(Look.given(colour).map { Color(nsColor: $0) } ?? Look.border)
      .frame(width: size, height: size)
  }
}

/// The Mac's own colour picker, and a box to type a colour in (web/ModuleColour.tsx). One picked is saved once the picker
/// has rested on it, and one typed with Return.
private struct CustomColour: View {
  let colour: String
  let choose: (String) -> Void
  let done: () -> Void
  @State private var typed = ""
  @State private var picked: String?

  var body: some View {
    HStack(spacing: Look.space2) {
      Text(Labels.customColour).font(.system(size: Look.textSm, weight: .semibold))
      ColorPicker(
        Labels.pickColour,
        selection: Binding {
          Color(nsColor: read(typed) ?? Look.given(colour) ?? .gray)
        } set: {
          typed = Self.hex(NSColor($0))
          picked = typed
        }, supportsOpacity: false
      )
      .labelsHidden()
      TextField(Labels.hexColour, text: $typed)
        .labelsHidden()
        .textFieldStyle(.house(isWrong: read(typed) == nil))
        .controlSize(.small)
        .frame(width: 84)
        .onSubmit {
          guard read(typed) != nil else { return }
          choose(typed)
          done()
        }
    }
    .onAppear { typed = Look.given(colour).map(Self.hex) ?? "" }
    .task(id: picked) {
      guard let picked, (try? await Task.sleep(for: .milliseconds(400))) != nil else { return }
      choose(picked)
      self.picked = nil
    }
    .onDisappear { if let picked { choose(picked) } }
  }

  private func read(_ typed: String) -> NSColor? {
    let digits = typed.trimmingCharacters(in: .whitespaces).trimmingPrefix("#")
    return [3, 6].contains(digits.count) && digits.allSatisfy(\.isHexDigit) ? Look.given("#\(digits)") : nil
  }

  private static func hex(_ colour: NSColor) -> String {
    guard let plain = colour.usingColorSpace(.sRGB) else { return "" }
    let parts = [plain.redComponent, plain.greenComponent, plain.blueComponent]
    return "#" + parts.map { String(format: "%02x", Int(($0 * 255).rounded())) }.joined()
  }
}
