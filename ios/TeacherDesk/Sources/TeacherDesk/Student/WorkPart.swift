import SwiftUI
import TeacherKit

private typealias Labels = Rules.StudentLabels

/// The student's work that is in, a card for each piece (features/student/web/Work.tsx).
struct WorkPart: View {
  let tab: Rules.WorkTab
  let model: StudentModel
  let studentId: Door.StudentId
  @Environment(\.accessibilityReduceMotion) private var isStill

  var body: some View {
    if tab.hasWork {
      VStack(alignment: .leading, spacing: Look.space4) {
        HStack(alignment: .top, spacing: Look.space3) {
          if !tab.competencies.isEmpty { competencies }
          Spacer(minLength: 0)
          Button(Labels.flipThrough) { model.flipping = FlipPlace(piece: 0, page: 0) }.disabled(withPages.isEmpty)
        }
        tools
        HStack(alignment: .firstTextBaseline, spacing: Look.space3) {
          PartTitle(Labels.allWork, size: Look.textLg, level: .h3)
          Text(tab.count).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
        }
        LazyVGrid(
          columns: [GridItem(.adaptive(minimum: 180), spacing: Look.space4, alignment: .top)], spacing: Look.space4
        ) {
          ForEach(tab.cards) { WorkCardCell(card: $0, model: model, studentId: studentId).transition(.opacity) }
        }
        // They slide to their new places. With Reduce Motion they fade.
        .animation(isStill ? nil : .easeOut(duration: Look.motionBase), value: tab.cards.map(\.id))
        if tab.cards.isEmpty {
          Text(Labels.noWorkMatches)
            .foregroundStyle(Look.text2)
            .frame(maxWidth: .infinity)
            .padding(.vertical, Look.space6)
        }
      }
      .spoken(tab.count)
      .sheet(item: Bindable(model).flipping) { at in
        FlipThrough(cards: withPages, start: at, model: model, studentId: studentId) { model.flipping = nil }
      }
    } else {
      Text("No work has come in from \(model.name) yet.")
        .foregroundStyle(Look.text2)
        .frame(maxWidth: .infinity)
        .padding(.vertical, Look.space6)
    }
  }

  private var withPages: [Rules.HandInCard] { tab.cards.filter { !$0.handIn.pages.isEmpty } }

  private var competencies: some View {
    ShowChips(
      label: Labels.competencies,
      chips: [.init(id: "", name: Labels.allCompetencies)] + tab.competencies.map { .init(id: $0.id, name: $0.name) },
      chosen: tab.picks.competency
    ) { model.visit.picks.competency = $0 }
  }

  private var tools: some View {
    @Bindable var visit = model.visit
    return Wrapping(across: Look.space3, down: Look.space2) {
      ShowChips(
        chips: tab.shows.map { .init(id: $0.id, name: $0.name, count: $0.count) }, chosen: tab.picks.show
      ) { visit.picks.show = $0 }
      if !tab.categories.isEmpty {
        Picker(Labels.category, selection: $visit.picks.category) {
          Text(Labels.allCategories).tag("")
          ForEach(tab.categories) { Text($0.name).tag($0.id) }
        }
        .labelsHidden()
        .fixedSize()
      }
      Picker(Labels.sort, selection: $visit.picks.sort) {
        Text(Labels.newestFirst).tag(Rules.WorkSort.new)
        Text(Labels.oldestFirst).tag(Rules.WorkSort.old)
      }
      .pickerStyle(.segmented)
      .fixedSize()
    }
  }
}

/// A piece of work that is in. A press opens the Grader on it, and pointing at it shows how it was scored
/// (features/student/web/WorkCard.tsx).
private struct WorkCardCell: View {
  let card: Rules.HandInCard
  let model: StudentModel
  let studentId: Door.StudentId
  @State private var isOver = false
  @State private var hover = RubricHover()
  @FocusState private var isAt: Bool

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: Look.radius)
    Button {
      hover.close()
      model.grade(card.id)
    } label: {
      VStack(alignment: .leading, spacing: Look.space2) {
        Color.clear.aspectRatio(4 / 3, contentMode: .fit).overlay(alignment: .top) { picture }.clipped()
          .background(Look.surface2)
          .overlay(alignment: .bottom) { Look.border.frame(height: 1) }
        Text(card.title)
          .font(.system(size: Look.textBase, weight: .semibold))
          .multilineTextAlignment(.leading)
          .fixedSize(horizontal: false, vertical: true)
          .padding(.horizontal, Look.space3)
        Spacer(minLength: 0)
        HStack {
          Text(card.day).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
          Spacer(minLength: 0)
          mark
        }
        .padding(.horizontal, Look.space3)
      }
      .padding(.bottom, Look.space3)
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
      .background(Look.surface)
      .clipShape(shape)
      .overlay { shape.strokeBorder(isOver ? Look.text3 : Look.border) }
      .shadow(color: .black.opacity(isOver ? 0.12 : 0), radius: 6, y: 3)
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .accessibilityLabel([card.title, card.day, card.mark].filter { !$0.isEmpty }.joined(separator: ", "))
    .accessibilityHint(card.isDraft ? Labels.draftTip : "")
    .focused($isAt)
    .background(RubricAnchor(hover: hover))
    .onHover { isOn in
      isOver = isOn
      // The pointer rests on a card first, so moving across them opens none.
      if isOn { hover.open(after: .milliseconds(250)) { await readRubric() } } else { hover.close() }
    }
    .onChange(of: isAt) { if isAt { hover.open { await readRubric() } } else { hover.close() } }
    .onDisappear { hover.close() }
  }

  private func readRubric() async -> Rules.RubricCard? {
    let read = try? await model.desk.door.rules.readRubricCard(model.classId, studentId: studentId, id: card.id)
    return read ?? nil
  }

  /// Its first page, or what stands in for one.
  @ViewBuilder private var picture: some View {
    let work = card.handIn
    if !work.writing.isEmpty {
      WritingThumb(lines: work.writing, name: "\(card.title), writing")
    } else if let first = work.pages.first {
      let cell = Door.Cell(classId: model.classId, studentId: studentId, assessmentId: card.id)
      PageThumb(
        page: .init(cell: cell, id: first.id, size: first.hasThumb ? .thumb : .page), name: card.title,
        pictures: model.pictures)
    } else {
      Text(card.noPage)
        .font(.system(size: Look.textSm))
        .foregroundStyle(Look.text2)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
  }

  /// What was given. A grade kept back has a dashed edge, and says so.
  @ViewBuilder private var mark: some View {
    if !card.mark.isEmpty {
      let ink = card.isToGrade ? Look.link : card.level == 0 ? Look.text2 : Look.markWords(card.level)
      let fill = card.isToGrade ? Look.activeLight : card.level == 0 ? Look.surface2 : Look.markSoft(card.level)
      Text(card.mark)
        .font(.system(size: Look.textSm, weight: .bold))
        .foregroundStyle(ink)
        .padding(.horizontal, Look.space2)
        .padding(.vertical, 2)
        .background(fill, in: .rect(cornerRadius: 6))
        .overlay {
          if card.isDraft {
            RoundedRectangle(cornerRadius: 6).strokeBorder(ink, style: StrokeStyle(lineWidth: 1, dash: [3]))
          }
        }
        .help(card.isDraft ? Labels.draftTip : "")
    }
  }
}
