import { useRef, useState, type ReactNode } from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '../lib/utils';

interface Props {
  /** The full text, shown in the tooltip. */
  text: string;
  /** What to draw in the cell, when it is more than the plain text (highlighted matches). */
  children?: ReactNode;
  /** Sets how wide the text may be before it is cut, for example "max-w-56". */
  className?: string;
}

/**
 * One line of text that ends in "…" when it does not fit. Hovering a cut-off text shows
 * all of it in a tooltip; text that fits gets no tooltip.
 */
export function Truncate({ text, children, className }: Props) {
  const [open, setOpen] = useState(false);
  const element = useRef<HTMLSpanElement>(null);

  /** The text is cut off when it is wider than the box it sits in. */
  const isCut = () =>
    element.current !== null && element.current.scrollWidth > element.current.clientWidth;

  return (
    <Tooltip open={open} onOpenChange={(next) => setOpen(next && isCut())}>
      <TooltipTrigger asChild>
        <span ref={element} className={cn('block truncate', className)}>
          {children ?? text}
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-80 break-words">{text}</TooltipContent>
    </Tooltip>
  );
}
