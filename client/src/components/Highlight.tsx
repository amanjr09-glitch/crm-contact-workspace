import { splitMatches } from '../lib/highlight';

/** Shows `text` with the parts that match the search marked in yellow. */
export function Highlight({ text, search }: { text: string | null; search: string }) {
  if (!text) return null;
  return splitMatches(text, search).map((part, index) =>
    part.match ? (
      <mark key={index} className="rounded-xs bg-yellow-100 text-inherit dark:bg-yellow-400/25">
        {part.text}
      </mark>
    ) : (
      part.text
    ),
  );
}
