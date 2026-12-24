/// Answers of the rules a screen makes one of too: a question put together from another's words, or a message about a save
/// the rules followed another way.
extension Rules.Question {
  public init(title: String, message: String, yes: String, isDanger: Bool) {
    (self.title, self.message, self.yes, self.isDanger) = (title, message, yes, isDanger)
  }
}

extension Rules.WorkTold {
  public init(words: String, lasts: Double, change: Door.ChangeId?, isReturn: Bool) {
    (self.words, self.lasts, self.change, self.isReturn) = (words, lasts, change, isReturn)
  }
}

extension Rules.BulkOffer {
  public init(id: String, name: String) { (self.id, self.name) = (id, name) }
}
