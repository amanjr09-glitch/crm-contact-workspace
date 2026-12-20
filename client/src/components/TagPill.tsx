import type { CSSProperties, ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { hueFor } from '../lib/format';

interface Props {
  name: string;
  /** In the table a tag is just a dot and its name. Elsewhere it is an outlined badge. */
  plain?: boolean;
  /** An optional remove button placed after the name. */
  children?: ReactNode;
}

/** A tag: a small dot in the tag's own colour, then its name. */
export function TagPill({ name, plain, children }: Props) {
  const dot = (
    <span
      className="hue-dot size-1.5 shrink-0 rounded-full"
      style={{ '--hue': hueFor(name) } as CSSProperties}
      aria-hidden="true"
    />
  );

  if (plain) {
    return (
      <li className="inline-flex items-center gap-1.5 whitespace-nowrap">
        {dot}
        {name}
      </li>
    );
  }
  return (
    <li>
      <Badge variant="outline" className="gap-1.5 rounded-md font-normal">
        {dot}
        {name}
        {children}
      </Badge>
    </li>
  );
}
