import FullVisionKit
import SwiftUI

/// One student's card (teacher-mobile/student-card.ts): the name, the level and its bars, + Observe and Profile, what is
/// still to grade or return, then the five newest pieces with a result and All N Pieces.
struct StudentCardView: View {
  let student: StudentCard
  let model: StudentsModel
  let open: (Stop) -> Void
  /// Room for the top bar, when the cards run up under it.
  var top: CGFloat = 0

  var body: some View {
    Screen {
      Card {
        VStack(alignment: .leading, spacing: 14) {
          Button {
            open(.everyone)
          } label: {
            who
          }.buttonStyle(.plain)
          if let level = student.level { levelLine(level) }
          Beside {
            Button {
              UserDefaults.standard.set(student.id, forKey: "td-observe-for")
              UserDefaults.standard.set("observe", forKey: "td-mobile-tab")
            } label: {
              Text("+ Observe").frame(maxWidth: .infinity, minHeight: 28)
            }
            .buttonStyle(.bordered).tint(.paleButton)
            Button {
              open(.profile(student.id))
            } label: {
              Text("Profile").frame(maxWidth: .infinity, minHeight: 28)
            }
            .buttonStyle(.borderedProminent)
          }
          .fontWeight(.semibold)
          .controlSize(.large)
        }
      }
      if !student.toGrade.isEmpty { ToGradeBox(student: student, open: open) }
      if !student.drafts.isEmpty { ToReturnBox(student: student, model: model) }
      if !student.pieces.isEmpty { work }
    }
    .safeAreaPadding(.top, 12 + top)
    .contentMargins(.bottom, 80, for: .scrollContent)
  }

  private var who: some View {
    HStack(spacing: 12) {
      Beside {
        Avatar(id: student.id, initials: student.initials, size: 44)
        Text(student.name).font(.title2.bold()).foregroundStyle(Color.ink).multilineTextAlignment(.leading)
        DesignationBadges(badges: student.badges)
      }
      Image(systemName: "chevron.up.chevron.down").foregroundStyle(Color.quietMark).accessibilityHidden(true)
    }
    .frame(minHeight: 44)
    .contentShape(.rect)
    .accessibilityElement(children: .combine)
    .accessibilityLabel("\(student.name), All Students")
    .accessibilityAddTraits(.isButton)
  }

  private func levelLine(_ level: StudentCard.Level) -> some View {
    VStack(alignment: .leading, spacing: 8) {
      Text(level.word).font(.largeTitle.bold()).foregroundStyle(LevelLook(level.level).text)
      if level.bars > 0 { LevelBars(bars: level.bars, level: level.level) }
    }
    .accessibilityElement(children: .combine)
  }

  private var work: some View {
    Card(padding: 0) {
      ForEach(student.pieces) { piece in
        Button {
          open(.grade(piece.aid, student.id))
        } label: {
          HStack(spacing: 12) {
            Text(piece.title).foregroundStyle(Color.ink).multilineTextAlignment(.leading)
            Spacer(minLength: 8)
            LevelPill(text: piece.text, level: piece.level)
            Chevron()
          }
          .padding(.horizontal, 16).padding(.vertical, 10).frame(minHeight: 52).contentShape(.rect)
        }
        .buttonStyle(CellPress())
        Divider().padding(.leading, 16)
      }
      if student.pieceCount > student.pieces.count {
        Button {
          open(.profile(student.id))
        } label: {
          HStack {
            Text("All \(student.pieceCount) Pieces").foregroundStyle(Color.action)
            Spacer()
            Chevron()
          }
          .padding(.horizontal, 16).frame(minHeight: 52).contentShape(.rect)
        }
        .buttonStyle(CellPress())
      }
    }
  }
}

/// Where a card sends the teacher.
enum Stop: Hashable {
  case profile(String)
  case grade(String, String)
  case everyone
}

/// Work that came in or is not in, with Grade or Add Work on each piece (teacher-mobile/grade-photos.ts, studentListHtml).
struct ToGradeBox: View {
  let student: StudentCard
  let open: (Stop) -> Void
  @State private var adding: StudentCard.ToGrade?

  var body: some View {
    Card(padding: 0) {
      CardTitle("To Grade").padding(.horizontal, 16).padding(.top, 14)
      ForEach(student.toGrade) { row in
        Beside {
          VStack(alignment: .leading, spacing: 2) {
            Text(row.title).foregroundStyle(Color.ink)
            Text(row.line).font(.subheadline).foregroundStyle(
              row.missing ? Color.missing : row.grade ? Color.handedIn : Color.ink2)
          }
          Spacer(minLength: 8)
          Group {
            if row.grade {
              Button("Grade") { open(.grade(row.aid, student.id)) }.buttonStyle(.borderedProminent)
            } else {
              Button("Add Work", systemImage: "camera") { adding = row }.buttonStyle(.bordered).tint(.paleButton)
            }
          }
          .modifier(RowAction())
        }
        .padding(.horizontal, 16).padding(.vertical, 8).frame(minHeight: 56)
        .accessibilityElement(children: .contain)
      }
    }
    .sheet(item: $adding) { row in AddWorkView(assessment: row.aid, student: student.id) }
  }
}

/// A student's drafts: the grade, a Draft mark, and Return (teacher-mobile/student-card.ts, _toReturnHtml).
struct ToReturnBox: View {
  @Environment(Teacher.self) private var teacher
  let student: StudentCard
  let model: StudentsModel
  @State private var asking: (aid: String, ask: ReturnQuestion)?

  var body: some View {
    Card(padding: 0) {
      CardTitle("To Return").padding(.horizontal, 16).padding(.top, 14)
      ForEach(student.drafts) { draft in
        Beside {
          VStack(alignment: .leading, spacing: 2) {
            Text(draft.title).foregroundStyle(Color.ink)
            HStack(spacing: 6) {
              Text("Draft").font(.caption.bold()).foregroundStyle(Color.revise)
              Text((draft.grade.isEmpty ? "" : draft.grade + " · ") + "\(student.first) can’t see it yet")
                .font(.subheadline).foregroundStyle(Color.ink2)
            }
          }
          Spacer(minLength: 8)
          Button("Return") { Task { await ret(draft.aid) } }
            .buttonStyle(.borderedProminent)
            .modifier(RowAction())
            .accessibilityLabel("Return, \(draft.title)")
        }
        .padding(.horizontal, 16).padding(.vertical, 8).frame(minHeight: 56)
      }
    }
    .alert(asking?.ask.question ?? "", isPresented: Binding(get: { asking != nil }, set: { if !$0 { asking = nil } })) {
      Button(asking?.ask.button ?? "Return") {
        if let aid = asking?.aid { Task { await model.returnGrades(teacher, aid: aid, sid: student.id) } }
      }
      Button("Cancel", role: .cancel) {}
    } message: {
      Text(asking?.ask.message ?? "")
    }
  }

  /// A Return of more than the one grade on the card asks first, in the grader's words.
  private func ret(_ aid: String) async {
    if let ask = await model.returnQuestion(teacher, aid: aid, sid: student.id) {
      asking = (aid, ask)
    } else {
      await model.returnGrades(teacher, aid: aid, sid: student.id)
    }
  }
}

/// A button on a row of a box (Grade, Add Work, Return): a capsule in semibold small type, as Apple's in-row buttons
/// are, so the piece's title beside it has room and seldom wraps.
struct RowAction: ViewModifier {
  func body(content: Content) -> some View {
    content.font(.subheadline.weight(.semibold)).buttonBorderShape(.capsule).controlSize(.regular)
  }
}

/// A whole row of a card greys under the finger, as a row of Apple's lists does.
struct CellPress: ButtonStyle {
  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .background(Color.ink.opacity(configuration.isPressed ? 0.07 : 0))
      .animation(.easeOut(duration: configuration.isPressed ? 0.05 : 0.25), value: configuration.isPressed)
  }
}
