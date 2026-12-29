import SwiftUI
import TeacherKit

private typealias Labels = Rules.ClassSettingsReflectLabels

/// See Answers: a reflection counted for the class, or one student's whole
/// (features/class-settings/web/SeeAnswers.tsx).
struct AnswersView: View {
  let model: ReflectModel
  let id: String
  let className: String
  @State private var state = Rules.AnswersState.reading
  @State private var now: Rules.AnswersNow?
  @State private var sheet: [Rules.SheetSection] = []
  @State private var isByStudent = false
  @State private var picked: Door.StudentId?
  @Environment(\.printPanel) private var printPanel

  private struct Asked: Equatable {
    let version: Int
    let student: Door.StudentId?
  }

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space4) {
      Button(Labels.back) { model.answersTo = nil }.buttonStyle(.blueWords)
      if let now {
        head(now)
        if isByStudent { byStudent(now) } else { summary(now) }
      } else {
        Text(state == .gone ? Labels.noLongerHere : Labels.reading)
      }
    }
    .font(.system(size: Look.textBase))
    .task { try? await model.desk.door.askForAnswers(model.classId) }
    .task(id: Asked(version: model.desk.version, student: picked)) { await read() }
  }

  private func read() async {
    let rules = model.desk.door.rules
    guard let state = try? await rules.readAnswersState(model.classId, id: id) else { return }
    let now = (try? await rules.readAnswers(model.classId, id: id)) ?? nil
    let student = picked ?? now?.answered.first ?? now?.students.first?.id
    var sheet: [Rules.SheetSection] = []
    if let student { sheet = (try? await rules.readAnswerSheet(model.classId, id: id, studentId: student)) ?? [] }
    if !Task.isCancelled { (self.state, self.now, self.sheet) = (state, now, sheet) }
  }

  private func student(_ now: Rules.AnswersNow) -> Rules.NamedStudent? {
    let id = picked ?? now.answered.first
    return now.students.first { $0.id == id } ?? now.students.first
  }

  private func head(_ now: Rules.AnswersNow) -> some View {
    HStack(alignment: .top) {
      VStack(alignment: .leading, spacing: 2) {
        Text(now.title).font(.system(size: Look.textLg, weight: .semibold)).accessibilityAddTraits(.isHeader)
        Hint(now.says)
      }
      Spacer(minLength: 0)
      Segments(now.title, selection: $isByStudent) {
        Text(Labels.summary).tag(false)
        Text(Labels.byStudent).tag(true)
      }
      .labelsHidden().fixedSize()
      Button(Labels.print) { print(now) }
    }
  }

  // MARK: Summary

  @ViewBuilder private func summary(_ now: Rules.AnswersNow) -> some View {
    if !now.students.isEmpty {
      if now.missing.isEmpty {
        Text(Labels.everyone).bold()
      } else {
        AnswerNames(
          lead: "\(Labels.notAnswered) (\(now.missing.count)):", students: now.missing, open: model.openStudent)
      }
    }
    ForEach(Array(now.sections.enumerated()), id: \.offset) { _, section in
      if !section.title.isEmpty { Text(section.title).font(.system(size: Look.textLg, weight: .semibold)) }
      if section.questions.isEmpty { Text(Labels.noQuestions) }
      ForEach(section.questions, id: \.id) { question in
        AnsweredCard(question: question, open: model.openStudent).padding(Look.space4).modifier(Paper())
      }
    }
  }

  // MARK: By Student

  @ViewBuilder private func byStudent(_ now: Rules.AnswersNow) -> some View {
    if let student = student(now), let at = now.students.firstIndex(of: student) {
      HStack(spacing: Look.space2) {
        Button(Labels.previous) { picked = now.students[at - 1].id }.disabled(at == 0)
        HousePicker(
          Labels.student,
          selection: Binding {
            student.id
          } set: {
            picked = $0
          }
        ) {
          ForEach(now.students) {
            Text(now.answered.contains($0.id) ? $0.name : "\($0.name) · \(Labels.notAnswered)").tag($0.id)
          }
        }
        .labelsHidden().fixedSize()
        Button(Labels.next) { picked = now.students[at + 1].id }.disabled(at + 1 == now.students.count)
        Hint("\(at + 1) of \(now.students.count)")
        Button("Open \(student.name)’s Page") { model.openStudent(student.id) }.buttonStyle(.blueWords)
      }
      VStack(alignment: .leading, spacing: Look.space4) {
        ForEach(Array(sheet.enumerated()), id: \.offset) { _, section in
          SheetHead(section: section)
          ForEach(section.lines, id: \.id) { SheetLineView(line: $0) }
        }
      }
      .padding(Look.space5)
      .modifier(Paper())
    } else {
      Text(Labels.noStudents)
    }
  }

  // MARK: Paper

  private func print(_ now: Rules.AnswersNow) {
    var blocks: [AnyView] = [
      AnyView(
        VStack(alignment: .leading, spacing: 2) {
          Text(now.title).font(.system(size: 18, weight: .bold))
          Text(className)
        })
    ]
    let who = isByStudent ? student(now) : nil
    if let who {
      blocks.append(AnyView(Text(who.name).bold()))
      for section in sheet {
        blocks.append(AnyView(SheetHead(section: section)))
        blocks += section.lines.map { AnyView(SheetLineView(line: $0)) }
      }
    } else {
      blocks.append(AnyView(Text(now.says)))
      if !now.missing.isEmpty {
        let names = now.missing.map(\.name).joined(separator: ", ")
        blocks.append(AnyView(Text("\(Labels.notAnswered) (\(now.missing.count)): \(names)")))
      }
      for section in now.sections {
        if !section.title.isEmpty { blocks.append(AnyView(Text(section.title).font(.system(size: 14, weight: .bold)))) }
        blocks += section.questions.map { AnyView(AnsweredCard(question: $0, open: nil)) }
      }
    }
    let name = [now.title, who?.name ?? Labels.summary, className].joined(separator: " – ")
    let pdf = PagesPaper.pdf(flowing: blocks)
    Task { await PagesPaper.print(pdf, named: name, in: printPanel) }
  }
}

private struct SheetHead: View {
  let section: Rules.SheetSection

  var body: some View {
    if !section.title.isEmpty { Text(section.title).font(.system(size: 14, weight: .semibold)) }
    if !section.sent.isEmpty { Hint(section.sent) }
  }
}

private struct SheetLineView: View {
  let line: Rules.SheetLine

  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      Text(line.title).fontWeight(.semibold)
      if line.isPrivate { Hint(Labels.privateNote) }
      if !line.subtitle.isEmpty { Hint(line.subtitle) }
      ForEach(Array(line.lines.enumerated()), id: \.offset) { _, words in
        Text(words).foregroundStyle(line.isAnswered ? Look.text : Look.text2)
      }
    }
    .fixedSize(horizontal: false, vertical: true)
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

/// Students by name, each the way to their page.
private struct AnswerNames: View {
  let lead: String
  let students: [Rules.NamedStudent]
  /// Nil on paper: names are only words.
  let open: ((Door.StudentId) -> Void)?

  var body: some View {
    Wrapping(across: Look.space2, down: 2) {
      Text(lead).bold()
      ForEach(students) { student in
        if let open {
          Button(student.name) { open(student.id) }.buttonStyle(.blueWords)
        } else {
          Text(student.name)
        }
      }
    }
  }
}

/// A question counted for the class. A bar or a number pressed says who (features/class-settings/web/AnswerCharts.tsx).
private struct AnsweredCard: View {
  let question: Rules.AnsweredQuestion
  let open: ((Door.StudentId) -> Void)?
  /// The bar or number pressed, by name.
  @State private var picked = ""
  @State private var isAll = false

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      Text(question.title).fontWeight(.semibold).fixedSize(horizontal: false, vertical: true)
      if question.isPrivate { Hint(Labels.privateNote) }
      if !question.subtitle.isEmpty { Hint(question.subtitle) }
      if !question.count.isEmpty { Hint(question.count) }
      if question.kind != .heading {
        if question.isAnswered { answers } else { Hint(Labels.noAnswersYet) }
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  @ViewBuilder private var answers: some View {
    ForEach(Array(question.parts.enumerated()), id: \.offset) { at, part in
      if !part.name.isEmpty { Text(part.name).bold() }
      if question.kind == .order { order(part) } else { bars(part, at) }
      if !part.said.isEmpty {
        if !part.saidAs.isEmpty { Hint(part.saidAs) }
        said(part.said)
      }
    }
    if question.kind == .grid { grid }
    if open != nil {
      if question.kind == .grid { Hint(Labels.aboutGrid) }
      if [.bars, .cores].contains(question.kind), picked.isEmpty { Hint(Labels.pressBar) }
    }
    if question.kind == .order { Hint(Labels.aboutOrder) }
  }

  @ViewBuilder private func who(_ bar: Rules.AnswerBar, _ name: String) -> some View {
    if bar.students.isEmpty {
      Text("\(Text("\(name) (0):").bold()) \(Labels.noOne)")
    } else {
      AnswerNames(lead: "\(name) (\(bar.students.count)):", students: bar.students, open: open)
    }
  }

  private func flip(_ key: String) { picked = picked == key ? "" : key }

  private func bars(_ part: Rules.AnswerPart, _ at: Int) -> some View {
    let most = max(1, part.bars.map(\.students.count).max() ?? 1)
    return VStack(alignment: .leading, spacing: 4) {
      ForEach(part.bars, id: \.name) { bar in
        let count = bar.students.count
        let key = "\(at)|\(bar.name)"
        Button {
          flip(key)
        } label: {
          HStack(spacing: Look.space2) {
            Text(bar.name).frame(width: 180, alignment: .leading)
            GeometryReader { room in
              Capsule().fill(Look.active).frame(width: room.size.width * CGFloat(count) / CGFloat(most))
            }
            .frame(height: 10)
            Text("\(count)").monospacedDigit().frame(width: 28, alignment: .trailing)
          }
          .contentShape(.rect)
        }
        .buttonStyle(.bare)
        .allowsHitTesting(open != nil)
        .accessibilityLabel("\(bar.name): \(count) \(count == 1 ? "student" : "students")")
        if picked == key { who(bar, bar.name) }
      }
    }
  }

  private func order(_ part: Rules.AnswerPart) -> some View {
    ForEach(Array(part.bars.enumerated()), id: \.element.name) { at, bar in
      HStack(spacing: Look.space2) {
        Text("\(at + 1). \(bar.name)")
        if open != nil, !bar.students.isEmpty {
          Button("first for \(bar.students.count)") { flip(bar.name) }.buttonStyle(.blueWords)
        } else {
          Hint("first for \(bar.students.count)")
        }
      }
      if picked == bar.name { who(bar, "\(bar.name) first") }
    }
  }

  @ViewBuilder private var grid: some View {
    Grid(horizontalSpacing: 4, verticalSpacing: 4) {
      GridRow {
        Color.clear.frame(width: 1, height: 1)
        ForEach(question.columns, id: \.self) { Hint($0) }
      }
      ForEach(question.rows, id: \.statement) { row in
        GridRow {
          Text(row.statement).gridColumnAlignment(.leading)
          ForEach(row.cells, id: \.name) { cell in
            let key = "\(row.statement): \(cell.name)"
            Button {
              flip(key)
            } label: {
              Text("\(cell.students.count)").monospacedDigit()
                .foregroundStyle(cell.shade > 4 ? Look.onFill : Look.text)
                .frame(minWidth: 52, minHeight: 28)
                .background(Look.active.opacity(cell.shade / 6), in: .rect(cornerRadius: 4))
                .contentShape(.rect)
            }
            .buttonStyle(.bare)
            .allowsHitTesting(open != nil)
            .accessibilityLabel("\(row.statement), \(cell.name): \(cell.students.count)")
          }
        }
      }
    }
    ForEach(question.rows, id: \.statement) { row in
      ForEach(row.cells.filter { picked == "\(row.statement): \($0.name)" }, id: \.name) { who($0, picked) }
    }
  }

  /// The three newest first. On paper, all of it.
  @ViewBuilder private func said(_ said: [Rules.AnswerSaid]) -> some View {
    ForEach(Array((isAll || open == nil ? said : Array(said.prefix(3))).enumerated()), id: \.offset) { _, each in
      HStack(alignment: .firstTextBaseline, spacing: Look.space2) {
        if let open {
          Button(each.student.name) { open(each.student.id) }.buttonStyle(.blueWords)
        } else {
          Text(each.student.name).bold()
        }
        Text(each.words).fixedSize(horizontal: false, vertical: true)
      }
    }
    if open != nil, said.count > 3 {
      Button(isAll ? Labels.showFewer : "See All \(said.count)") { isAll.toggle() }.buttonStyle(.blueWords)
    }
  }
}
