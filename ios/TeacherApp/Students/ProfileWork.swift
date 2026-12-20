import Charts
import FullVisionKit
import SwiftUI

/// All Work: a row for each piece, each opening the grader on this student.
struct WorkRows: View {
  let profile: StudentProfile
  let open: (Stop) -> Void

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      if profile.missing > 0 {
        Text("\(profile.missing) missing").font(.subheadline.bold()).foregroundStyle(Color.missing).padding(.bottom, 8)
      }
      if profile.work.isEmpty { Text("No assessments yet").foregroundStyle(Color.ink2) }
      ForEach(profile.work) { piece in
        Button {
          open(.grade(piece.aid, profile.id))
        } label: {
          row(piece)
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Grade \(piece.title)")
        Divider()
      }
    }
  }

  private func row(_ piece: StudentProfile.Work) -> some View {
    VStack(alignment: .leading, spacing: 2) {
      Pair {
        HStack(spacing: 6) {
          Text(piece.title).foregroundStyle(Color.ink).multilineTextAlignment(.leading)
          if piece.status == "NS" { Text("M").font(.caption.bold()).foregroundStyle(Color.missing) }
          if piece.status == "EXC" { Text("EXC").font(.caption.bold()).foregroundStyle(Color.action) }
        }
      } trailing: {
        Text(piece.text).foregroundStyle(LevelLook(piece.level).text).fontWeight(.semibold)
      }
      Text([piece.date, piece.category].filter { !$0.isEmpty }.joined(separator: " · "))
        .font(.subheadline).foregroundStyle(Color.ink2)
    }
    .padding(.vertical, 8).frame(minHeight: 44).contentShape(.rect)
  }
}

/// Competencies, by folder, each opening in place.
struct CompetencyList: View {
  let groups: [StudentProfile.Group]

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      ForEach(groups) { group in
        if !group.name.isEmpty {
          Pair {
            VStack(alignment: .leading, spacing: 0) {
              Text(group.name).font(.subheadline.bold()).foregroundStyle(Color.ink2)
              if !group.note.isEmpty { Text(group.note).font(.caption).foregroundStyle(Color.ink2) }
            }
          } trailing: {
            Text(group.text).font(.subheadline.bold()).foregroundStyle(LevelLook(group.level).text)
          }
        }
        ForEach(group.sections) { CompetencyRow(section: $0) }
      }
    }
  }
}

private struct CompetencyRow: View {
  let section: StudentProfile.Section

  var body: some View {
    DisclosureGroup {
      VStack(alignment: .leading, spacing: 10) {
        if !section.now.isEmpty { line(section.nowLabel, section.now) }
        if !section.next.isEmpty { line("Next step", section.next) }
        if section.recent.count > 1 { Sparkline(evidence: section.recent) }
        if section.recent.isEmpty { Text("No evidence scored yet").foregroundStyle(Color.ink2) }
        ForEach(section.recent) { item in
          HStack(spacing: 12) {
            Text(item.dot).font(.caption.bold()).foregroundStyle(LevelLook(item.level).text)
              .frame(width: 36, height: 36).background(LevelLook(item.level).tint, in: .circle)
              .overlay { Circle().stroke(LevelLook(item.level).line) }
            VStack(alignment: .leading, spacing: 0) {
              Text(item.title).foregroundStyle(Color.ink)
              Text("\(item.shortDate) · \(item.word)").font(.subheadline).foregroundStyle(Color.ink2)
            }
          }
          .accessibilityElement(children: .combine)
        }
        if let insight = section.insight {
          Text(LocalizedStringKey(insight.text)).font(.subheadline)
            .foregroundStyle(insight.kind == "down" || insight.kind == "alert" ? LevelLook(2).text : Color.ink)
        }
      }
      .padding(.vertical, 8)
    } label: {
      Pair {
        Text(section.name).foregroundStyle(Color.ink)
      } trailing: {
        Text(section.text).fontWeight(.semibold).foregroundStyle(LevelLook(section.level).text)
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
  let evidence: [StudentProfile.Evidence]

  var body: some View {
    Chart(Array(evidence.enumerated()), id: \.offset) { index, item in
      LineMark(x: .value("Assessment", index), y: .value("Level", item.score))
        .foregroundStyle(Color.ink2)
      PointMark(x: .value("Assessment", index), y: .value("Level", item.score))
        .foregroundStyle(LevelLook(item.level).line)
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
