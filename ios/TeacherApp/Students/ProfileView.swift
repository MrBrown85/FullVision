import FullVisionKit
import SwiftUI
import TeacherKit

/// A student's Profile (teacher-mobile/student-detail.ts): who they are with + Observe, the student's own words, what the
/// teacher has noticed, then All Work and Competencies.
struct ProfileView: View {
  @Environment(Teacher.self) private var teacher
  let student: Door.StudentId
  let model: StudentsModel
  let open: (Stop) -> Void
  @State private var profile: Profile?
  @State private var concerns = false

  var body: some View {
    Screen {
      if let profile {
        Who(profile: profile.student, count: Int(profile.seen.concerns), concerns: { concerns = true })
        ProfileVoice(profile: profile.student)
        ProfileObservations(profile: profile, model: model)
        if let reflections = profile.student.reflections { ReflectionsCard(reflections: reflections) }
        DisclosureCard(title: "All Work") { WorkRows(profile: profile.student, open: open) }
        DisclosureCard(title: "Competencies") { CompetencyList(folders: profile.student.folders) }
      } else {
        ProgressView().frame(maxWidth: .infinity).padding(.top, 48)
      }
    }
    .navigationTitle(profile?.student.name ?? "")
    .navigationBarTitleDisplayMode(.inline)
    .task(id: teacher.version) {
      profile = await model.profile(teacher, student)
      if !Task.isCancelled { await model.look(teacher) }
    }
    .onChange(of: model.uncovered) { Task { profile = await model.profile(teacher, student) } }
    .onDisappear { model.uncovered = [] }
    .sheet(isPresented: $concerns) {
      if let profile { ConcernsSheet(seen: profile.seen, model: model) }
    }
    .safeAreaInset(edge: .bottom) {
      if model.undo.deleted != nil {
        UndoBar(words: "Observation Deleted") { Task { await model.undo.undo(teacher) } }
      }
    }
  }
}

/// The name, how to say it, pronouns, what the teacher should know at a glance, and + Observe.
private struct Who: View {
  let profile: Rules.PhoneProfile
  /// Of the open concerns.
  let count: Int
  let concerns: () -> Void

  var body: some View {
    Card {
      VStack(alignment: .leading, spacing: 12) {
        HStack(spacing: 12) {
          Avatar(id: profile.id.rawValue, initials: profile.initials, size: 56)
          VStack(alignment: .leading, spacing: 2) {
            Text(profile.name).font(.title.bold()).foregroundStyle(Color.ink)
            line
          }
        }
        Flow {
          ForEach(profile.designations, id: \.self) { Chip(text: $0) }
          DesignationBadges(badges: profile.badges)
          if profile.flagged { Chip(text: "Flagged", alert: true) }
          if count > 0 {
            Button {
              concerns()
            } label: {
              Chip(text: "\(count) Open \(count == 1 ? "Concern" : "Concerns") ›", alert: true)
            }
            .buttonStyle(.plain).frame(minHeight: 44)
          }
          ForEach(profile.languages, id: \.self) { Chip(text: $0) }
          if !profile.learnsBest.isEmpty { Chip(text: profile.learnsBest) }
        }
        Button("+ Observe") {
          UserDefaults.standard.set(profile.id.rawValue, forKey: "td-observe-for")
          UserDefaults.standard.set("observe", forKey: "td-mobile-tab")
        }
        .buttonStyle(.bordered).tint(.paleButton).controlSize(.large).frame(minHeight: 44)
      }
    }
  }

  /// "SEE-see · she/her": a syllable written in capitals is the stressed one, bold.
  @ViewBuilder private var line: some View {
    if !profile.sayName.isEmpty || !profile.pronouns.isEmpty {
      Text(
        stressed(profile.sayName) + AttributedString(profile.sayName.isEmpty || profile.pronouns.isEmpty ? "" : " · ")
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
