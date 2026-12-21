import FullVisionKit
import StudentAPI
import SwiftUI

/// Reflect on Feedback, opened under Your Feedback on returned work (s/reflect.ts): the steps, then Reflection Submitted or
/// Question Submitted, then Your Teacher Answered.
struct ReflectFeedbackView: View {
  let piece: Piece
  @Environment(Session.self) private var session
  @State private var model: Reflecting?

  var body: some View {
    Screen {
      if let model {
        switch model.step {
        case .form: ReflectForm(model: model, piece: piece)
        case .sent: ReflectionSentView(model: model, course: session.page?.name ?? "")
        case .answer: AnswerView(model: model, title: piece.title)
        }
      }
    }
    .navigationTitle("Reflect on Feedback")
    .navigationBarTitleDisplayMode(.inline)
    .onAppear { if model == nil { model = session.reflecting(piece.id) } }
    .sensoryFeedback(.success, trigger: model?.step) { _, step in step == .sent }
  }
}

/// Does the Feedback Make Sense? and what follows from it.
private struct ReflectForm: View {
  @Bindable var model: Reflecting
  let piece: Piece

  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      Text(piece.title).font(.title.bold()).accessibilityAddTraits(.isHeader)
      Text("Only your teacher sees this.").font(.subheadline).foregroundStyle(Color.ink2)
    }
    if !piece.result.comment.isEmpty {
      VStack(alignment: .leading, spacing: 6) {
        Text("Your Teacher Said").font(.subheadline.weight(.semibold))
        Said(text: piece.result.comment)
      }
    }
    Card {
      StepTitle(number: 1, text: "Does the Feedback Make Sense?", done: model.sense == .yes)
      Choices(chosen: $model.sense, no: "Not Sure")
      if model.sense == .notSure {
        Text("That’s okay. Ask your teacher about the part that doesn’t make sense.").padding(.top, 14)
        Box(model: model, box: .question, label: "Your Question for Your Teacher")
      }
    }
    if model.sense == .yes {
      Card {
        StepTitle(number: 2, text: "What Will You Do Next Time?")
        Box(model: model, box: .plan, label: "What will you do next time?")
      }
      Card {
        StepTitle(number: 3, text: "What Went Well?", aside: "Optional")
        Box(model: model, box: .went, label: "What went well?")
      }
    }
    if let sense = model.sense {
      if !model.message.isEmpty { Message(text: model.message) }
      BigButton(
        sense == .yes ? "Submit Reflection" : "Submit Question", systemImage: "paperplane", prominent: true,
        busy: model.busy
      ) { Task { await model.send() } }
      .disabled(!model.ready)
    }
  }
}

/// Reflection Submitted, or Question Submitted.
private struct ReflectionSentView: View {
  let model: Reflecting
  let course: String
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    let kept = model.kept
    let plan = kept?.makes_sense == "yes"
    VStack(spacing: 8) {
      Image(systemName: "checkmark.circle.fill").font(.system(size: 56)).foregroundStyle(.green)
        .accessibilityHidden(true)
      Text(plan ? "Reflection Submitted" : "Question Submitted").font(.title.bold()).accessibilityAddTraits(.isHeader)
      Text(plan ? "Your teacher will read it." : "Your teacher will answer it here.").foregroundStyle(Color.ink2)
    }
    .frame(maxWidth: .infinity)
    .padding(.top, 24)
    Card {
      CardTitle(plan ? "Your Plan" : "You Asked")
      Text((plan ? kept?.plan : kept?.question) ?? "")
      if plan {
        Text("It’ll show on your next \(course.isEmpty ? "class" : course) assignment.")
          .font(.subheadline).foregroundStyle(Color.ink2).padding(.top, 10)
      }
    }
    BigButton("Done", systemImage: "checkmark", prominent: true) { dismiss() }
  }
}

/// Your Teacher Answered: what was sent and the answers, then Does It Make Sense Now?
private struct AnswerView: View {
  @Bindable var model: Reflecting
  let title: String

  var body: some View {
    let kept = model.kept
    let asked = kept?.makes_sense == "not_sure"
    VStack(alignment: .leading, spacing: 2) {
      Text("Teacher Response").font(.title.bold()).accessibilityAddTraits(.isHeader)
      Text(title).font(.subheadline).foregroundStyle(Color.ink2)
    }
    VStack(spacing: 10) {
      Bubble(who: asked ? "You Asked" : "Your Plan", when: kept?.sent_at, words: asked ? kept?.question : kept?.plan)
      Bubble(who: "Your Teacher", when: kept?.answered_at, words: kept?.answer, theirs: true)
      Bubble(who: "You Asked", when: nil, words: kept?.follow_up)
      Bubble(who: "Your Teacher", when: kept?.follow_up_answered_at, words: kept?.follow_up_answer, theirs: true)
    }
    if asked, kept?.answer != nil { MakesSenseNow(model: model) }
    if !model.message.isEmpty { Message(text: model.message) }
  }
}

private struct MakesSenseNow: View {
  @Bindable var model: Reflecting

  var body: some View {
    let now = model.kept?.sense_now
    let chosen: Binding<Reflecting.Sense?> = Binding(
      get: { now == "yes" ? .yes : now == "not_sure" || model.asking ? .notSure : nil },
      set: { sense in
        if sense == .yes { Task { await model.reply(.yes) } } else { model.asking = true }
      })
    Card {
      CardTitle("Does It Make Sense Now?")
      // Once answered the choice stays in its colour, and no longer changes.
      Choices(chosen: chosen, no: "Still Not Sure", locked: now != nil || model.busy)
      if now == "yes" {
        Text("Your teacher will see that it makes sense now.").padding(.top, 14)
      } else if now == nil, model.asking {
        Box(model: model, box: .follow, label: "Your Question for Your Teacher", starters: false, focus: true)
      } else if model.kept?.follow_up != nil, model.kept?.follow_up_answer == nil {
        Text("Your teacher will answer it here.").padding(.top, 14)
      }
    }
    if now == nil, model.asking {
      BigButton("Submit Question", systemImage: "paperplane", prominent: true, busy: model.busy) {
        Task { await model.reply(.notSure) }
      }
      .disabled(!model.ready)
    }
  }
}

/// A step's number, or a green check once it is answered.
private struct StepTitle: View {
  let number: Int, text: String
  var aside = ""
  var done = false

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: 10) {
      Image(systemName: done ? "checkmark.circle.fill" : "\(number).circle.fill")
        .foregroundStyle(done ? Color.green : Color.action)
        .contentTransition(.symbolEffect(.replace))
        .accessibilityHidden(true)
      Text(text).font(.title3.bold())
      if !aside.isEmpty { Text(aside).font(.subheadline).foregroundStyle(Color.ink2) }
    }
    .padding(.bottom, 12)
    .accessibilityElement(children: .combine)
    .accessibilityAddTraits(.isHeader)
  }
}

/// Yes, or Not Sure: Yes green and Not Sure amber once chosen, as the boards have them.
private struct Choices: View {
  @Binding var chosen: Reflecting.Sense?
  let no: String
  var locked = false

  var body: some View {
    // Side by side and the same height, each word wrapping inside its own button at large text sizes.
    HStack(spacing: 10) {
      choice("Yes", .yes, tint: Color(hex: 0x2E7D32))
      choice(no, .notSure, tint: Color(hex: 0xC07A00))
    }
    .fixedSize(horizontal: false, vertical: true)
    .allowsHitTesting(!locked)
  }

  private func choice(_ title: String, _ sense: Reflecting.Sense, tint: Color) -> some View {
    let isOn = chosen == sense
    return Button {
      chosen = sense
    } label: {
      Label(title, systemImage: isOn ? "checkmark.circle.fill" : "circle")
        .fontWeight(.semibold)
        .multilineTextAlignment(.center)
        .frame(maxWidth: .infinity, minHeight: 28, maxHeight: .infinity)
    }
    .buttonStyle(.bordered)
    .controlSize(.large)
    .tint(isOn ? tint : Color.action)
    .opacity(locked && !isOn ? 0.5 : 1)
    .accessibilityAddTraits(isOn ? .isSelected : [])
    .accessibilityRemoveTraits(locked ? .isButton : [])
    .sensoryFeedback(.selection, trigger: isOn)
  }
}

/// A box for the student's words, with its sentence starters above it.
private struct Box: View {
  let model: Reflecting
  let box: Reflecting.Box
  let label: String
  var starters = true
  /// Typing goes into it as soon as it shows.
  var focus = false
  @FocusState private var focused: Bool

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      if !starters { Text(label).font(.subheadline.weight(.semibold)) }
      if starters, let list = Reflecting.starters[box] {
        ScrollView(.horizontal, showsIndicators: false) {
          HStack(spacing: 8) {
            ForEach(list, id: \.self) { starter in
              Button(Reflecting.label(starter)) {
                model.start(box, with: starter)
                // After the tap has finished with the button, or the box does not take the cursor.
                Task { focused = true }
              }
              .buttonStyle(.bordered).controlSize(.small).buttonBorderShape(.roundedRectangle(radius: 8))
              .accessibilityHint("Starts your answer with these words.")
            }
          }
        }
      }
      Fitting(most: Reflecting.limit, text: Binding(get: { model.text(box) }, set: { model.set(box, $0) })) {
        TextEditor(text: $0).focused($focused)
      }
      .frame(minHeight: 96)
      .scrollContentBackground(.hidden)
      .modifier(Field())
      .accessibilityLabel(label)
    }
    .padding(.top, 14)
    .onAppear { if focus { focused = true } }
  }
}

/// One line of the talk with the teacher: the student's on the right, the teacher's on the left.
private struct Bubble: View {
  let who: String
  let when: String?
  let words: String?
  var theirs = false

  var body: some View {
    if let words, !words.isEmpty {
      let day = Day.moment(when).map { Day($0).short }
      VStack(alignment: .leading, spacing: 4) {
        Text([who, day].compactMap { $0 }.joined(separator: ", ")).font(.footnote.weight(.semibold))
          .foregroundStyle(Color.ink2)
        Text(words)
      }
      .padding(.horizontal, 14)
      .padding(.vertical, 10)
      .background(theirs ? Color.said : .white, in: .rect(cornerRadius: 16))
      .frame(maxWidth: .infinity, alignment: theirs ? .leading : .trailing)
      .padding(theirs ? .trailing : .leading, 40)
      .accessibilityElement(children: .combine)
    }
  }
}

/// Your Plan From Last Time, on the next piece to do: the student's own words from a reflection (shared/student-view.ts).
struct PlanFromLastTime: View {
  let plan: Plan

  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      Label("Your Plan From Last Time", systemImage: "arrow.uturn.forward.circle.fill")
        .font(.subheadline.weight(.semibold)).foregroundStyle(LevelLook(2).text)
      Text(plan.text)
      if !plan.from.isEmpty {
        Text("From your reflection on " + plan.from).font(.footnote).foregroundStyle(Color.ink2)
      }
    }
    .padding(14)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(LevelLook(2).tint, in: .rect(cornerRadius: 12))
    .accessibilityElement(children: .combine)
  }
}
