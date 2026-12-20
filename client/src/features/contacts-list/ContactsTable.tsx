import {
  ArrowDown,
  ArrowDownAZ,
  ArrowDownZA,
  ArrowUp,
  CalendarArrowDown,
  CalendarArrowUp,
  Check,
  ChevronsUpDown,
  CircleOff,
  Copy,
  Ellipsis,
  EyeOff,
  Pencil,
  Trash2,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { Contact, SortField, SortOrder } from '../../api/types';
import { CompanyLogo } from '../../components/CompanyLogo';
import { ContactAvatar } from '../../components/ContactAvatar';
import { Highlight } from '../../components/Highlight';
import { MAX_TAGS_SHOWN, MoreTags } from '../../components/MoreTags';
import { TagPill } from '../../components/TagPill';
import { Truncate } from '../../components/Truncate';
import { notInDemo } from '../../lib/demo';
import { formatDate } from '../../lib/format';
import { useChangeNote, useJustChanged } from '../../lib/liveChanges';
import { cn } from '../../lib/utils';
import type { ColumnKey } from './columns';
import { QuickAddField, QuickAddTag } from './QuickAdd';

interface Props {
  contacts: Contact[];
  selected: Set<string>;
  onSelectedChange: (selected: Set<string>) => void;
  /** '' while no sort is chosen. */
  sort: SortField | '';
  order: SortOrder;
  onSortChange: (sort: SortField | '', order: SortOrder) => void;
  hiddenColumns: Set<ColumnKey>;
  onHideColumn: (column: ColumnKey) => void;
  /** The current search text, highlighted wherever it appears in a row. */
  search: string;
  /** True while a new page is loading and the old one is still on screen. */
  isStale: boolean;
}

/**
 * One page of contacts. On a phone the CSS in index.css turns each row into a card, and
 * the `data-label` attributes become the labels inside it.
 */
export function ContactsTable(props: Props) {
  const { contacts, selected, onSelectedChange, isStale, search } = props;
  const listSearch = useLocation().search;
  const allSelected = contacts.every((contact) => selected.has(contact.id));
  const shows = (column: ColumnKey) => !props.hiddenColumns.has(column);
  const changedFields = useChangedFields(contacts);
  /** The attributes that turn a value yellow while it counts as just changed. */
  const mark = (id: string, field: Field) =>
    changedFields[id]?.includes(field) ? { 'data-changed': '', className: 'live-cell' } : {};

  function toggle(id: string) {
    const next = new Set(selected);
    if (!next.delete(id)) next.add(id);
    onSelectedChange(next);
  }

  /** One column header: its label is a button that opens the header's menu. */
  function header(label: string, options: { sortBy?: SortField; hide?: ColumnKey }) {
    return (
      <HeaderMenu
        label={label}
        sortBy={options.sortBy}
        sort={props.sort}
        order={props.order}
        onSortChange={props.onSortChange}
        onHide={options.hide && (() => props.onHideColumn(options.hide!))}
      />
    );
  }

  return (
    <Table
      className={cn('contacts-table transition-opacity', isStale && 'opacity-55')}
      aria-busy={isStale}
    >
      <TableHeader className="sticky top-0 z-10 bg-muted">
        <TableRow className="hover:bg-transparent [&>th]:text-muted-foreground">
          <TableHead className="w-10 pl-4">
            <Checkbox
              aria-label="Select all on this page"
              checked={allSelected}
              onCheckedChange={() =>
                onSelectedChange(new Set(allSelected ? [] : contacts.map((contact) => contact.id)))
              }
            />
          </TableHead>
          {header('Name', { sortBy: 'name' })}
          {shows('company') && header('Company', { sortBy: 'company', hide: 'company' })}
          {/* Phone and Tags cannot be sorted, so they are plain headings with no menu.
              They can still be hidden from the Columns button. */}
          {shows('phone') && <TableHead>Phone</TableHead>}
          {shows('tags') && <TableHead>Tags</TableHead>}
          {shows('created') && header('Created', { sortBy: 'createdAt', hide: 'created' })}
          <TableHead className="w-10 pr-4">
            <span className="sr-only">Actions</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {contacts.map((contact) => {
          const name = `${contact.firstName} ${contact.lastName}`;
          const isSelected = selected.has(contact.id);
          return (
            <LiveRow key={contact.id} id={contact.id} selected={isSelected}>
              <TableCell className="pl-4">
                <Checkbox
                  aria-label={`Select ${name}`}
                  checked={isSelected}
                  onCheckedChange={() => toggle(contact.id)}
                />
              </TableCell>
              <TableCell>
                {/* Name and email share one cell: the name is the link to the profile. */}
                <div className="flex items-center gap-3">
                  <ContactAvatar
                    firstName={contact.firstName}
                    lastName={contact.lastName}
                    avatarUrl={contact.avatarUrl}
                    className="size-9"
                  />
                  <div className="min-w-0">
                    <Link
                      to={`/contacts/${contact.id}`}
                      state={{ listSearch }}
                      className="block font-medium hover:underline"
                    >
                      <span {...mark(contact.id, 'name')}>
                        <Truncate text={name} className="max-w-56">
                          <Highlight text={name} search={search} />
                        </Truncate>
                      </span>
                    </Link>
                    <div className="text-xs text-muted-foreground">
                      <RowNote id={contact.id} />
                      {contact.email ? (
                        <span {...mark(contact.id, 'email')}>
                          <Truncate text={contact.email} className="max-w-56">
                            <Highlight text={contact.email} search={search} />
                          </Truncate>
                        </span>
                      ) : (
                        <QuickAddField contact={contact} field="email" />
                      )}
                    </div>
                  </div>
                </div>
              </TableCell>
              {shows('company') && (
                <TableCell data-label="Company" {...mark(contact.id, 'company')}>
                  {contact.company ? (
                    <span className="inline-flex items-center gap-2">
                      <CompanyLogo name={contact.company} />
                      <Truncate text={contact.company} className="max-w-40">
                        <Highlight text={contact.company} search={search} />
                      </Truncate>
                    </span>
                  ) : (
                    <QuickAddField contact={contact} field="company" />
                  )}
                </TableCell>
              )}
              {shows('phone') && (
                <TableCell data-label="Phone" {...mark(contact.id, 'phone')}>
                  {contact.phone ? (
                    <Truncate text={contact.phone} className="max-w-40">
                      <Highlight text={contact.phone} search={search} />
                    </Truncate>
                  ) : (
                    <QuickAddField contact={contact} field="phone" />
                  )}
                </TableCell>
              )}
              {shows('tags') && (
                <TableCell data-label="Tags" {...mark(contact.id, 'tags')}>
                  {contact.tags.length > 0 ? (
                    <RowTags tags={contact.tags} />
                  ) : (
                    <QuickAddTag contact={contact} />
                  )}
                </TableCell>
              )}
              {shows('created') && (
                <TableCell data-label="Created" className="text-muted-foreground">
                  {formatDate(contact.createdAt)}
                </TableCell>
              )}
              <TableCell className="pr-4 max-md:hidden">
                <RowMenu contact={contact} name={name} listSearch={listSearch} />
              </TableCell>
            </LiveRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

/** The values of a row that can light up when they change. */
type Field = 'name' | 'email' | 'company' | 'phone' | 'tags';

/** What each field's value looks like as plain text, so two versions can be compared. */
const VALUE_OF: Record<Field, (contact: Contact) => string> = {
  name: (contact) => `${contact.firstName} ${contact.lastName}`,
  email: (contact) => contact.email ?? '',
  company: (contact) => contact.company ?? '',
  phone: (contact) => contact.phone ?? '',
  tags: (contact) => contact.tags.map((tag) => tag.id).join(','),
};

const HIGHLIGHT_MS = 3000;

/**
 * Finds which values changed since the rows were last drawn. When the list reloads (for
 * example because a teammate saved), each contact is compared with what was on screen a
 * moment ago, and the fields that differ are returned for a few seconds: { contactId: fields }.
 * It only compares a contact with itself, so moving to another page highlights nothing.
 */
function useChangedFields(contacts: Contact[]): Record<string, Field[]> {
  const [shown, setShown] = useState(contacts);
  const [changed, setChanged] = useState<Record<string, Field[]>>({});

  // New rows have arrived: compare them with the ones they replace. (Setting state while
  // rendering, guarded by this check, is React's way to react to a changed prop.)
  if (contacts !== shown) {
    const before = new Map(shown.map((contact) => [contact.id, contact]));
    const fresh: Record<string, Field[]> = {};
    for (const contact of contacts) {
      const old = before.get(contact.id);
      if (!old || old === contact) continue;
      const fields = (Object.keys(VALUE_OF) as Field[]).filter(
        (field) => VALUE_OF[field](old) !== VALUE_OF[field](contact),
      );
      if (fields.length > 0) fresh[contact.id] = fields;
    }
    setShown(contacts);
    if (Object.keys(fresh).length > 0) setChanged({ ...changed, ...fresh });
  }

  // The highlight fades a few seconds after the last change.
  useEffect(() => {
    if (Object.keys(changed).length === 0) return;
    const timer = setTimeout(() => setChanged({}), HIGHLIGHT_MS);
    return () => clearTimeout(timer);
  }, [changed]);

  return changed;
}

/** A passing line under the name, such as "Meera changed the company". */
function RowNote({ id }: { id: string }) {
  const note = useChangeNote(id);
  return note ? <span className="mr-2 font-medium text-foreground">{note} ·</span> : null;
}

/**
 * A table row that flashes for a moment when its contact has just changed, whoever
 * changed it. The flash itself is the "live-flash" animation in index.css.
 */
function LiveRow(props: { id: string; selected: boolean; children: ReactNode }) {
  const justChanged = useJustChanged(props.id);
  return (
    <TableRow
      data-state={props.selected ? 'selected' : undefined}
      data-live={justChanged ? '' : undefined}
      className={justChanged ? 'live-flash' : undefined}
    >
      {props.children}
    </TableRow>
  );
}

/** A row's tags: the first three, then "+N" whose tooltip names the others. */
function RowTags({ tags }: { tags: Contact['tags'] }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-3 gap-y-1 md:flex-nowrap">
      {tags.slice(0, MAX_TAGS_SHOWN).map((tag) => (
        <TagPill key={tag.id} name={tag.name} plain />
      ))}
      {tags.length > MAX_TAGS_SHOWN && (
        <li>
          <MoreTags names={tags.slice(MAX_TAGS_SHOWN).map((tag) => tag.name)} />
        </li>
      )}
    </ul>
  );
}

/** The two directions each sortable column offers, in that column's own words. */
const SORT_CHOICES: Record<SortField, { order: SortOrder; label: string; icon: LucideIcon }[]> = {
  name: [
    { order: 'asc', label: 'A to Z', icon: ArrowDownAZ },
    { order: 'desc', label: 'Z to A', icon: ArrowDownZA },
  ],
  company: [
    { order: 'asc', label: 'A to Z', icon: ArrowDownAZ },
    { order: 'desc', label: 'Z to A', icon: ArrowDownZA },
  ],
  createdAt: [
    { order: 'desc', label: 'Newest first', icon: CalendarArrowDown },
    { order: 'asc', label: 'Oldest first', icon: CalendarArrowUp },
  ],
};

interface HeaderMenuProps {
  label: string;
  /** Set on the columns the backend can sort by. */
  sortBy?: SortField;
  sort: SortField | '';
  order: SortOrder;
  onSortChange: (sort: SortField | '', order: SortOrder) => void;
  /** Set on the columns that can be hidden. */
  onHide?: () => void;
}

/**
 * A sortable column's header. Its label opens a small menu: the sort directions,
 * "No sort", and "Hide column" where the column can be hidden.
 */
function HeaderMenu({ label, sortBy, sort, order, onSortChange, onHide }: HeaderMenuProps) {
  const active = sortBy !== undefined && sort === sortBy;
  const Icon = !active ? ChevronsUpDown : order === 'asc' ? ArrowUp : ArrowDown;

  return (
    <TableHead aria-sort={active ? (order === 'asc' ? 'ascending' : 'descending') : undefined}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className={cn(
              '-ml-2 inline-flex items-center gap-1.5 rounded-md px-2 py-1 outline-none hover:bg-accent hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 data-[state=open]:bg-accent',
              active && 'text-foreground',
            )}
          >
            {label}
            <Icon className={cn('size-3.5', !active && 'opacity-50')} aria-hidden="true" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-44">
          {sortBy && (
            <>
              {SORT_CHOICES[sortBy].map((choice) => (
                <DropdownMenuItem
                  key={choice.order}
                  onSelect={() => onSortChange(sortBy, choice.order)}
                >
                  <choice.icon aria-hidden="true" />
                  {choice.label}
                  {active && order === choice.order && (
                    <Check className="ml-auto" aria-hidden="true" />
                  )}
                </DropdownMenuItem>
              ))}
              {/* Back to the default order (newest first). Disabled while nothing is sorted. */}
              <DropdownMenuItem disabled={sort === ''} onSelect={() => onSortChange('', 'asc')}>
                <CircleOff aria-hidden="true" />
                No sort
              </DropdownMenuItem>
            </>
          )}
          {sortBy && onHide && <DropdownMenuSeparator />}
          {onHide && (
            <DropdownMenuItem onSelect={onHide}>
              <EyeOff aria-hidden="true" />
              Hide column
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </TableHead>
  );
}

/** The three-dot menu at the end of a row. Delete is a placeholder; the rest are real. */
function RowMenu(props: { contact: Contact; name: string; listSearch: string }) {
  const { id, email } = props.contact;
  const { listSearch } = props;

  async function copyEmail() {
    if (!email) return;
    await navigator.clipboard.writeText(email);
    toast.success('Copied email');
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="icon-sm">
          <Ellipsis aria-hidden="true" />
          <span className="sr-only">Actions for {props.name}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem asChild>
          <Link to={`/contacts/${id}`} state={{ listSearch }}>
            <UserRound aria-hidden="true" />
            View profile
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          {/* "edit: true" tells the profile page to open its edit dialog straight away. */}
          <Link to={`/contacts/${id}`} state={{ listSearch, edit: true }}>
            <Pencil aria-hidden="true" />
            Edit
          </Link>
        </DropdownMenuItem>
        {email && (
          <DropdownMenuItem onSelect={() => void copyEmail()}>
            <Copy aria-hidden="true" />
            Copy email
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={() => notInDemo('Deleting contacts')}>
          <Trash2 aria-hidden="true" />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Grey placeholder rows shown while the first page loads. */
export function ContactsTableSkeleton() {
  return (
    <div className="grid gap-4 border-t p-4" role="status" aria-label="Loading contacts">
      {Array.from({ length: 8 }, (_, row) => (
        <div key={row} className="flex items-center gap-3">
          <Skeleton className="size-9 rounded-full" />
          <div className="grid flex-1 gap-1.5">
            <Skeleton className="h-3.5 w-40" />
            <Skeleton className="h-3 w-56" />
          </div>
        </div>
      ))}
    </div>
  );
}
