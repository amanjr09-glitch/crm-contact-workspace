import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

/** How many tags are written out before the rest are folded into "+N". */
export const MAX_TAGS_SHOWN = 3;

/** The "+N" that stands for the tags that did not fit. Its tooltip names them. */
export function MoreTags({ names }: { names: string[] }) {
  if (names.length === 0) return null;
  const list = names.join(', ');
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          className="rounded-md border px-1.5 text-xs text-muted-foreground outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50"
          aria-label={`${names.length} more ${names.length === 1 ? 'tag' : 'tags'}: ${list}`}
        >
          +{names.length}
        </button>
      </TooltipTrigger>
      <TooltipContent>{list}</TooltipContent>
    </Tooltip>
  );
}
