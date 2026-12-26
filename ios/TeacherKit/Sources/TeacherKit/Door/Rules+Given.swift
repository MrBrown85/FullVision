/// Answers of the rules a screen makes one of too: a question put together from another's words, or a message about a save
/// the rules followed another way. `door-swift.mjs` gives a public init only to what a call takes.
extension Rules.Question {
  public static func of(title: String, message: String, yes: String, isDanger: Bool) -> Self {
    Self(title: title, message: message, yes: yes, isDanger: isDanger)
  }
}

extension Rules.WorkTold {
  public static func of(words: String, lasts: Double, change: Door.ChangeId?, isReturn: Bool) -> Self {
    Self(words: words, lasts: lasts, change: change, isReturn: isReturn)
  }
}

extension Rules.GraderTold {
  public static func of(words: String, lasts: Double, change: Door.ChangeId?) -> Self {
    Self(words: words, lasts: lasts, change: change)
  }
}

extension Rules.BulkOffer {
  public static func of(id: String, name: String) -> Self { Self(id: id, name: name) }
}

extension Rules.CalendarDone {
  public static func of(words: String, change: Door.ChangeId, title: String) -> Self {
    Self(words: words, change: change, title: title, piece: nil)
  }
}

extension Rules.PageLook {
  public static func of(photo: String, thumb: String) -> Self { Self(photo: photo, thumb: thumb) }
}

extension Rules.GraderShown {
  /// The page as it is, with these cards.
  public func with(_ cards: [Rules.GraderCard]) -> Self {
    Self(
      work: work, workFailed: workFailed, noWork: noWork, unsubmit: unsubmit, cell: cell, workCell: workCell,
      endsOn: endsOn, kind: kind, bar: bar, show: show, heading: heading, notHere: notHere, note: note,
      statuses: statuses, isLocked: isLocked, hasGroups: hasGroups, cards: cards, checklistsOpen: checklistsOpen,
      checklistWidth: checklistWidth, levelWords: levelWords, levelWordsWidth: levelWordsWidth,
      offersLevelWords: offersLevelWords, score: score, startsOnScore: startsOnScore, complete: complete, group: group,
      separateFrom: separateFrom, benchmark: benchmark, comment: comment, grade: grade, returning: returning,
      mayRevise: mayRevise, revision: revision, reflections: reflections, reportNote: reportNote, print: print)
  }
}
