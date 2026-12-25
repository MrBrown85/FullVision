import SwiftUI
import TeacherKit

private typealias Labels = Rules.StudentLabels

/// Who the student is, in their own words, and what they are working toward (features/student/web/Profile.tsx).
struct ProfilePart: View {
  let tab: Rules.ProfileTab
  let model: StudentModel
  /// Whether what the student sent has come.
  let sent: Door.SentLoads
  @Environment(\.isNarrowPage) private var isNarrow

  var body: some View {
    let profile = tab.profile
    let hasAnswers = sent.answers == .here
    let pair =
      isNarrow
      ? AnyLayout(VStackLayout(alignment: .leading, spacing: Look.space6))
      : AnyLayout(HStackLayout(alignment: .top, spacing: Look.space6))
    let top =
      isNarrow
      ? AnyLayout(VStackLayout(alignment: .leading, spacing: Look.space4))
      : AnyLayout(WeightedRow(weights: [1.4, 1], gap: Look.space4, least: [420, 320]))
    VStack(alignment: .leading, spacing: Look.space6) {
      top {
        who(profile.who)
        PrivateNotePart(note: profile.note, isKnown: hasAnswers, model: model)
          .frame(maxHeight: isNarrow ? nil : .infinity)
      }
      .fixedSize(horizontal: false, vertical: true)
      // A question that waits for an answer comes first.
      if let said = tab.said, said.isWaiting { FeedbackSaidPart(said: said, model: model) }
      pair {
        words(profile.words).frame(maxWidth: .infinity, alignment: .topLeading)
        GoalsPart(goals: tab.goals, model: model).frame(maxWidth: .infinity, alignment: .topLeading)
      }
      SeesLearningPart(sees: tab.sees, model: model)
      CoreSelfPart(core: tab.core, model: model)
      learns(profile)
      if let said = tab.said, !said.isWaiting { FeedbackSaidPart(said: said, model: model) }
      ReflectionsPart(
        reflections: profile.reflections, reflected: Int(tab.goals.reflected), isKnown: hasAnswers, model: model)
      PartFoot(
        words: "\(model.name)’s own words and your private note never appear on the Overview or in Full Screen.")
    }
  }

  private func who(_ who: Rules.Who) -> some View {
    HStack(spacing: Look.space5) {
      if let student = model.student { StudentPicture(student: student, isLarge: true) }
      VStack(alignment: .leading, spacing: 2) {
        PartTitle(who.name, size: Look.text2xl).foregroundStyle(Look.text)
        Text(who.about)
        if !who.sayName.isEmpty {
          let name = who.sayName.reduce(Text("")) { all, part in
            Text("\(all)\(part.isLoud ? Text(part.text).bold() : Text(part.text))")
          }
          Text("\(Labels.sayIt) \(name)")
        }
        if !who.answered.isEmpty { Text(who.answered) }
      }
      .fixedSize(horizontal: false, vertical: true)
      Spacer(minLength: 0)
    }
    .foregroundStyle(Look.text2)
    .padding(Look.space5)
    .frame(maxWidth: .infinity, maxHeight: isNarrow ? nil : .infinity)
    .boxed()
  }

  @ViewBuilder private func words(_ words: Rules.InWords) -> some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      PartTitle("In \(model.name)’s Words", level: .h3)
      Group {
        if words.state == .off {
          HStack(spacing: Look.space1) {
            Text(Labels.aboutOff)
            GoButton(Labels.settingsReflect) { model.openSettings("questionnaires") }
          }
        }
        if words.state == .waiting { Text("\(model.name) hasn’t answered About Me yet.") }
        if !words.day.isEmpty { Text("From the About Me questionnaire, \(words.day).") }
        if words.state == .blank { Text(Labels.noAnswers) }
      }
      .foregroundStyle(Look.text2)
      ForEach(words.answers.indices, id: \.self) {
        AnswerShown(question: words.answers[$0].question, answer: words.answers[$0].answer)
      }
    }
  }

  private func learns(_ profile: Rules.Profile) -> some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      PartTitle("How \(model.name) Learns", level: .h3)
      HStack(spacing: Look.space1) {
        Text(profile.learnsFrom).foregroundStyle(Look.text2)
        GoButton(Labels.seeObservations) { model.choose(.evidence) }
      }
      ForEach(profile.learns, id: \.name) { group in
        VStack(alignment: .leading, spacing: Look.space2) {
          PartTitle(group.name, size: Look.textSm, level: .h4).foregroundStyle(Look.text2)
          Wrapping(across: Look.space2, down: Look.space2) {
            ForEach(group.tags, id: \.name) { tag in
              Text("\(tag.name) \(Text(tag.times).bold())")
                .font(.system(size: Look.textSm))
                .foregroundStyle(tag.isSeen ? Look.text : Look.noticeText)
                .padding(.horizontal, Look.space3)
                .padding(.vertical, 6)
                .background(tag.isSeen ? Look.bg : Look.noticeBg, in: .rect(cornerRadius: Look.radiusXs))
            }
          }
        }
      }
    }
  }
}

/// What the student wrote to the teacher. It waits for Show: they may be looking at the screen together.
private struct PrivateNotePart: View {
  let note: Rules.NoteToYou
  let isKnown: Bool
  let model: StudentModel

  var body: some View {
    // Covered from the moment Hide is pressed, whatever the last answer held.
    let isCovered = note.isCovered || !model.visit.isNoteShown
    VStack(alignment: .leading, spacing: Look.space1) {
      Label(Labels.privateNote, systemImage: "lock")
        .font(.system(size: Look.textSm, weight: .bold))
        .accessibilityAddTraits(.isHeader)
        .accessibilityHeading(.h3)
      if note.has {
        let does = isCovered ? Shared.show : Shared.hide
        HStack(alignment: .firstTextBaseline, spacing: Look.space2) {
          Text(isCovered ? Shared.hidden : note.text)
            .font(.system(size: Look.textLg))
            .lineSpacing(4)
            .foregroundStyle(isCovered ? Look.text3 : Look.text)
            .fixedSize(horizontal: false, vertical: true)
          GoButton(does) { model.visit.isNoteShown.toggle() }
            .font(.system(size: Look.textSm))
            .accessibilityLabel("\(does) Note About \(model.name)")
        }
      } else if isKnown {
        Text("\(model.name) hasn’t left you a note. A note comes from the About Me questionnaire.")
          .fixedSize(horizontal: false, vertical: true)
      }
    }
    .foregroundStyle(Look.text2)
    .padding(.horizontal, Look.space5)
    .padding(.vertical, Look.space4)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .overlay {
      RoundedRectangle(cornerRadius: Look.radius)
        .strokeBorder(Look.border2, style: StrokeStyle(lineWidth: 1, dash: [4]))
    }
  }
}
