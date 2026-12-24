import SwiftUI
import TeacherKit

private typealias Labels = Rules.StudentLabels

/// An open competency: what the student can do, the scores and observations behind the level, and the facts of it
/// (features/student/web/CompetencyInside.tsx).
struct CompetencyInsidePart: View {
  let row: Rules.CompetencyRow
  let inside: Rules.OpenCompetency
  let model: StudentModel
  @Environment(\.isNarrowPage) private var isNarrow

  var body: some View {
    let columns =
      isNarrow
      ? AnyLayout(VStackLayout(alignment: .leading, spacing: Look.space4))
      : AnyLayout(HStackLayout(alignment: .top, spacing: Look.space4))
    VStack(alignment: .leading, spacing: Look.space4) {
      columns {
        VStack(alignment: .leading, spacing: Look.space3) {
          if !row.word.isEmpty || row.badge.level > 0 { now }
          evidence
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        VStack(spacing: Look.space3) {
          facts
          if !inside.byType.isEmpty { whereItShows }
        }
        .frame(maxWidth: isNarrow ? .infinity : 400)
      }
      Look.border.frame(height: 1)
      LevelByHandPart(inside: inside, model: model)
    }
    .padding([.horizontal, .bottom], Look.space4)
    // Tried again each time one is opened: without the internet it doesn't come.
    .task(id: inside.awaitsWording) {
      if inside.awaitsWording { try? await model.desk.door.askForWording() }
    }
  }

  @ViewBuilder private var now: some View {
    if !inside.canDo.isEmpty || !inside.next.isEmpty {
      VStack(alignment: .leading, spacing: Look.space1) {
        if !inside.canDo.isEmpty { Text("\(Text(inside.nowLabel).bold()) \(inside.canDo)") }
        if !inside.next.isEmpty { Text("\(Text(Labels.nextStep).bold()) \(inside.next)") }
      }
      .font(.system(size: Look.textMd))
      .fixedSize(horizontal: false, vertical: true)
    }
  }

  private var evidence: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      Text(inside.explained)
        .font(.system(size: Look.textSm))
        .foregroundStyle(Look.text2)
        .fixedSize(horizontal: false, vertical: true)
      VStack(spacing: 0) {
        if inside.evidence.isEmpty {
          Text(Labels.noEvidence)
            .font(.system(size: Look.textSm))
            .foregroundStyle(Look.text2)
            .padding(Look.space3)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        ForEach(inside.evidence, id: \.key) { line in
          if line.key != inside.evidence.first?.key { Look.border.frame(height: 1) }
          if line.isNote { NoteEvidence(line: line, model: model) } else { ScoreEvidence(line: line, model: model) }
        }
      }
      .boxed(fill: Look.surface)
      .accessibilityElement(children: .contain)
      .accessibilityLabel("Evidence for \(row.name), newest first")
      let note = model.visit.notes[inside.id]
      if let note { NoteBoxPart(note: note, model: model) }
      // One button is both, so the keyboard is back on it after Done.
      Button(note == nil ? Labels.addObservation : Labels.done) { Task { await model.toggleBox(inside) } }
        .disabled(inside.mapLineId == nil)
    }
  }

  private var facts: some View {
    FactsBox(names: row.facts.map(\.name), width: 112) { at in
      VStack(alignment: .leading, spacing: 2) {
        Text(row.facts[at].value).bold()
        if !row.facts[at].note.isEmpty {
          Text(row.facts[at].note).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
        }
      }
      .fixedSize(horizontal: false, vertical: true)
    }
  }

  private var whereItShows: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      PartTitle(Labels.whereItShows, size: Look.textSm, level: .h4)
      Grid(horizontalSpacing: Look.space3, verticalSpacing: 6) {
        ForEach(inside.byType, id: \.name) { type in
          GridRow {
            Text("\(Text(type.name).bold()) \(Text("· \(Int(type.count))").foregroundStyle(Look.text2))")
              .gridColumnAlignment(.leading)
            FilledTrack(fill: type.fill, level: type.level, height: 8)
            Text(type.text).bold().gridColumnAlignment(.trailing)
          }
          .accessibilityElement(children: .ignore)
          .accessibilityLabel(type.said)
        }
      }
      .font(.system(size: Look.textSm))
    }
    .padding(.horizontal, Look.space4)
    .padding(.vertical, Look.space3)
    .boxed(fill: Look.surface)
  }
}

/// How a line of the evidence stands: its mark, its words and its day.
private struct EvidenceRow<Mark: View, Words: View>: View {
  let day: String
  @ViewBuilder let mark: Mark
  @ViewBuilder let words: Words

  var body: some View {
    HStack(spacing: Look.space2) {
      mark.frame(width: 34)
      words.font(.system(size: Look.textBase)).lineLimit(1).frame(maxWidth: .infinity, alignment: .leading)
      Text(day).font(.system(size: Look.textXs)).foregroundStyle(Look.text2).fixedSize()
    }
    .padding(.horizontal, Look.space3)
    .padding(.vertical, Look.space2)
    .contentShape(.rect)
  }
}

private struct ScoreEvidence: View {
  let line: Rules.EvidenceLine
  let model: StudentModel

  var body: some View {
    if let id = line.assessmentId {
      Button {
        model.openAssessment(id)
      } label: {
        row
      }
      .buttonStyle(.plain)
      .help(Labels.openInAssignments)
      .accessibilityLabel("\(line.score), \(line.title), \(line.day)")
    } else {
      row.accessibilityElement(children: .combine)
    }
  }

  private var row: some View {
    EvidenceRow(day: line.day) {
      Text(line.score)
        .font(.system(size: Look.textXs, weight: .bold))
        .foregroundStyle(Look.onMark)
        .frame(width: 34)
        .padding(.vertical, 2)
        .background(Look.mark(line.level), in: .rect(cornerRadius: 6))
    } words: {
      Text(line.title)
    }
  }
}

/// An observation. A press opens it on Observations. A private one says nothing until Show.
private struct NoteEvidence: View {
  let line: Rules.EvidenceLine
  let model: StudentModel

  var body: some View {
    // Covered from the moment Hide is pressed, whatever the last answer held.
    let isCovered = line.isCovered || line.isPrivate && !model.visit.uncovered.contains(line.key)
    let words = isCovered ? Shared.hidden : line.first
    HStack(spacing: Look.space2) {
      Button {
        if let id = line.noteId { model.openNote(id) }
      } label: {
        EvidenceRow(day: line.day) {
          NoteDot(type: line.type)
        } words: {
          HStack(spacing: Look.space2) {
            if !line.title.isEmpty { Text(line.title).bold().fixedSize() }
            if line.isPrivate {
              Text(Labels.privateTag).font(.system(size: Look.textXs)).foregroundStyle(Look.text2).fixedSize()
            }
            Text(words)
          }
        }
      }
      .buttonStyle(.plain)
      .help(isCovered ? "" : line.text)
      .accessibilityLabel(
        [line.title, line.isPrivate ? Labels.privateTag : "", words, line.day].filter { !$0.isEmpty }
          .joined(separator: ", "))
      if line.isPrivate {
        let does = isCovered ? Shared.show : Shared.hide
        GoButton(does) { model.visit.toggle(note: line.key) }
          .font(.system(size: Look.textSm))
          .padding(.trailing, Look.space3)
          .accessibilityLabel("\(does) Note About \(model.name)")
      }
    }
  }
}

/// A dot in an observation's colour.
struct NoteDot: View {
  let type: Door.ObservationType?
  var size: CGFloat = 10

  var body: some View {
    Circle()
      .fill(Self.colour(type))
      .strokeBorder(type == .note ? Look.obsNoteEdge : .clear)
      .frame(width: size, height: size)
      .accessibilityHidden(true)
  }

  static func colour(_ type: Door.ObservationType?) -> Color {
    switch type {
    case .strength: Look.score3
    case .growth: Look.active
    case .concern: Look.score2
    case .note: Look.obsNote
    case nil: Look.text3
    }
  }
}
