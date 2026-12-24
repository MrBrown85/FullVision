// The line under the questions shown in the Inbox.

/** "+ 2 More Questions", or with none shown "3 Questions From Students →". '' when they are all shown. */
export function moreQuestions(count: number, shown: number): string {
  const [more, words] = [count - shown, (many: number) => (many === 1 ? 'Question' : 'Questions')];
  if (!shown) return count ? `${count} ${words(count)} From Students →` : '';
  return more > 0 ? `+ ${more} More ${words(more)}` : '';
}
