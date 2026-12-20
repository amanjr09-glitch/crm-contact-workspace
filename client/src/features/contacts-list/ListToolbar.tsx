import { ArrowUpDown, Columns3, Search } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { SortField, SortOrder } from '../../api/types';
import { DebouncedInput } from '../../components/DebouncedInput';
import { COLUMNS, type ColumnKey } from './columns';
import { FilterPanel } from './FilterPanel';
import type { ListParams } from './listParams';

interface Props {
  params: ListParams;
  onChange: (changes: Partial<ListParams>) => void;
  /** The line under "All contacts", for example "420 contacts". */
  summary: ReactNode;
  hiddenColumns: Set<ColumnKey>;
  onToggleColumn: (column: ColumnKey) => void;
}

const SORT_OPTIONS = [
  { value: ':asc', label: 'No sort' },
  { value: 'name:asc', label: 'Name, A to Z' },
  { value: 'name:desc', label: 'Name, Z to A' },
  { value: 'company:asc', label: 'Company, A to Z' },
  { value: 'company:desc', label: 'Company, Z to A' },
  { value: 'createdAt:desc', label: 'Newest first' },
  { value: 'createdAt:asc', label: 'Oldest first' },
];

/**
 * The top of the list card. Left: the title and how many contacts match.
 * Right: search, filters and the column picker.
 */
export function ListToolbar(props: Props) {
  const { params, onChange } = props;

  // Pressing "/" anywhere outside a text field jumps to the search box.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const typing = (event.target as HTMLElement).closest('input, textarea, select');
      if (event.key !== '/' || typing) return;
      event.preventDefault();
      document.getElementById('search')?.focus();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3 p-4">
      <div className="mr-auto">
        <h2 className="font-semibold">All contacts</h2>
        <div className="text-xs text-muted-foreground" aria-live="polite">
          {props.summary}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full text-muted-foreground sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          <DebouncedInput
            id="search"
            type="search"
            aria-label="Search"
            placeholder="Search name, email or phone"
            className="pr-9 pl-9 text-foreground"
            value={params.q}
            onChange={(q) => onChange({ q })}
          />
          <kbd className="pointer-events-none absolute top-1/2 right-2 hidden -translate-y-1/2 rounded border bg-muted px-1.5 font-sans text-xs sm:block">
            /
          </kbd>
        </div>

        <FilterPanel params={params} onChange={onChange} />

        {/* On a phone the table has no header row to sort from, so a menu does it. */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="outline" className="md:hidden">
              <ArrowUpDown aria-hidden="true" />
              Sort
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuRadioGroup
              value={`${params.sort}:${params.order}`}
              onValueChange={(value) => {
                const [sort, order] = value.split(':') as [SortField | '', SortOrder];
                onChange({ sort, order });
              }}
            >
              {SORT_OPTIONS.map((option) => (
                <DropdownMenuRadioItem key={option.value} value={option.value}>
                  {option.label}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="outline" className="max-md:hidden">
              <Columns3 aria-hidden="true" />
              Columns
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {COLUMNS.map((column) => (
              <DropdownMenuCheckboxItem
                key={column.key}
                checked={!props.hiddenColumns.has(column.key)}
                onCheckedChange={() => props.onToggleColumn(column.key)}
                // Keep the menu open, so several columns can be switched in one go.
                onSelect={(event) => event.preventDefault()}
              >
                {column.label}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}
