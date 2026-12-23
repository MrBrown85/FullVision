import SwiftUI
import TeacherKit

/// A chip for each filter that is on: a press takes it off. They have the room their line leaves, and one that doesn't
/// fit is left off whole, with those after it.
struct FilterChips: View {
  let model: GradebookModel

  var body: some View {
    ZStack(alignment: .leading) {
      // Asks for the room of one, so the toolbar takes another line before it shows none.
      if let first = model.chips.first { chip(first).hidden().frame(minWidth: 0) }
      ViewThatFits(in: .horizontal) {
        ForEach((0...model.chips.count).reversed(), id: \.self) { count in
          HStack(spacing: 6) { ForEach(model.chips.prefix(count), id: \.key, content: chip) }
        }
      }
      .frame(minWidth: 0, idealWidth: 0, maxWidth: .infinity, alignment: .leading)
    }
  }

  private func chip(_ chip: Rules.Chip) -> some View {
    let isStudents = chip.key == "students"
    let does = isStudents ? Rules.GradebookLabels.showAllStudents : Rules.GradebookLabels.removeFilter
    return Button {
      model.remove(chip)
    } label: {
      HStack(spacing: 6) {
        Text(chip.text).lineLimit(1).fixedSize()
        Image(systemName: "xmark").imageScale(.small)
      }
      .font(.system(size: Look.textXs, weight: .semibold))
      .foregroundStyle(Look.link)
      .padding(.horizontal, Look.space2)
      .frame(height: 24)
      .background(Look.active.opacity(0.1), in: .rect(cornerRadius: 8))
    }
    .buttonStyle(.plain)
    .help(does)
    .accessibilityLabel(isStudents ? does : "\(does): \(chip.text)")
  }
}
