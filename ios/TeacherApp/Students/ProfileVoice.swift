import FullVisionKit
import SwiftUI

/// The student's own words: a private note behind a tap, their goal, About Me.
struct ProfileVoice: View {
  let profile: StudentProfile

  var body: some View {
    if !profile.note.isEmpty {
      DisclosureCard(title: "A Private Note From \(profile.first)") { Words(text: profile.note) }
    }
    if !profile.goal.isEmpty {
      VoiceCard(title: "\(profile.first)’s Goal", when: profile.goalWhen, items: profile.goal)
    }
    if !profile.about.isEmpty { VoiceCard(title: "About Me", when: profile.aboutWhen, items: profile.about) }
  }
}

/// A card of questions and the student's answers.
struct VoiceCard: View {
  let title: String, when: String
  let items: [StudentProfile.Said]

  var body: some View {
    Card {
      Pair {
        CardTitle(title)
      } trailing: {
        if !when.isEmpty { Text(when).font(.subheadline).foregroundStyle(Color.ink2) }
      }
      VStack(alignment: .leading, spacing: 10) {
        ForEach(items) { item in
          if !item.label.isEmpty { Text(item.label).font(.subheadline.weight(.semibold)).foregroundStyle(Color.ink2) }
          if item.chip == true {
            Chip(text: item.text)
          } else if !item.text.isEmpty {
            Words(text: item.text)
          }
        }
      }
    }
  }
}

/// Each reflection the student answered, each opening in place, and the ones still waiting.
struct ReflectionsCard: View {
  let reflections: StudentProfile.Reflection

  var body: some View {
    if reflections.answered.isEmpty && reflections.notAnswered.isEmpty {
      Card { NotAnswered(title: "Reflections", words: "None Answered") }
    } else if reflections.answered.isEmpty {
      DisclosureCard(title: "Reflections · None Answered") {
        ForEach(reflections.notAnswered, id: \.self) { NotAnswered(title: $0) }
      }
    } else {
      Card(padding: 0) {
        CardTitle("Reflections").padding([.horizontal, .top], 16)
        ForEach(reflections.answered) { row in
          DisclosureGroup {
            VStack(alignment: .leading, spacing: 10) {
              ForEach(row.qa) { qa in
                Text(qa.label).font(.subheadline.weight(.semibold)).foregroundStyle(Color.ink2)
                Words(text: qa.text)
              }
            }
            .padding(.top, 8)
          } label: {
            Pair {
              Text(row.title).foregroundStyle(Color.ink)
            } trailing: {
              Text(row.when).font(.subheadline).foregroundStyle(Color.ink2)
            }
            .frame(minHeight: 44)
          }
          .padding(.horizontal, 16).padding(.vertical, 4)
        }
        ForEach(reflections.notAnswered, id: \.self) { NotAnswered(title: $0).padding(.horizontal, 16) }
      }
    }
  }
}

private struct NotAnswered: View {
  let title: String
  var words = "Not Answered"

  var body: some View {
    HStack {
      Text(title).foregroundStyle(Color.ink)
      Spacer()
      Text(words).font(.subheadline).foregroundStyle(LevelLook(2).text)
    }
    .frame(minHeight: 44)
    .accessibilityElement(children: .combine)
  }
}
