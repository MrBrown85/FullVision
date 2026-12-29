import SwiftUI
import TeacherKit

private typealias Labels = Rules.AssignmentsLabels

/// The list's own filters, over the search and filters in the toolbar, and how many rows are left.
struct BulkFilters: View {
  let table: Rules.BulkTable
  let wanted: Rules.BulkWanted
  let model: BulkModel

  var body: some View {
    HStack(alignment: .top, spacing: Look.space2) {
      Wrapping(across: Look.space2, down: Look.space2) { filters }
      Spacer(minLength: 0)
      Text(table.count).monospacedDigit().foregroundStyle(Look.text2).fixedSize().frame(minHeight: Look.controlH)
    }
    .font(.system(size: Look.textSm))
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.listFilters)
  }

  @ViewBuilder private var filters: some View {
    pick(Labels.module, table.modules, \.module)
    pick(Labels.term, table.terms, \.term)
    pick(Labels.scoring, table.scorings, \.scoring)
    only(Labels.noDue, \.isNoDue)
    if table.hasDrafts { only(Labels.drafts, \.isDrafts) }
    if table.hasClosed { only(Labels.closed, \.isClosed) }
  }

  @ViewBuilder private func pick(
    _ name: String, _ offers: [Rules.BulkOffer], _ path: WritableKeyPath<Rules.BulkWanted, String>
  ) -> some View {
    if !offers.isEmpty {
      HousePicker(
        name,
        selection: Binding {
          wanted[keyPath: path]
        } set: {
          model.set(path, $0)
        }
      ) { ForEach(offers) { Text($0.name).tag($0.id) } }
      .fixedSize()
      .modifier(FilterPlate(isOn: wanted[keyPath: path] != offers.first?.id))
    }
  }

  private func only(_ name: String, _ path: WritableKeyPath<Rules.BulkWanted, Bool>) -> some View {
    Toggle(
      name,
      isOn: Binding {
        wanted[keyPath: path]
      } set: {
        model.set(path, $0)
      }
    )
    .toggleStyle(.houseTick)
    .modifier(FilterPlate(isOn: wanted[keyPath: path]))
  }
}

/// A filter's own white plate, tinted while it narrows the list (web/bulk/BulkEdit.module.css, `.filters`).
private struct FilterPlate: ViewModifier {
  let isOn: Bool

  func body(content: Content) -> some View {
    content
      .fontWeight(.medium)
      .foregroundStyle(isOn ? Look.btnTintText : Look.text2)
      .padding(.leading, Look.space3)
      .padding(.trailing, Look.space2)
      .frame(minHeight: Look.controlH)
      .background(isOn ? Look.btnTint : Look.surface, in: .rect(cornerRadius: Look.radiusSm))
  }
}

/// Over the ticked rows: what they can all be set to at once (web/bulk/BulkBar.tsx).
struct BulkBar: View {
  let table: Rules.BulkTable
  let model: BulkModel
  @State private var giving: Rules.BulkBox?

  var body: some View {
    HStack(alignment: .top, spacing: Look.space2) {
      Wrapping(across: Look.space2, down: Look.space2) { sets }
      Spacer(minLength: 0)
      Button(Labels.clear) { model.clearTicks() }.buttonStyle(.blueWords).fontWeight(.semibold)
        .frame(minHeight: Look.controlH)
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel("Change the ticked assessments")
  }

  @ViewBuilder private var sets: some View {
    Text(table.selected).fontWeight(.semibold).frame(minHeight: Look.controlH).spoken(table.selected)
    if table.mayAssign { Button(Labels.assign) { model.press(isAssign: true) }.buttonStyle(.main) }
    set(Labels.setCategory, table.rowCategories, .category)
    set(Labels.setModule, table.rowModules, .module)
    if !table.lateChoices.isEmpty {
      HouseMenu(Labels.lateMenu) {
        ForEach(table.lateChoices) { choice in
          Button(choice.name) {
            if choice.id == "until" { giving = .until } else { model.change(nil, .late, to: choice.id) }
          }
        }
      }
      .fixedSize()
    }
    HouseMenu(Labels.datesMenu) {
      Button(Labels.setDue) { giving = .due }
      Divider()
      ForEach(table.moves) { move in Button(move.name) { model.change(nil, .move, to: move.id) } }
    }
    .fixedSize()
    if let giving {
      let name = giving == .due ? Labels.setDue : Labels.lateUntil
      HStack(spacing: Look.space1) {
        Text(name)
        GiveDay(name: name, first: giving == .until ? table.lateFirst : "") {
          self.giving = nil
          if let day = $0 { model.change(nil, giving, to: day) }
        }
        .id(giving)
      }
    }
    set(Labels.setFactor, table.factors, .factor)
    set(Labels.studentsSend, table.sends, .sends)
  }

  @ViewBuilder private func set(_ name: String, _ offers: [Rules.BulkOffer], _ field: Rules.BulkBox) -> some View {
    if !offers.isEmpty {
      HouseMenu(name) {
        ForEach(offers) { offer in Button(offer.name) { model.change(nil, field, to: offer.id) } }
      }
      .fixedSize()
    }
  }
}
