import Charts
import FullVisionKit
import SwiftUI
import TeacherKit

/// All Work: a row for each piece, each opening the grader on this student.
struct WorkRows: View {
  let profile: Rules.PhoneProfile
  let open: (Stop) -> Void

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      if profile.missing > 0 {
        Text("\(Int(profile.missing)) missing").font(.subheadline.bold()).foregroundStyle(Color.missing).padding(
          .bottom, 8)
      }
      if profile.work.isEmpty { Text("No assessments yet").foregroundStyle(Color.ink2) }
      ForEach(profile.work) { piece in
        Button {
          open(.grade(piece.id, profile.id))
        } label: {
          row(piece)
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Grade \(piece.title)")
        Divider()
      }
    }
  }

  private func row(_ piece: Rules.PhoneWork) -> some View {
    VStack(alignment: .leading, spacing: 2) {
      Pair {
        HStack(spacing: 6) {
          Text(piece.title).foregroundStyle(Color.ink).multilineTextAlignment(.leading)
          if piece.status == .missing { Text("M").font(.caption.bold()).foregroundStyle(Color.missing) }
          if piece.status == .excused { Text("EXC").font(.caption.bold()).foregroundStyle(Color.action) }
        }
      } trailing: {
        Text(piece.score).foregroundStyle(LevelLook(Int(piece.level)).text).fontWeight(.semibold)
      }
      Text(piece.line).font(.subheadline).foregroundStyle(Color.ink2)
    }
    .padding(.vertical, 8).frame(minHeight: 44).contentShape(.rect)
  }
}

/// Competencies, by folder, each opening in place.
struct CompetencyList: View {
  let folders: [Rules.PhoneFolder]

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      ForEach(folders, id: \.self) { folder in
        if !folder.name.isEmpty {
          Pair {
            VStack(alignment: .leading, spacing: 0) {
              Text(folder.name).font(.subheadline.bold()).foregroundStyle(Color.ink2)
              if !folder.note.isEmpty { Text(folder.note).font(.caption).foregroundStyle(Color.ink2) }
            }
          } trailing: {
            Text(folder.text).font(.subheadline.bold()).foregroundStyle(LevelLook(Int(folder.level)).text)
          }
        }
        ForEach(folder.competencies) { CompetencyRow(competency: $0) }
      }
    }
  }
}

private struct CompetencyRow: View {
  let competency: Rules.PhoneCompetency

  var body: some View {
    DisclosureGroup {
      VStack(alignment: .leading, spacing: 10) {
        if !competency.now.isEmpty { line(competency.nowLabel, competency.now) }
        if !competency.next.isEmpty { line("Next step", competency.next) }
        if competency.scores.count > 1 { Sparkline(evidence: competency.scores) }
        if competency.scores.isEmpty { Text("No evidence scored yet").foregroundStyle(Color.ink2) }
        ForEach(competency.scores, id: \.self) { item in
          HStack(spacing: 12) {
            Text(item.score).font(.caption.bold()).foregroundStyle(LevelLook(Int(item.level)).text)
              .frame(width: 36, height: 36).background(LevelLook(Int(item.level)).tint, in: .circle)
              .overlay { Circle().stroke(LevelLook(Int(item.level)).line) }
            VStack(alignment: .leading, spacing: 0) {
              Text(item.title).foregroundStyle(Color.ink)
              Text(item.line).font(.subheadline).foregroundStyle(Color.ink2)
            }
          }
          .accessibilityElement(children: .combine)
        }
        if !competency.said.isEmpty {
          Text(competency.said).font(.subheadline)
            .foregroundStyle(competency.isWorry ? LevelLook(2).text : Color.ink)
        }
      }
      .padding(.vertical, 8)
    } label: {
      Pair {
        Text(competency.name).foregroundStyle(Color.ink)
      } trailing: {
        Text(competency.text).fontWeight(.semibold).foregroundStyle(LevelLook(Int(competency.level)).text)
      }
      .frame(minHeight: 44)
    }
  }

  private func line(_ label: String, _ words: String) -> some View {
    Text("\(Text("\(label):").bold()) \(words)").font(.subheadline).foregroundStyle(Color.ink)
  }
}

/// How a competency's scores moved, one point for each of the same scores the list under it names (the five newest).
/// The points are the data layer's own numbers; nothing is rounded or worded here.
struct Sparkline: View {
  let evidence: [Rules.PhoneScore]

  var body: some View {
    Chart(Array(evidence.enumerated()), id: \.offset) { index, item in
      LineMark(x: .value("Assessment", index), y: .value("Level", item.value))
        .foregroundStyle(Color.ink2)
      PointMark(x: .value("Assessment", index), y: .value("Level", item.value))
        .foregroundStyle(LevelLook(Int(item.level)).line)
    }
    // Room for the end dots, and for one at Emerging or Extending.
    .chartXScale(range: .plotDimension(padding: 6))
    .chartYScale(domain: 1...4, range: .plotDimension(padding: 6))
    .chartXAxis(.hidden)
    .chartYAxis(.hidden)
    .frame(height: 48)
    .accessibilityElement()
    .accessibilityLabel("Change across \(evidence.count) assessments")
    .accessibilityValue("\(evidence.first?.word ?? "") to \(evidence.last?.word ?? "")")
  }
}
