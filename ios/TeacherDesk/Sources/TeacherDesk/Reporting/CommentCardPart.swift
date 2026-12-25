import SwiftUI
import TeacherKit

private typealias Labels = Rules.ReportingLabels

/// The Teacher Comment: this report's, to write, and the ones before it, to read
/// (features/reporting/web/CommentCard.tsx).
struct CommentCard: View {
  let shown: Rules.CommentStudent
  let writing: Rules.WritingShown
  let model: WriteCommentsModel

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      HStack(spacing: Look.space3) {
        PartTitle(Labels.teacherComment, size: Look.textMd)
        Spacer(minLength: 0)
        if model.card?.earlier.isEmpty != false { generate }
      }
      if let card = model.card {
        if !card.tabs.isEmpty || !card.approved.isEmpty { top(card) }
        if card.earlier.isEmpty { thisReport } else { earlier(card) }
      }
      if let at = model.visit.owning, let place = model.place {
        OwnBox(place: place, start: .comment(at), model: model) { model.visit.owning = nil }.id(at)
      }
    }
    .font(.system(size: Look.textBase))
    .padding(Look.space4)
    .frame(maxWidth: .infinity, alignment: .leading)
    .modifier(Paper())
    .spoken(model.isCopied ? Labels.copied : nil)
  }

  /// Generate was pressed, with nothing to draft from.
  private var isNothing: Bool { model.visit.isAsked && !writing.noMarks.isEmpty }

  @ViewBuilder private var generate: some View {
    let isAgain = !writing.words.isEmpty
    let press = {
      model.visit.isAsked = true
      _ = model.press { rules, place in try await rules.commentGenerated(place) }
    }
    if isAgain {
      Button(Labels.generateAgain, action: press).help(Labels.generateAgainTip)
    } else {
      Button(Labels.generate, action: press).help(Labels.generateTip).buttonStyle(.borderedProminent)
    }
  }

  private func top(_ card: Rules.CommentOnCard) -> some View {
    Wrapping(across: 10, down: Look.space1) {
      if !card.tabs.isEmpty {
        Picker(Labels.report, selection: tab(card)) { ForEach(card.tabs) { Text($0.name).tag($0.id) } }
          .pickerStyle(.segmented)
          .labelsHidden()
          .fixedSize()
      }
      if !card.approved.isEmpty { WordChip(card.approved, .done, tip: Labels.approvedTip) }
    }
  }

  private func tab(_ card: Rules.CommentOnCard) -> Binding<String> {
    Binding {
      card.chosen
    } set: { tab in
      Task {
        await model.endTyping(isKept: true)
        model.tab = tab
      }
    }
  }

  @ViewBuilder private func earlier(_ card: Rules.CommentOnCard) -> some View {
    Text(card.earlier)
    ForEach(card.paragraphs.indices, id: \.self) {
      Text(card.paragraphs[$0])
        .font(.system(size: Look.textLg))
        .lineSpacing(5)
        .textSelection(.enabled)
        .fixedSize(horizontal: false, vertical: true)
    }
  }

  @ViewBuilder private var thisReport: some View {
    if !writing.changed.isEmpty { ApprovedChanges(writing: writing, model: model) }
    if let basis = writing.basis { BasisBar(basis: basis, model: model) }
    if !writing.alike.isEmpty {
      NoticeLine(words: writing.alike) {
        Button(Labels.showBoth) { model.sheet = .both }.help(writing.alikeTip)
      }
    }
    if isNothing {
      Text(writing.noMarks)
        .font(.system(size: Look.textSm))
        .fixedSize(horizontal: false, vertical: true)
        .padding(.horizontal, Look.space3)
        .padding(.vertical, Look.space2)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Look.bg, in: .rect(cornerRadius: 9))
    }
    words
    if !writing.rated.isEmpty, model.visit.typing == nil {
      WordChip(writing.rated, .warn).frame(maxWidth: .infinity)
    }
    if let note = writing.habitNote {
      NoticeLine(words: note.words) {
        Button(note.rateIt) { model.does { try await $0.habitRated($1, key: "completes", rating: note.lower) } }
        Button(Labels.keepIt) { model.does { try await $0.habitNoteKept($1) } }
      }
    }
    if !writing.words.isEmpty || model.visit.typing != nil { foot }
  }

  @ViewBuilder private var words: some View {
    let typing = model.visit.typing
    if writing.words.isEmpty, typing == nil {
      Button {
        model.beginTyping("")
      } label: {
        VStack(spacing: 6) {
          Text(Labels.noComment).font(.system(size: Look.textMd, weight: .bold))
          if !isNothing { Text(Labels.noCommentHint).font(.system(size: Look.textSm)).multilineTextAlignment(.center) }
        }
        .padding(22)
        .frame(maxWidth: .infinity)
        .contentShape(.rect)
        .overlay {
          RoundedRectangle(cornerRadius: Look.radius).strokeBorder(Look.border, style: StrokeStyle(dash: [4]))
        }
      }
      .buttonStyle(.plain)
    } else {
      CommentWords(writing: writing, model: model, lit: model.visit.lit, picked: model.visit.picked)
        .padding(.horizontal, Look.space3)
        .padding(.vertical, 10)
        .background(Look.surface, in: .rect(cornerRadius: 9))
        .overlay {
          RoundedRectangle(cornerRadius: 9)
            .strokeBorder(typing == nil ? Look.border : Look.activeFill, lineWidth: typing == nil ? 1 : 2)
        }
      if let at = typing?.own {
        Button(Labels.addToMyBank) {
          Task {
            await model.endTyping(isKept: true)
            model.visit.owning = at
          }
        }
        .help(Labels.addToMyBankTip)
      }
    }
  }

  private var foot: some View {
    HStack(spacing: Look.space2) {
      Text(writing.length)
      Spacer(minLength: 0)
      Button(Labels.commentBank) { model.openBank() }.help(Labels.commentBankTip)
      Button(
        model.isCopied ? Labels.copied : Labels.copy, systemImage: model.isCopied ? "checkmark" : "doc.on.doc"
      ) { model.copy() }
      .keyboardShortcut("c", modifiers: [.command, .shift])
      .help(Labels.copyTip)
    }
  }
}

/// Something to look at, with what can be done about it.
struct NoticeLine<Buttons: View>: View {
  let words: String
  @ViewBuilder let buttons: Buttons

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      Text(words).fixedSize(horizontal: false, vertical: true)
      HStack(spacing: Look.space3) { buttons }.buttonStyle(.plain).fontWeight(.bold)
    }
    .onAppear { AccessibilityNotification.Announcement(words).post() }
    .spoken(words)
    .font(.system(size: Look.textSm))
    .foregroundStyle(Look.noticeText)
    .padding(.horizontal, Look.space3)
    .padding(.vertical, Look.space2)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(Look.noticeBg, in: .rect(cornerRadius: 9))
    .spoken(words)
  }
}

/// An approved comment that no longer matches: what changed since, and what is true now.
private struct ApprovedChanges: View {
  let writing: Rules.WritingShown
  let model: WriteCommentsModel

  var body: some View {
    NoticeLine(words: writing.changed) {}
    ForEach(writing.changes, id: \.change.before) {
      ChangeCard(drawn: $0, isApproved: writing.isApproved, model: model)
    }
    if !writing.changes.isEmpty {
      Text(Labels.clearsApproval).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
        .fixedSize(horizontal: false, vertical: true)
    }
  }
}

/// What a sentence says, what is true now, and the teacher's choice of the two.
struct ChangeCard: View {
  let drawn: Rules.ChangeDrawn
  let isApproved: Bool
  let model: WriteCommentsModel
  @FocusState private var hasKeyboard: Bool

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      line(isApproved ? Labels.approved : Labels.written) {
        Text(drawn.change.before).strikethrough().foregroundStyle(Look.text2)
      }
      line(Labels.nowTrue) {
        if drawn.now.isEmpty {
          Text(Labels.bestLeftOut).foregroundStyle(Look.text2)
        } else {
          Text(drawn.now).padding(.horizontal, Look.space1).background(Look.activeLight, in: .rect(cornerRadius: 4))
        }
      }
      if !drawn.note.isEmpty { Text(drawn.note).font(.system(size: Look.textSm)).foregroundStyle(Look.text2) }
      HStack(spacing: Look.space2) {
        Spacer(minLength: 0)
        Button(isApproved ? Labels.keepAsApproved : Labels.keepAsWritten) {
          model.does { try await $0.changeKept($1, change: drawn.change) }
        }
        .help(isApproved ? Labels.keepAsApprovedTip : Labels.keepAsWrittenTip)
        .focused($hasKeyboard)
        Button(drawn.isGrade ? Labels.removeIt : Labels.useNew) {
          model.press { try await $0.changeTaken($1, change: drawn.change) }
        }
        .buttonStyle(.borderedProminent)
        .help(drawn.isGrade ? Labels.removeItTip : isApproved ? Labels.useNewApprovedTip : Labels.useNewTip)
      }
      .padding(.top, Look.space1)
    }
    .font(.system(size: Look.textMd))
    .fixedSize(horizontal: false, vertical: true)
    .padding(.horizontal, Look.space3)
    .padding(.vertical, 10)
    .background(Look.surface, in: .rect(cornerRadius: 10))
    .overlay { RoundedRectangle(cornerRadius: 10).strokeBorder(Look.score2) }
    .overlay {
      if model.visit.settling == "sentence" { RoundedRectangle(cornerRadius: 10).stroke(Look.active, lineWidth: 2) }
    }
    .onChange(of: model.visit.settling) { _, now in if now == "sentence" { hasKeyboard = true } }
    .id("settle")
  }

  private func line(_ label: String, @ViewBuilder _ words: () -> some View) -> some View {
    HStack(alignment: .firstTextBaseline, spacing: 10) {
      Text(label).font(.system(size: Look.textXs)).foregroundStyle(Look.text2).frame(width: 70, alignment: .leading)
      words()
      Spacer(minLength: 0)
    }
  }
}
