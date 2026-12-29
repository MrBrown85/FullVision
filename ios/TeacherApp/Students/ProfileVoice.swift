import FullVisionKit
import SwiftUI
import TeacherKit

/// The student's own words: a private note behind a tap, their goal, About Me.
struct ProfileVoice: View {
  let profile: Rules.PhoneProfile

  var body: some View {
    if !profile.note.isEmpty {
      DisclosureCard(title: "A Private Note From \(profile.shortName)") { Words(text: profile.note) }
    }
    if !profile.goal.said.isEmpty { VoiceCard(title: "\(profile.shortName)’s Goal", card: profile.goal) }
    if !profile.about.said.isEmpty { VoiceCard(title: "About Me", card: profile.about) }
  }
}

/// A card of questions and the student's answers.
struct VoiceCard: View {
  let title: String
  let card: Rules.PhoneSaidCard

  var body: some View {
    Card {
      Pair {
        CardTitle(title)
      } trailing: {
        if !card.day.isEmpty { Text(card.day).font(.subheadline).foregroundStyle(Color.ink2) }
      }
      VStack(alignment: .leading, spacing: 10) {
        ForEach(card.said, id: \.self) { item in
          if !item.label.isEmpty { Text(item.label).font(.subheadline.weight(.semibold)).foregroundStyle(Color.ink2) }
          if item.isChip {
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
  let reflections: Rules.PhoneReflections

  var body: some View {
    if reflections.answered.isEmpty && reflections.waiting.isEmpty {
      Card { NotAnswered(title: "Reflections", words: "None Answered") }
    } else if reflections.answered.isEmpty {
      DisclosureCard(title: "Reflections · None Answered") {
        ForEach(reflections.waiting, id: \.self) { NotAnswered(title: $0) }
      }
    } else {
      Card(padding: 0) {
        CardTitle("Reflections").padding([.horizontal, .top], 16)
        ForEach(reflections.answered) { row in
          DisclosureGroup {
            VStack(alignment: .leading, spacing: 10) {
              ForEach(row.said, id: \.self) { said in
                Text(said.label).font(.subheadline.weight(.semibold)).foregroundStyle(Color.ink2)
                Words(text: said.text)
              }
            }
            .padding(.top, 8)
          } label: {
            Pair {
              Text(row.title).foregroundStyle(Color.ink)
            } trailing: {
              Text(row.day).font(.subheadline).foregroundStyle(Color.ink2)
            }
            .frame(minHeight: 44)
          }
          .padding(.horizontal, 16).padding(.vertical, 4)
        }
        ForEach(reflections.waiting, id: \.self) { NotAnswered(title: $0).padding(.horizontal, 16) }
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
