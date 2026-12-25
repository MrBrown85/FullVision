import SwiftUI
import TeacherKit

/// One of a row's menus, shut. Until the row has its controls it is only what shows.
struct RowPick: View {
  let name: String
  let offers: [Rules.BulkOffer]
  let chosen: String
  let isTicked: Bool
  let isWhole: Bool
  let choose: (String) -> Void

  private var now: String { offers.first { $0.id == chosen }?.name ?? "" }

  var body: some View {
    if isWhole {
      HouseMenu {
        Picker(
          name,
          selection: Binding {
            chosen
          } set: {
            if $0 != chosen { choose($0) }
          }
        ) { ForEach(offers) { Text($0.name).tag($0.id) } }
        .pickerStyle(.inline).labelsHidden()
      } label: {
        face
      }
      .menuKind(.bare).menuIndicator(.hidden)
      .accessibilityLabel(name)
      .accessibilityValue(now)
    } else {
      DeskButtonFace(kind: .bare, isPressed: false) { face }
    }
  }

  private var face: some View {
    HStack(spacing: Look.space2) {
      Text(now)
      Spacer(minLength: 0)
      MenuArrow().foregroundStyle(Look.text2)
    }
    .fontWeight(.medium)
    .lineLimit(1)
    .padding(.leading, Look.space2)
    .padding(.trailing, 6)
    .frame(maxWidth: .infinity, minHeight: 28)
    .background(isTicked ? Look.surface : .clear, in: .rect(cornerRadius: Look.radiusSm))
    .modifier(QuietEdge(isIn: false))
  }
}
