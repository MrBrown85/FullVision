import SwiftUI
import TeacherKit

private typealias Labels = Rules.PrintReportsLabels

/// Whose reports print. The list stays open while students are ticked.
struct StudentPicker: View {
  let state: Rules.PrintPageState
  let model: PrintReportsModel
  @State private var isOpen = false

  var body: some View {
    Button {
      isOpen = true
    } label: {
      HStack(spacing: Look.space1) {
        Text(state.picked).fontWeight(.semibold).lineLimit(1)
        Spacer(minLength: 0)
        Drawing.chevron
      }
      .frame(width: 184 - 2 * Look.space3)
    }
    .accessibilityLabel("\(Labels.selectStudents): \(state.picked)")
    .popover(isPresented: $isOpen, arrowEdge: .bottom) {
      VStack(alignment: .leading, spacing: 0) {
        HStack {
          GoButton(Labels.selectAll) { model.does("pickAll") }
          Spacer()
          GoButton(Labels.deselectAll) { model.does("pickNobody") }
        }
        .padding(.horizontal, Look.space3)
        .padding(.vertical, Look.space2)
        Look.dividerMedium.frame(height: 1)
        ScrollView {
          VStack(alignment: .leading, spacing: 0) {
            ForEach(state.students, id: \.id) { student in
              Toggle(
                student.name,
                isOn: Binding {
                  student.isPicked
                } set: { _ in
                  model.does("tick", student.id.rawValue)
                }
              )
              .toggleStyle(Ticked())
            }
          }
        }
        .frame(maxHeight: 380)
      }
      .font(.system(size: Look.textSm))
      .frame(width: 240)
    }
  }

  /// A row of the list, with a tick at its left while it is picked.
  private struct Ticked: ToggleStyle {
    func makeBody(configuration: Configuration) -> some View {
      Row(isOn: configuration.$isOn) { configuration.label }
    }

    private struct Row<Name: View>: View {
      @Binding var isOn: Bool
      @ViewBuilder let name: Name
      @State private var isOver = false

      var body: some View {
        Button {
          isOn.toggle()
        } label: {
          HStack(spacing: Look.space2) {
            Text(isOn ? "✓" : "").bold().foregroundStyle(Look.link).frame(width: 14, alignment: .leading)
              .accessibilityHidden(true)
            name
            Spacer(minLength: 0)
          }
          .padding(.horizontal, Look.space3)
          .padding(.vertical, 6)
          .background(isOver ? Look.overlayHover : .clear)
          .contentShape(.rect)
        }
        .buttonStyle(.bare)
        .onHover { isOver = $0 }
        .accessibilityAddTraits(isOn ? [.isToggle, .isSelected] : .isToggle)
      }
    }
  }
}
