/** Words the product rules ban from the screen: the user should never meet editing-software jargon. */
// "Layers" itself is allowed: the left panel's list of objects is called that (James, 2026-12-02)
export const BANNED_WORDS = /keyframe|easing|b[eé]zier|timeline|layer(?!s)|float/i

/** Returns the banned words found in a piece of screen text (empty when it is clean). */
export function bannedWordsIn(text: string): string[] {
  return text.match(new RegExp(BANNED_WORDS.source, 'gi')) ?? []
}
