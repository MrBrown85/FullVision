import FullVisionKit
import SwiftUI
import TeacherKit

/// A level held: what it looks like, what Proficient means, and the next step (teacher-mobile/level-sheet.ts).
struct LevelSheet: View {
  let competency: Door.RowId
  let level: Rules.PhoneLevel
  @Environment(Teacher.self) private var teacher
  @Environment(\.dismiss) private var dismiss
  @State private var words: Door.LevelExplained?

  var body: some View {
    NavigationStack {
      ScrollView {
        if let words {
          VStack(alignment: .leading, spacing: 16) {
            Text(words.title).font(.title2.bold())
            Text("\(Int(level.level)) · \(level.spoken)").font(.headline)
              .foregroundStyle(LevelLook(level.level).text)
            if !words.words.isEmpty { Text(words.words) }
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
    .halfSheet()
    .task {
      guard let openClass = teacher.openClass else { return }
      let tag = Door.LinkedTagId(rawValue: competency.rawValue)
      words = (try? await teacher.door.findLevelMeaning(openClass, tagId: tag, level: level.level)) ?? nil
    }
  }
}
