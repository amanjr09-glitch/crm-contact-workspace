import type { CSSProperties } from 'react';
import { hueFor } from '../lib/format';
import { cn } from '../lib/utils';

/**
 * A small square mark for a company: its first letter on a colour worked out from the
 * name, so the same company always looks the same. The companies in this data are made
 * up, so there are no real logos to show.
 */
export function CompanyLogo({ name, className }: { name: string; className?: string }) {
  return (
    <span
      className={cn(
        'hue-logo grid size-5 shrink-0 place-items-center rounded-[5px] text-[0.625rem] font-semibold',
        className,
      )}
      style={{ '--hue': hueFor(name) } as CSSProperties}
      aria-hidden="true"
    >
      {name.trim()[0]?.toUpperCase()}
    </span>
  );
}
