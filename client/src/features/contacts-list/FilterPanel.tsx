import {
  ArrowLeft,
  Building2,
  CalendarDays,
  Check,
  ChevronRight,
  CircleAlert,
  ListFilter,
  Tag,
  type LucideIcon,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useCompanies, useTags } from '../../api/queries';
import { formatDate } from '../../lib/format';
import type { ListParams } from './listParams';

interface Props {
  params: ListParams;
  onChange: (changes: Partial<ListParams>) => void;
}

/** The panel shows either the list of filters ('menu') or one filter's own screen. */
type Step = 'menu' | 'tag' | 'company' | 'created' | 'missing';

/** What "no filter" looks like for everything this panel controls. */
const CLEARED = {
  tagId: '',
  company: '',
  createdFrom: '',
  createdTo: '',
  noEmail: false,
  noPhone: false,
};

/**
 * The Filters button and its panel, which works in two steps.
 * Step one lists what you can filter by, with the current value of each.
 * Step two is the screen for the one you clicked: a list to pick from, two dates, or
 * two switches. Like every other control, it only changes the URL.
 */
export function FilterPanel({ params, onChange }: Props) {
  const [step, setStep] = useState<Step>('menu');
  const tags = useTags();
  const companies = useCompanies();

  const tagName = tags.data?.find((tag) => tag.id === params.tagId)?.name;
  const { createdFrom, createdTo } = params;
  // The current value of each filter, shown on step one. Empty means "not filtering".
  const summaries: Record<Exclude<Step, 'menu'>, string> = {
    tag: params.tagId ? (tagName ?? '…') : '',
    company: params.company,
    created:
      createdFrom && createdTo
        ? `${formatDate(createdFrom)} to ${formatDate(createdTo)}`
        : createdFrom
          ? `From ${formatDate(createdFrom)}`
          : createdTo
            ? `Up to ${formatDate(createdTo)}`
            : '',
    missing: [params.noEmail && 'No email', params.noPhone && 'No phone']
      .filter(Boolean)
      .join(', '),
  };
  const activeCount = Object.values(summaries).filter(Boolean).length;

  /** Applies a choice from a pick list and goes back to step one. */
  function choose(changes: Partial<ListParams>) {
    onChange(changes);
    setStep('menu');
  }

  return (
    // Closing the panel resets it, so it always opens on step one.
    <Popover onOpenChange={(open) => !open && setStep('menu')}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline">
          <ListFilter aria-hidden="true" />
          Filters
          {activeCount > 0 && <Badge className="px-1.5">{activeCount}</Badge>}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        {step === 'menu' && (
          <div>
            <div className="border-b px-4 py-3">
              <p className="font-medium">Filters</p>
              <p className="text-xs text-muted-foreground">Choose what to filter the list by.</p>
            </div>
            <ul className="p-1.5">
              <FilterRow
                icon={Tag}
                label="Tag"
                value={summaries.tag}
                onClick={() => setStep('tag')}
              />
              <FilterRow
                icon={Building2}
                label="Company"
                value={summaries.company}
                onClick={() => setStep('company')}
              />
              <FilterRow
                icon={CalendarDays}
                label="Created"
                value={summaries.created}
                onClick={() => setStep('created')}
              />
              <FilterRow
                icon={CircleAlert}
                label="Missing details"
                value={summaries.missing}
                onClick={() => setStep('missing')}
              />
            </ul>
            <div className="border-t p-1.5">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="w-full justify-start"
                disabled={activeCount === 0}
                onClick={() => onChange(CLEARED)}
              >
                Reset all filters
              </Button>
            </div>
          </div>
        )}

        {step === 'tag' && (
          <StepScreen title="Tag" onBack={() => setStep('menu')}>
            <Command>
              <CommandInput placeholder="Find a tag" />
              <CommandList className="max-h-56">
                <CommandEmpty>No tag found.</CommandEmpty>
                <CommandGroup>
                  <Choice selected={!params.tagId} onSelect={() => choose({ tagId: '' })}>
                    Any tag
                  </Choice>
                  {tags.data?.map((tag) => (
                    <Choice
                      key={tag.id}
                      value={tag.name}
                      selected={params.tagId === tag.id}
                      onSelect={() => choose({ tagId: tag.id })}
                      detail={tag.contactCount.toLocaleString('en')}
                    >
                      {tag.name}
                    </Choice>
                  ))}
                </CommandGroup>
              </CommandList>
            </Command>
          </StepScreen>
        )}

        {step === 'company' && (
          <StepScreen title="Company" onBack={() => setStep('menu')}>
            {/* Command is a list with a search box on top that filters it as you type. */}
            <Command>
              <CommandInput placeholder="Find a company" />
              <CommandList className="max-h-56">
                <CommandEmpty>
                  {companies.isError ? 'Could not load companies.' : 'No company found.'}
                </CommandEmpty>
                <CommandGroup>
                  <Choice selected={!params.company} onSelect={() => choose({ company: '' })}>
                    Any company
                  </Choice>
                  {companies.data?.map((company) => (
                    <Choice
                      key={company}
                      value={company}
                      selected={params.company.toLowerCase() === company.toLowerCase()}
                      onSelect={() => choose({ company })}
                    >
                      {company}
                    </Choice>
                  ))}
                </CommandGroup>
              </CommandList>
            </Command>
          </StepScreen>
        )}

        {step === 'created' && (
          <StepScreen title="Created" onBack={() => setStep('menu')}>
            <div className="grid gap-3 p-4">
              <p className="text-xs text-muted-foreground">
                Show contacts added between two days. Either end can be left empty.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <div className="grid gap-1.5">
                  <Label htmlFor="created-from">Created from</Label>
                  <DateInput
                    id="created-from"
                    value={createdFrom}
                    max={createdTo || undefined}
                    onCommit={(day) => onChange({ createdFrom: day })}
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="created-to">Created to</Label>
                  <DateInput
                    id="created-to"
                    value={createdTo}
                    min={createdFrom || undefined}
                    onCommit={(day) => onChange({ createdTo: day })}
                  />
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="justify-self-start"
                disabled={!createdFrom && !createdTo}
                onClick={() => onChange({ createdFrom: '', createdTo: '' })}
              >
                Clear dates
              </Button>
            </div>
          </StepScreen>
        )}

        {step === 'missing' && (
          <StepScreen title="Missing details" onBack={() => setStep('menu')}>
            <div className="grid gap-3 p-4">
              <p className="text-xs text-muted-foreground">Find records that need filling in.</p>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="no-email"
                  checked={params.noEmail}
                  onCheckedChange={(checked) => onChange({ noEmail: checked === true })}
                />
                <Label htmlFor="no-email" className="font-normal">
                  No email
                </Label>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="no-phone"
                  checked={params.noPhone}
                  onCheckedChange={(checked) => onChange({ noPhone: checked === true })}
                />
                <Label htmlFor="no-phone" className="font-normal">
                  No phone
                </Label>
              </div>
            </div>
          </StepScreen>
        )}
      </PopoverContent>
    </Popover>
  );
}

/** One line of step one: an icon, the filter's name, and its current value if it has one. */
/**
 * A date box that keeps what is being typed to itself until it is a whole date.
 * While the year is typed, the browser reports "0002", then "0020", and so on. Sending each
 * of those to the URL re-rendered the box mid-keystroke, and the year never got past one digit.
 */
function DateInput(props: {
  id: string;
  value: string;
  min?: string;
  max?: string;
  onCommit: (day: string) => void;
}) {
  const { value, onCommit, ...rest } = props;
  const [draft, setDraft] = useState(value);
  // When the filter changes from outside (Clear dates, a removed chip), show the new value.
  const [lastValue, setLastValue] = useState(value);
  if (value !== lastValue) {
    setLastValue(value);
    setDraft(value);
  }

  return (
    <Input
      {...rest}
      type="date"
      value={draft}
      onChange={(event) => {
        const day = event.target.value;
        setDraft(day);
        // Empty clears the filter. A year before 1000 is still being typed.
        if (day === '' || day >= '1000') onCommit(day);
      }}
    />
  );
}

function FilterRow(props: { icon: LucideIcon; label: string; value: string; onClick: () => void }) {
  return (
    <li>
      <button
        type="button"
        className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left outline-none hover:bg-accent focus-visible:bg-accent"
        onClick={props.onClick}
      >
        <props.icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span>{props.label}</span>
        <span className="ml-auto truncate pl-3 text-xs text-muted-foreground">{props.value}</span>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </button>
    </li>
  );
}

/** The frame of step two: a back button, the filter's name, then its controls. */
function StepScreen(props: { title: string; onBack: () => void; children: ReactNode }) {
  return (
    <div>
      <div className="flex items-center gap-1 border-b p-1.5">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Back to all filters"
          onClick={props.onBack}
        >
          <ArrowLeft aria-hidden="true" />
        </Button>
        <p className="font-medium">{props.title}</p>
      </div>
      {props.children}
    </div>
  );
}

/** One entry of a pick list, with a tick when it is the current choice. */
function Choice(props: {
  value?: string;
  selected: boolean;
  onSelect: () => void;
  detail?: string;
  children: ReactNode;
}) {
  return (
    <CommandItem value={props.value} onSelect={props.onSelect}>
      {props.children}
      {props.detail && (
        <span className="text-xs text-muted-foreground tabular-nums">{props.detail}</span>
      )}
      {props.selected && <Check className="ml-auto" aria-hidden="true" />}
    </CommandItem>
  );
}
