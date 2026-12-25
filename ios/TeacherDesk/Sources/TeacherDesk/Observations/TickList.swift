import SwiftUI

/// One kind of filter: its heading over its rows, which scroll when there are many (ui/FilterPanel.tsx).
struct TickList<Top: View, Rows: View>: View {
  let name: String
  @ViewBuilder let top: Top
  @ViewBuilder let rows: Rows
  @State private var height: CGFloat = 374

  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      FindHeading(name)
      top
      ScrollView {
        VStack(alignment: .leading, spacing: 2) { rows }.onGeometryChange(for: CGFloat.self, of: \.size.height) {
          height = $0
        }
      }
      .frame(height: min(height, 374))
    }
    .padding(Look.space2)
    .frame(width: 236)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(name)
  }
}

extension TickList where Top == EmptyView {
  init(name: String, @ViewBuilder rows: () -> Rows) { self.init(name: name, top: { EmptyView() }, rows: rows) }
}

/// A heading in a list, over the rows it is for.
struct FindHeading: View {
  let words: String
  init(_ words: String) { self.words = words }

  var body: some View {
    Text(words)
      .font(.system(size: Look.textXs, weight: .bold))
      .accessibilityAddTraits(.isHeader)
      .padding(EdgeInsets(top: 6, leading: 10, bottom: 2, trailing: 10))
  }
}

/// A row to tick, blue once it is, with a round mark where only one can be on.
struct TickRow: View {
  let name: String
  /// A colour beside the name.
  var dot = ""
  let isOn: Bool
  var isOne = false
  let press: () -> Void
  @State private var isOver = false

  var body: some View {
    Button(action: press) {
      HStack(spacing: 10) {
        mark
        if let colour = Look.given(dot) { Circle().fill(Color(nsColor: colour)).frame(width: 8, height: 8) }
        Text(name).font(.system(size: Look.textBase)).lineLimit(1)
        Spacer(minLength: 0)
      }
      .padding(.horizontal, Look.space3)
      .frame(minHeight: 34)
      .background(isOver || isOn ? Look.activeLight : .clear, in: .rect(cornerRadius: Look.radiusSm))
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .onHover { isOver = $0 }
    .accessibilityRepresentation {
      let on = Binding {
        isOn
      } set: { _ in
        press()
      }
      if isOne {
        Picker(name, selection: on) { Text(name).tag(true) }.pickerStyle(.radioGroup)
      } else {
        Toggle(name, isOn: on).toggleStyle(.checkbox)
      }
    }
  }

  private var mark: some View {
    let shape = RoundedRectangle(cornerRadius: isOne ? 8 : 4)
    return ZStack {
      shape.fill(isOn ? Look.active : Look.surface)
      shape.strokeBorder(isOn ? Look.active : Look.text2, lineWidth: 1.5)
      if isOn {
        if isOne {
          Circle().fill(Look.onFill).frame(width: 6, height: 6)
        } else {
          Image(systemName: "checkmark").font(.system(size: 9, weight: .bold)).foregroundStyle(Look.onFill)
        }
      }
    }
    .frame(width: 16, height: 16)
  }
}
