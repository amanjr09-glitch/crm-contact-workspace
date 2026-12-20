export interface TextPart {
  text: string;
  match: boolean;
}

/**
 * Cuts `text` into pieces, flagging the pieces that match a word of the search.
 * Used to highlight what the user typed inside the table. Matching ignores capitals.
 */
export function splitMatches(text: string, search: string): TextPart[] {
  const words = search.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [{ text, match: false }];

  // Escape characters that mean something in a regular expression, such as ( and .
  const escaped = words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  // split() with a capture group keeps the matches: they land on the odd positions.
  return text
    .split(new RegExp(`(${escaped.join('|')})`, 'gi'))
    .map((part, index) => ({ text: part, match: index % 2 === 1 }))
    .filter((part) => part.text !== '');
}
