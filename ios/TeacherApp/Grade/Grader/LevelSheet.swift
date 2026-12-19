import FullVisionKit
import SwiftUI

/// A level held: what it looks like, what Proficient means, and the next step (teacher-mobile/level-sheet.ts).
struct LevelSheet: View {
  private struct Words: Decodable, Sendable {
    let title: String
    let level: String
    let tone: Int
    let text: String
    let means: [String]
    let next: String
  }
  let tag: String
  let level: Int
  @Environment(Teacher.self) private var teacher
  @Environment(\.dismiss) private var dismiss
  @State private var words: Words?

  var body: some View {
    NavigationStack {
      ScrollView {
        if let words {
          VStack(alignment: .leading, spacing: 16) {
            Text(words.title).font(.title2.bold())
            Text(words.level).font(.headline).foregroundStyle(LevelLook(words.tone).text)
            if !words.text.isEmpty { Text(words.text) }
            if !words.means.isEmpty {
              VStack(alignment: .leading, spacing: 8) {
                Text("Proficient Means").font(.headline)
                ForEach(words.means, id: \.self) { Text("• " + $0) }
              }
            }
            if !words.next.isEmpty {
              VStack(alignment: .leading, spacing: 8) {
                Text("Next Step").font(.headline)
                Text(words.next)
              }
            }
          }
          .frame(maxWidth: .infinity, alignment: .leading)
          .padding(20)
        } else {
          ProgressView().padding(40)
        }
      }
      .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
    }
    .presentationDetents([.medium, .large])
    .task { words = await teacher.grade("levelSheet", tag, level) }
  }
}
