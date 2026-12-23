import FullVisionKit
import SwiftUI

/// A student's Profile (teacher-mobile/student-detail.ts): who they are with + Observe, the student's own words, what the
/// teacher has noticed, then All Work and Competencies.
struct ProfileView: View {
  @Environment(Teacher.self) private var teacher
  let student: String
  let model: StudentsModel
  let open: (Stop) -> Void
  @State private var profile: StudentProfile?
  @State private var concerns = false
  @State private var undo: String?

  var body: some View {
    Screen {
      if let profile {
        Who(profile: profile, concerns: { concerns = true })
        ProfileVoice(profile: profile)
        ProfileObservations(profile: profile, model: model, undo: $undo)
        if let reflections = profile.reflections { ReflectionsCard(reflections: reflections) }
        DisclosureCard(title: "All Work") { WorkRows(profile: profile, open: open) }
        DisclosureCard(title: "Competencies") { CompetencyList(groups: profile.competencies) }
      } else {
        ProgressView().frame(maxWidth: .infinity).padding(.top, 48)
      }
    }
    .navigationTitle(profile?.name ?? "")
    .navigationBarTitleDisplayMode(.inline)
    .task(id: Reading(version: teacher.version, hidden: model.hidden)) {
      profile = await model.profile(teacher, student)
    }
    .sheet(isPresented: $concerns) {
      if let profile { ConcernsSheet(profile: profile, model: model) }
    }
    .safeAreaInset(edge: .bottom) {
      if let undo { UndoBar(words: "Observation Deleted") { model.undoDelete(teacher, id: undo) } }
    }
    .onChange(of: model.hidden) { _, hidden in if let id = undo, !hidden.contains(id) { undo = nil } }
  }

  private struct Reading: Equatable {
    let version: Int, hidden: [String]
  }
}

/// The name, how to say it, pronouns, what the teacher should know at a glance, and + Observe.
private struct Who: View {
  let profile: StudentProfile
  let concerns: () -> Void

  var body: some View {
    Card {
      VStack(alignment: .leading, spacing: 12) {
        HStack(spacing: 12) {
          Avatar(id: profile.id, initials: profile.initials, size: 56)
          VStack(alignment: .leading, spacing: 2) {
            Text(profile.name).font(.title.bold()).foregroundStyle(Color.ink)
            line
          }
        }
        Flow {
          ForEach(profile.designations, id: \.self) { Chip(text: $0) }
          DesignationBadges(badges: profile.badges)
          if profile.flagged { Chip(text: "Flagged", alert: true) }
          if profile.concerns > 0 {
            Button {
              concerns()
            } label: {
              Chip(text: "\(profile.concerns) Open \(profile.concerns == 1 ? "Concern" : "Concerns") ›", alert: true)
            }
            .buttonStyle(.plain).frame(minHeight: 44)
          }
          ForEach(profile.languages, id: \.self) { Chip(text: $0) }
          if !profile.learnsBest.isEmpty { Chip(text: profile.learnsBest) }
        }
        Button("+ Observe") {
          UserDefaults.standard.set(profile.id, forKey: "td-observe-for")
          UserDefaults.standard.set("observe", forKey: "td-mobile-tab")
        }
        .buttonStyle(.bordered).tint(.paleButton).controlSize(.large).frame(minHeight: 44)
      }
    }
  }

  /// "SEE-see · she/her": a syllable written in capitals is the stressed one, bold.
  @ViewBuilder private var line: some View {
    if !profile.say.isEmpty || !profile.pronouns.isEmpty {
      Text(
        stressed(profile.say) + AttributedString(profile.say.isEmpty || profile.pronouns.isEmpty ? "" : " · ")
          + AttributedString(profile.pronouns)
      )
      .foregroundStyle(Color.ink2)
    }
  }

  private func stressed(_ text: String) -> AttributedString {
    var out = AttributedString()
    var word = ""
    func flush(_ separator: String = "") {
      var part = AttributedString(word)
      if word.count > 1 && word.contains(where: \.isUppercase) && word == word.uppercased() {
        part.inlinePresentationIntent = .stronglyEmphasized
      }
      out += part + AttributedString(separator)
      word = ""
    }
    for letter in text {
      if letter == "-" || letter.isWhitespace { flush(String(letter)) } else { word.append(letter) }
    }
    flush()
    return out
  }
}

struct Chip: View {
  let text: String
  var alert = false

  var body: some View {
    Text(text).font(.subheadline).foregroundStyle(alert ? Color.missing : Color.ink)
      .padding(.horizontal, 10).padding(.vertical, 4)
      .background(alert ? LevelLook(1).tint : Color.said, in: .capsule)
  }
}

/// A card that opens in place, as the phone's rows do.
struct DisclosureCard<Content: View>: View {
  let title: String
  @ViewBuilder var content: Content

  var body: some View {
    Card(padding: 0) {
      DisclosureGroup {
        content.padding(.top, 8)
      } label: {
        Text(title).font(.headline).foregroundStyle(Color.ink).frame(minHeight: 44, alignment: .leading)
      }
      .padding(.horizontal, 16).padding(.vertical, 4)
    }
  }
}

/// A short line at the foot with one tap to take back what was just done.
struct UndoBar: View {
  let words: String
  let undo: () -> Void

  var body: some View {
    HStack {
      Text(words).foregroundStyle(.white)
      Spacer()
      Button("Undo", action: undo).bold().tint(.white).frame(minHeight: 44)
    }
    .padding(.horizontal, 16).padding(.vertical, 4)
    .background(Color.ink, in: .rect(cornerRadius: 12))
    .padding(.horizontal, 16).padding(.bottom, 8)
    .transition(.move(edge: .bottom).combined(with: .opacity))
  }
}
