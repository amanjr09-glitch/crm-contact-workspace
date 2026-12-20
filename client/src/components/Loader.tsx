import { LoaderCircle } from 'lucide-react';

/** A centred spinner for a part of the screen that is still loading. `label` is read out. */
export function Loader({ label }: { label: string }) {
  return (
    <div
      className="grid flex-1 place-content-center justify-items-center gap-2 p-10 text-muted-foreground"
      role="status"
      aria-label={label}
    >
      <LoaderCircle className="size-6 animate-spin" aria-hidden="true" />
      <span className="text-sm">{label}…</span>
    </div>
  );
}
