import FullVisionKit
import StudentAPI
import SwiftUI

/// The Whole Rubric, from See the Rubric on work not back yet: every criterion with what each level asks, highest
/// first. A Single-Point Rubric has only its goal (s/rubric-whole.ts).
struct WholeRubricView: View {
  let piece: Piece

  var body: some View {
    Screen {
      VStack(alignment: .leading, spacing: 2) {
        Text(piece.title).font(.title.bold()).accessibilityAddTraits(.isHeader)
        Text("How it will be graded.").font(.subheadline).foregroundStyle(Color.ink2)
      }
      if let rubric = piece.result.rubric {
        ForEach(rubric.rows, id: \.id) { row in
          let single = rubric.style == "single_point"
          let levels = (row.whole ?? []).reversed().filter {
            single ? $0.level == 3 : !$0.descriptor.isEmpty || !$0.checks.isEmpty
          }
          Card(padding: 8) {
            Text(row.name).font(.headline).accessibilityAddTraits(.isHeader).padding(8)
            ForEach(levels, id: \.level) { level in
              VStack(alignment: .leading, spacing: 4) {
                Text(single ? "The Goal" : level.name).font(.subheadline.bold())
                  .foregroundStyle(LevelLook(level.level).text)
                LevelWords(level: RubricLevel(level))
              }
              .padding(.horizontal, 8)
              .padding(.vertical, 12)
              .frame(maxWidth: .infinity, alignment: .leading)
              .accessibilityElement(children: .combine)
            }
          }
        }
      }
    }
    .navigationTitle("The Whole Rubric")
    .navigationBarTitleDisplayMode(.inline)
  }
}
