import SwiftUI
import TeacherKit

private typealias Labels = Rules.PrintReportsLabels

/// How the panel's sections and choices were left, until FullVision is closed, and the comments not saved.
@MainActor @Observable
final class ReportsKept {
  /// Comments changed on the pages and not saved.
  @ObservationIgnored var drafts: [ReportPlace: [Rules.CommentDraft]] = [:]
  var folded: Set<String> = [Rules.PrintReportsLabels.addPart]
  /// Parts whose choices are open.
  var opened: Set<Rules.PartKey> = []
  /// What Reporting has on screen, for the student list beside it. It is so while another window is in front too.
  weak var comments: WriteCommentsModel?
  weak var printing: PrintReportsModel?
  /// Pressed in the student list before the pages were open.
  @ObservationIgnored var wanted: Door.StudentId?
  /// An empty page ready for the reports of the class Reporting is open on.
  @ObservationIgnored private var warm: (classId: Door.ClassId, canvas: ReportCanvas)?

  func warm(_ desk: Desk, _ classId: Door.ClassId) {
    let canvas = ReportCanvas(desk, classId)
    canvas.warm()
    warm = (classId, canvas)
  }

  func takeWarm(_ classId: Door.ClassId) -> ReportCanvas? {
    defer { warm = nil }
    return warm?.classId == classId ? warm?.canvas : nil
  }

  func coolDown() { warm = nil }
}

/// The parts of the report: which are on, in what order, and what is chosen in each
/// (features/print-reports/web/Panel.tsx).
struct PartsPanel: View {
  let panel: Rules.PanelShown
  let model: PrintReportsModel
  /// The part whose handle has the keyboard.
  @FocusState private var onPart: Rules.PartKey?

  private var folds: ReportsKept { model.desk.reportsKept }

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: Look.space3) {
        setup
        scope
        section(Labels.onTheReport, panel.onCount) { onTheReport }
        section(Labels.feedbackPages, panel.feedbackCount) { feedback }
        section(Labels.addPart, panel.offCount) { others }
      }
      .padding(Look.space3)
    }
    .font(.system(size: Look.textSm))
    .background(Look.surface)
  }

  private var setup: some View {
    HouseMenu {
      ForEach(panel.setups, id: \.id) { one in
        Button {
          model.does("startFrom", one.id)
        } label: {
          Text(one.name)
          Text(one.about)
        }
      }
    } label: {
      HStack(spacing: Look.space2) {
        Text(Labels.setup).foregroundStyle(Look.text2)
        Text(panel.setup).bold()
        Spacer(minLength: 0)
        Drawing.chevronSmall
      }
      .padding(.horizontal, 10)
      .frame(height: 26)
      .overlay { RoundedRectangle(cornerRadius: Look.radiusSm).strokeBorder(Look.border) }
      .contentShape(.rect)
    }
    .menuKind(.bare)
    .menuIndicator(.hidden)
    .accessibilityLabel("\(Labels.setup) \(panel.setup)")
  }

  @ViewBuilder private var scope: some View {
    HStack(spacing: Look.space2) {
      Text(Labels.changesApplyTo).foregroundStyle(Look.text2).fixedSize()
      Spacer(minLength: 0)
      Segments(
        Labels.changesApplyTo,
        selection: Binding {
          panel.isForStudent
        } set: {
          model.does("forStudent", "\($0)")
        }
      ) {
        Text(Labels.wholeClass).tag(false)
        if !panel.studentName.isEmpty { Text(panel.studentName).tag(true) }
      }
      .controlSize(.small)
      .labelsHidden()
    }
    if !panel.ownChanges.isEmpty {
      HStack(spacing: Look.space1) {
        Text("\(panel.ownChanges) ·").foregroundStyle(Look.text2)
        GoButton(Labels.useClassSetting) { model.does("useClassSetting") }
      }
    }
  }

  private func section(_ name: String, _ aside: String, @ViewBuilder _ inside: () -> some View) -> some View {
    let isFolded = folds.folded.contains(name)
    return VStack(alignment: .leading, spacing: 0) {
      Button {
        if isFolded { folds.folded.remove(name) } else { folds.folded.insert(name) }
      } label: {
        HStack(spacing: 6) {
          Drawing.chevron.rotationEffect(.degrees(isFolded ? -90 : 0))
          Text(name).fontWeight(.semibold)
          Spacer(minLength: 0)
          Text(aside)
        }
        .frame(minHeight: 1.35 * Look.textSm)
        .foregroundStyle(Look.text2)
        .padding(.vertical, 6)
        .contentShape(.rect)
      }
      .buttonStyle(.bare)
      .accessibilityAddTraits(.isHeader)
      .accessibilityValue(isFolded ? "collapsed" : "expanded")
      if !isFolded { inside() }
    }
  }

  private var onTheReport: some View {
    PartList {
      ForEach(panel.on, id: \.key) { part in
        PartRow(part: part, isOn: true, isOpen: isOpen(part.key), model: model, onPart: $onPart) { goOn(after: part) }
          .modifier(MovedPart(part: part, model: model))
      }
    }
  }

  /// A part switched off leaves the keyboard on the next, or on the one before the last.
  private func goOn(after part: Rules.PartShown) {
    let movable = panel.on.filter(\.canMove).map(\.key)
    guard let at = movable.firstIndex(of: part.key), movable.count > 1 else { return }
    onPart = movable[at + 1 < movable.count ? at + 1 : at - 1]
  }

  private func isOpen(_ key: Rules.PartKey) -> Binding<Bool> {
    Binding {
      folds.opened.contains(key)
    } set: {
      if $0 { folds.opened.insert(key) } else { folds.opened.remove(key) }
    }
  }

  private var feedback: some View {
    PartList {
      ForEach(panel.feedback, id: \.key) { card in
        HStack(spacing: 9) {
          PartPicture(drawing: Drawing(card.key), isOn: card.isOn)
          Button(card.name) { model.does("findPart", "feedback") }
            .buttonStyle(.bare)
            .fontWeight(.medium)
            .help(PrintWords.showTip)
            .frame(maxWidth: .infinity, alignment: .leading)
          OnOff(name: card.name, isOn: card.isOn) { model.does("turnFeedback", card.key.rawValue, "\($0)") }
        }
        .modifier(PartRoom())
        .onHover { model.does("lightPart", $0 ? "feedback" : "") }
      }
    }
  }

  @ViewBuilder private var others: some View {
    if panel.off.isEmpty { Text(PrintWords.allOn).foregroundStyle(Look.text2) }
    ForEach(panel.off, id: \.group) { group in
      PartTitle(group.group, size: Look.textXs, level: .h3)
        .foregroundStyle(Look.text2)
        .padding(.top, Look.space2)
        .padding(.bottom, Look.space1)
      PartList {
        ForEach(group.parts, id: \.key) {
          PartRow(part: $0, isOn: false, isOpen: .constant(false), model: model, onPart: $onPart)
        }
      }
    }
  }
}

/// The grey card the parts stand in, with a line between each.
private struct PartList<Rows: View>: View {
  @ViewBuilder let rows: Rows

  var body: some View {
    VStack(spacing: 0) {
      Group(subviews: rows) { rows in
        ForEach(rows) { row in
          if row.id != rows.first?.id { Look.dividerMedium.frame(height: 1) }
          row
        }
      }
    }
    .background(Look.bg, in: .rect(cornerRadius: Look.radius))
  }
}
