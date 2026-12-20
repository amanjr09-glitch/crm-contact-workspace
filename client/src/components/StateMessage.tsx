import type { ReactNode } from 'react';

type Kind = 'empty' | 'error' | 'offline' | 'not-found';

/** What a screen reader says for each picture. */
const LABELS: Record<Kind, string> = {
  empty: 'Nothing found',
  error: 'Something broke',
  offline: 'No connection',
  'not-found': 'Not found',
};

interface Props {
  kind: Kind;
  title: string;
  description?: string;
  /** Buttons or links that get the user moving again, such as "Try again". */
  children?: ReactNode;
}

/**
 * The full-area message for when there is nothing to show: no results, a failed load,
 * no connection, or a contact that does not exist. A small drawing says which at a glance.
 */
export function StateMessage({ kind, title, description, children }: Props) {
  return (
    <div
      className="grid justify-items-center gap-1.5 px-4 py-14 text-center"
      role={kind === 'empty' ? 'status' : 'alert'}
    >
      <Illustration kind={kind} />
      <p className="mt-3 text-base font-semibold">{title}</p>
      {description && <p className="max-w-md text-muted-foreground">{description}</p>}
      {children && <div className="mt-3 flex flex-wrap justify-center gap-2">{children}</div>}
    </div>
  );
}

/**
 * The drawings, made of plain SVG shapes so they need no image files and follow the
 * light and dark themes. Each shares the same card-and-badge layout with a different mark.
 */
function Illustration({ kind }: { kind: Kind }) {
  return (
    <svg
      role="img"
      aria-label={LABELS[kind]}
      viewBox="0 0 160 120"
      width="160"
      height="120"
      fill="none"
      className="text-muted-foreground"
    >
      {/* A soft backdrop and a stack of two "cards" standing for the list. */}
      <ellipse cx="80" cy="104" rx="56" ry="7" className="fill-muted" />
      <rect x="34" y="22" width="92" height="64" rx="10" className="fill-muted" />
      <rect
        x="26"
        y="30"
        width="92"
        height="64"
        rx="10"
        className="fill-card stroke-border"
        strokeWidth="1.5"
      />
      {/* Placeholder lines: an avatar dot and two bars, like a row with nothing in it. */}
      <circle cx="44" cy="50" r="7" className="fill-muted" />
      <rect x="58" y="45" width="42" height="5" rx="2.5" className="fill-muted" />
      <rect x="58" y="54" width="28" height="4" rx="2" className="fill-muted" />
      <rect x="38" y="70" width="62" height="4" rx="2" className="fill-muted" />
      <rect x="38" y="79" width="44" height="4" rx="2" className="fill-muted" />

      {/* The badge in the corner carries the meaning. */}
      <circle cx="116" cy="34" r="20" className="fill-background stroke-border" strokeWidth="1.5" />
      <g stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round">
        {kind === 'empty' && (
          <>
            <circle cx="114" cy="32" r="7" />
            <path d="M119.5 37.5 125 43" />
          </>
        )}
        {kind === 'error' && (
          <g className="text-destructive" stroke="currentColor">
            <path d="M116 25v11" />
            <path d="M116 42.5v.01" />
          </g>
        )}
        {kind === 'offline' && (
          <>
            <path d="M105 31c6.5-6 15.5-6 22 0" />
            <path d="M109.5 36c4-3.5 9-3.5 13 0" />
            <path d="M116 42v.01" />
            <path d="M106 23l20 22" className="text-destructive" stroke="currentColor" />
          </>
        )}
        {kind === 'not-found' && (
          <>
            <circle cx="116" cy="30" r="5" />
            <path d="M107 44c1.5-5 5-7 9-7s7.5 2 9 7" />
            <path d="M103 21l26 26" className="text-destructive" stroke="currentColor" />
          </>
        )}
      </g>
    </svg>
  );
}
