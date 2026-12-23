import FullVisionKit
import SwiftUI

/// The list a row of New Observation opens: several ticked (Students, Tags), or one, with None last (Assessment,
/// Competency), which goes back once picked.
struct PickList: View {
  let title: String
  let groups: [ChoiceGroup]
  @Binding var chosen: [String]
  var multiple = false
  var searchable = true
  @Environment(\.dismiss) private var dismiss
  @State private var query = ""

  var body: some View {
    List {
      ForEach(found) { group in
        Section {
          ForEach(group.items) { item in row(item.title, detail: item.detail, id: item.id) }
        } header: {
          Text(group.label).foregroundStyle(Color.ink2)
        }
      }
      if !multiple && query.isEmpty {
        PickRow(title: "None", isOn: chosen.isEmpty, one: true) {
          chosen = []
          dismiss()
        }
      }
    }
    .navigationTitle(title).navigationBarTitleDisplayMode(.inline)
    .modifier(Search(on: searchable, title: title, query: $query))
  }

  private var found: [ChoiceGroup] {
    groups.compactMap { group in
      let items = group.items.filter { query.isEmpty || $0.title.localizedStandardContains(query) }
      return items.isEmpty ? nil : ChoiceGroup(label: group.label, items: items)
    }
  }

  private func row(_ title: String, detail: String?, id: String) -> some View {
    ObsBeside {
      PickRow(title: title, isOn: chosen.contains(id), one: !multiple) {
        if !multiple {
          chosen = [id]
          dismiss()
        } else if let at = chosen.firstIndex(of: id) {
          chosen.remove(at: at)
        } else {
          chosen.append(id)
        }
      }
      if let detail = detail.flatMap(ObsWhen.short) {
        Text(detail).font(.subheadline).foregroundStyle(Color.ink2)
      }
    }
  }

  private struct Search: ViewModifier {
    let on: Bool
    let title: String
    @Binding var query: String

    func body(content: Content) -> some View {
      if on {
        content.searchable(
          text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: "Search \(title.lowercased())")
      } else {
        content
      }
    }
  }
}
