// Only the new data layer keeps one teacher's work while another is signed in, so only door/keptTooLong.ts has any to let go.
export async function letOldWorkGo(_isRight?: () => Promise<boolean>): Promise<void> {
  // Nothing is kept.
}
