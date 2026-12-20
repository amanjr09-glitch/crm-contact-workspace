import { FlaskConical } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useSimulatorTarget } from '../../lib/simulatorTarget';
import { SimulatorPanel } from './SimulatorPanel';

/**
 * The round button floating at the bottom right. It opens the simulator in a
 * panel that sits beside the page instead of covering it, so the contact list stays
 * visible and you can watch the row change while the simulator runs.
 */
export function SimulatorFab() {
  // The contact the current screen offered. There may be none yet, or the list may have
  // failed to load: the button stays, because the simulator is how you switch a simulated
  // failure back off.
  const contact = useSimulatorTarget();

  return (
    <Popover>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button
              type="button"
              size="icon-lg"
              className="fixed right-6 bottom-6 z-30 size-12 rounded-full shadow-lg"
              aria-label="Open the simulator"
            >
              <FlaskConical className="size-5" aria-hidden="true" />
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent side="left">Simulator: bad network, teammates, conflicts</TooltipContent>
      </Tooltip>
      <PopoverContent
        side="top"
        align="end"
        sideOffset={12}
        aria-label="Simulator"
        className="max-h-[75vh] w-[min(27rem,calc(100vw-2rem))] overflow-y-auto p-0"
        // Clicking the table behind the panel should not close it mid-demonstration.
        onInteractOutside={(event) => event.preventDefault()}
      >
        {/* The key restarts the simulator when it is pointed at a different contact. */}
        <SimulatorPanel key={contact?.id} contact={contact} />
      </PopoverContent>
    </Popover>
  );
}
