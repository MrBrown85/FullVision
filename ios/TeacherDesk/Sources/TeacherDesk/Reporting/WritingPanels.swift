import SwiftUI
import TeacherKit

private typealias Labels = Rules.ReportingLabels

/// Over the boxes, with the comment still in view beside it. Escape closes it.
struct WritingPanel: View {
  let panel: CommentVisit.Panel
  let place: Rules.CommentPlace
  let writing: Rules.WritingShown
  let model: WriteCommentsModel

  var body: some View {
    Group {
      switch panel {
      case .skills: SkillsPart(place: place, writing: writing, model: model)
      case .notes(let at): NotesPanel(place: place, at: at, writing: writing, model: model)
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .background(Look.bg)
    .onExitCommand { model.visit.panel = nil }
  }
}

private struct PanelHead: View {
  let title: String
  let about: String
  /// The keyboard goes to ✕, unless the panel opened at an observation.
  var takesKeyboard = true
  let close: () -> Void
  @FocusState private var hasKeyboard: Bool

  var body: some View {
    HStack(alignment: .top) {
      VStack(alignment: .leading, spacing: 2) {
        PartTitle(title)
        Text(about).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
      }
      Spacer()
      Button(Labels.closePanel, systemImage: "xmark", action: close)
        .labelStyle(.iconOnly)
        .keyboardShortcut(.cancelAction)
        .focused($hasKeyboard)
        .help(Labels.closePanel)
    }
    .onAppear { hasKeyboard = takesKeyboard }
  }
}

/// Every skill with a mark, by its folder (features/reporting/web/SkillsPanel.tsx).
private struct SkillsPart: View {
  let place: Rules.CommentPlace
  let writing: Rules.WritingShown
  let model: WriteCommentsModel
  @State private var skills: Rules.SkillsPanel?

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: Look.space3) {
        if let skills {
          PanelHead(title: writing.skillsTitle, about: skills.about) { model.visit.panel = nil }
          if skills.groups.isEmpty { Text(Labels.noScores) }
          ForEach(skills.groups, id: \.name) { group in
            VStack(alignment: .leading, spacing: 0) {
              HStack {
                PartTitle(group.name, size: Look.textSm, level: .h3)
                Spacer(minLength: 0)
                Text(group.count).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
              }
              .padding(.vertical, Look.space1)
              VStack(spacing: 0) {
                ForEach(group.skills, id: \.id) { skill in
                  if skill.id != group.skills.first?.id { Look.dividerSubtle.frame(height: 1) }
                  row(skill)
                }
              }
              .padding(.horizontal, Look.space4)
              .modifier(Paper())
            }
          }
        }
      }
      .padding(.horizontal, Look.space6)
      .padding(.vertical, Look.space4)
    }
    .task(id: writing) { skills = (try? await model.rules.readSkills(place)) ?? nil }
  }

  private func row(_ skill: Rules.SkillLine) -> some View {
    HStack(spacing: Look.space3) {
      VStack(alignment: .leading, spacing: 1) {
        Text(skill.name).font(.system(size: Look.textMd, weight: .semibold)).fixedSize(
          horizontal: false, vertical: true)
        Text(skill.figure).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
      }
      Spacer(minLength: 0)
      Text(skill.change).font(.system(size: Look.textSm))
      LevelPill(skill.word, skill.step)
    }
    .padding(.vertical, Look.space2)
    .accessibilityElement(children: .combine)
  }
}

/// What the notes are read for.
private struct NotesAsked: Equatable {
  let version: Int
  let filter: Rules.CommentNoteFilter
  let search: String
  let uncovered: Set<String>
}

/// The newest observations, for the teacher's eyes: nothing here changes one, and none goes in the comment.
struct ObservationsPart: View {
  let writing: Rules.WritingShown
  let model: WriteCommentsModel
  @State private var notes: Rules.NotesDrawn?
  /// What opened the panel, for the keyboard to come back to.
  @FocusState private var onNote: String?
  @State private var openedAt: String?

  var body: some View {
    let visit = model.visit
    VStack(alignment: .leading, spacing: Look.space2) {
      if let notes {
        if notes.none.isEmpty {
          TypeStrip(label: Labels.openByType, counts: notes.counts, chosen: nil) { open($0, at: nil) }
          ForEach(notes.recent, id: \.id) { note in
            NoteCard(note: note, name: writing.studentName, model: model, lines: 2) { open(.all, at: note.id) }
              .focusable()
              .focused($onNote, equals: note.id)
              .onKeyPress(.return) {
                open(.all, at: note.id)
                return .handled
              }
          }
          GoButton(notes.viewAll) { open(.all, at: nil) }.font(.system(size: Look.textBase))
        } else {
          Text(notes.none).fixedSize(horizontal: false, vertical: true)
        }
      }
    }
    .padding(.top, Look.space1)
    .padding(.bottom, Look.space3)
    .onChange(of: visit.panel) { if visit.panel == nil, let openedAt { (onNote, self.openedAt) = (openedAt, nil) } }
    .task(id: NotesAsked(version: model.desk.version, filter: .all, search: "", uncovered: visit.uncovered)) {
      guard let place = model.place else { return }
      notes =
        (try? await model.rules.readNotes(
          place, studentName: writing.studentName, filter: .all, search: "", uncovered: Array(visit.uncovered))) ?? nil
    }
  }

  private func open(_ filter: Rules.CommentNoteFilter, at: String?) {
    openedAt = at
    (model.visit.noteFilter, model.visit.noteSearch, model.visit.panel) = (filter, "", .notes(at: at))
  }
}

/// How many of each type. On the box a press opens the panel on it, and in the panel it is the one shown.
private struct TypeStrip: View {
  let label: String
  let counts: [Rules.TypeCount]
  let chosen: Rules.CommentNoteFilter?
  let choose: (Rules.CommentNoteFilter) -> Void

  var body: some View {
    HStack(spacing: Look.space1) {
      ForEach(counts, id: \.id) { type in
        let isOn = chosen == type.id
        Button {
          choose(type.id)
        } label: {
          Text("\(Text("\(Int(type.count))").bold()) \(type.name)")
            .font(.system(size: Look.textSm))
            .foregroundStyle(isOn ? Look.onFill : Look.text)
            .padding(.vertical, 6)
            .frame(maxWidth: .infinity)
            .background(isOn ? Look.activeFill : Look.controlFill, in: .rect(cornerRadius: Look.radiusSm))
            .contentShape(.rect)
        }
        .buttonStyle(.bare)
        .help(type.tip)
        .accessibilityAddTraits(isOn ? .isSelected : [])
      }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(label)
  }
}

/// One observation, to read. A private one's words wait for Show.
private struct NoteCard: View {
  let note: Rules.NoteDrawn
  let name: String
  let model: WriteCommentsModel
  let lines: Int
  var startsWhole = false
  /// Opens it in full elsewhere. Without it, Show More does here.
  var open: (() -> Void)?
  @State private var isWhole = false
  /// How tall the words are as they stand, and in full.
  @State private var tall: (shown: CGFloat, whole: CGFloat) = (0, 0)

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      HStack(spacing: Look.space2) {
        if let type = note.type { typeName(type) }
        Text(note.day)
        ForEach(note.about, id: \.self) { Text($0).lineLimit(1).frame(maxWidth: 200, alignment: .leading).fixedSize() }
        Spacer(minLength: 0)
        if let open { GoButton(Labels.open, open).help(Labels.openNoteTip) }
      }
      .font(.system(size: Look.textXs))
      .foregroundStyle(Look.text2)
      if note.isPrivate {
        let does = note.isCovered ? Shared.show : Shared.hide
        HStack(alignment: .firstTextBaseline, spacing: Look.space2) {
          Text(note.isCovered ? Shared.hidden : note.text).foregroundStyle(note.isCovered ? Look.text2 : Look.text)
            .fixedSize(horizontal: false, vertical: true)
          GoButton(does) {
            if note.isCovered { model.visit.uncovered.insert(note.key) } else { model.visit.uncovered.remove(note.key) }
          }
          .accessibilityLabel("\(does) Note About \(name)")
        }
      } else {
        Text(note.text)
          .lineLimit(isWhole || startsWhole ? nil : lines)
          .fixedSize(horizontal: false, vertical: true)
          .onGeometryChange(for: CGFloat.self) {
            $0.size.height
          } action: {
            tall.shown = $0
          }
          .background {
            Text(note.text).fixedSize(horizontal: false, vertical: true).hidden().accessibilityHidden(true)
              .onGeometryChange(for: CGFloat.self) {
                $0.size.height
              } action: {
                tall.whole = $0
              }
          }
        if open == nil, !startsWhole, isWhole || tall.whole > tall.shown + 1 {
          GoButton(isWhole ? Labels.showLess : Labels.showMore) { isWhole.toggle() }.font(.system(size: Look.textSm))
        }
      }
    }
    .font(.system(size: Look.textBase))
    .padding(.horizontal, Look.space3)
    .padding(.vertical, Look.space2)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(open == nil ? Look.surface : Look.bg, in: .rect(cornerRadius: 10))
    .contentShape(.rect)
    .onTapGesture { open?() }
    .accessibilityElement(children: .contain)
    .accessibilityLabel("\(note.typeName) \(note.day)")
  }

  private func typeName(_ type: Door.ObservationType) -> some View {
    let (ink, fill): (Color, Color) =
      switch type {
      case .strength: (Look.score3Text, Look.score3Bg)
      case .growth: (Look.score4Text, Look.score4Bg)
      case .concern: (Look.score2Text, Look.score2Bg)
      case .note: (Look.text, Look.controlFill)
      }
    return Text(note.typeName)
      .fontWeight(.semibold)
      .foregroundStyle(ink)
      .padding(.horizontal, 7)
      .padding(.vertical, 2)
      .background(fill, in: .rect(cornerRadius: 6))
  }
}

/// The student's observations so far this year, to read beside the comment (features/reporting/web/NotesPanel.tsx).
private struct NotesPanel: View {
  let place: Rules.CommentPlace
  let at: String?
  let writing: Rules.WritingShown
  let model: WriteCommentsModel
  @State private var notes: Rules.NotesDrawn?
  /// The observation with the keyboard.
  @FocusState private var onNote: String?

  var body: some View {
    @Bindable var visit = model.visit
    ScrollViewReader { scroll in
      ScrollView {
        LazyVStack(alignment: .leading, spacing: Look.space3, pinnedViews: .sectionHeaders) {
          PanelHead(title: writing.notesTitle, about: notes?.about ?? "", takesKeyboard: at == nil) {
            visit.panel = nil
          }
          if let notes {
            TypeStrip(label: Labels.showByType, counts: notes.counts, chosen: visit.noteFilter) {
              visit.noteFilter = $0
            }
            HStack(spacing: Look.space3) {
              SearchField(label: writing.notesSearch, hint: Labels.searchNotes, text: $visit.noteSearch)
              Text(notes.showing).font(.system(size: Look.textSm)).spoken(notes.showing)
            }
            ForEach(notes.months, id: \.id, content: month)
            if notes.months.isEmpty {
              HStack(spacing: Look.space1) {
                Text(Labels.noMatch)
                GoButton(Labels.showAll) { (visit.noteFilter, visit.noteSearch) = (.all, "") }
              }
            }
          }
        }
        .padding(.horizontal, Look.space6)
        .padding(.vertical, Look.space4)
      }
      .task(
        id: NotesAsked(
          version: model.desk.version, filter: visit.noteFilter, search: visit.noteSearch, uncovered: visit.uncovered)
      ) {
        let isFirst = notes == nil
        notes =
          (try? await model.rules.readNotes(
            place, studentName: writing.studentName, filter: visit.noteFilter, search: visit.noteSearch,
            uncovered: Array(visit.uncovered))) ?? nil
        if isFirst, let at {
          try? await Task.sleep(for: .milliseconds(50))
          scroll.scrollTo(at, anchor: .center)
          onNote = at
        }
      }
    }
  }

  private func month(_ month: Rules.NoteMonthDrawn) -> some View {
    Section {
      ForEach(month.notes, id: \.id) { note in
        VStack(alignment: .leading, spacing: Look.space2) {
          if !note.reportLine.isEmpty {
            HStack(spacing: Look.space3) {
              Look.border.frame(height: 1)
              Text(note.reportLine).font(.system(size: Look.textXs, weight: .semibold)).fixedSize()
              Look.border.frame(height: 1)
            }
            .foregroundStyle(Look.text2)
          }
          NoteCard(note: note, name: writing.studentName, model: model, lines: 4, startsWhole: note.id == at)
            .focusable()
            .focused($onNote, equals: note.id)
        }
        .id(note.id)
      }
    } header: {
      HStack(spacing: Look.space2) {
        PartTitle(month.name, size: Look.textSm, level: .h3)
        Spacer(minLength: 0)
        Text(month.count).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
      }
      .padding(.vertical, 6)
      .background(Look.bg)
    }
  }
}
