import FullVisionKit
import SwiftUI

/// All Students (teacher-mobile/students-list.ts): the class in the order on the cards, with search; a tap brings that
/// student's card to the front.
struct AllStudentsView: View {
  @Environment(\.dismiss) private var dismiss
  let students: [StudentCard]
  let pick: (String) -> Void
  @State private var search = ""

  private var shown: [StudentCard] {
    let words = search.trimmingCharacters(in: .whitespaces).lowercased()
    return words.isEmpty ? students : students.filter { $0.search.contains(words) }
  }

  var body: some View {
    NavigationStack {
      List(shown) { student in
        Button {
          pick(student.id)
        } label: {
          row(student)
        }.buttonStyle(.plain)
      }
      .overlay {
        if shown.isEmpty {
          ContentUnavailableView(
            "No Students Match", systemImage: "magnifyingglass",
            description: Text("No students match “\(search.trimmingCharacters(in: .whitespaces))”."))
        }
      }
      .searchable(text: $search, prompt: "Search Students")
      .navigationTitle("All Students")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar { Button("Done", systemImage: "checkmark") { dismiss() } }
    }
  }

  private func row(_ student: StudentCard) -> some View {
    HStack(spacing: 12) {
      Avatar(id: student.id, initials: student.initials)
      VStack(alignment: .leading, spacing: 2) {
        HStack(spacing: 6) {
          Text(student.name).foregroundStyle(Color.ink)
          DesignationBadges(badges: student.badges)
        }
        subtitle(student)
      }
      Spacer(minLength: 8)
      if student.gradePills.isEmpty {
        LevelPill(text: "—")
      } else {
        ForEach(student.gradePills, id: \.text) { LevelPill(text: $0.text, level: $0.level) }
      }
    }
    .frame(minHeight: 44)
    .contentShape(.rect)
    .accessibilityElement(children: .combine)
  }

  @ViewBuilder private func subtitle(_ student: StudentCard) -> some View {
    if !student.pronouns.isEmpty || student.missing > 0 {
      HStack(spacing: 4) {
        if !student.pronouns.isEmpty { Text(student.pronouns).foregroundStyle(Color.ink2) }
        if !student.pronouns.isEmpty && student.missing > 0 { Text("·").foregroundStyle(Color.ink2) }
        if student.missing > 0 { Text("\(student.missing) missing").foregroundStyle(Color.missing) }
      }
      .font(.subheadline)
    }
  }
}
