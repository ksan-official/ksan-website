// The same nickname rules as profiles_nickname_format in supabase/schema.sql.
// The database makes the final call; this lets the signup form explain a problem before sending anything.

// Invisible and look-alike blank characters, as Unicode code point ranges (same list as schema.sql).
const blockedRanges: ReadonlyArray<readonly [number, number]> = [
  [0x0000, 0x001f], // control characters
  [0x007f, 0x009f], // control characters
  [0x00a0, 0x00a0], // no-break space
  [0x00ad, 0x00ad], // soft hyphen
  [0x115f, 0x1160], // Hangul fillers
  [0x2000, 0x200f], // special spaces, zero-width characters, direction marks
  [0x2028, 0x202f], // line and paragraph separators, direction overrides
  [0x205f, 0x206f], // more invisible formatting characters
  [0x3000, 0x3000], // ideographic space
  [0x3164, 0x3164], // Hangul filler
  [0xfeff, 0xfeff], // zero-width no-break space
  [0xffa0, 0xffa0] // halfwidth Hangul filler
];

// Korean typed on some systems arrives in a decomposed form; NFC makes "운하산책" always the same text.
export function normalizeNickname(value: string) {
  return value.normalize("NFC").trim();
}

export function getNicknameProblem(nickname: string) {
  const characters = Array.from(nickname);
  if (characters.length < 2 || characters.length > 20) {
    return "닉네임은 2~20자로 입력해주세요.";
  }

  const hasBlockedCharacter = characters.some((character) => {
    const code = character.codePointAt(0) ?? 0;
    return blockedRanges.some(([from, to]) => code >= from && code <= to);
  });
  if (hasBlockedCharacter) {
    return "닉네임에 쓸 수 없는 문자가 있어요. 보이지 않는 문자나 특수 공백을 빼주세요.";
  }

  return null;
}
