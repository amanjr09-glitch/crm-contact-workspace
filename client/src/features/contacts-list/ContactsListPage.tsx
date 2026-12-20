import { ChevronLeft, ChevronRight, Plus, Upload, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Badge } from '@/components/ui/badge';
import { useContacts, useTags } from '../../api/queries';
import { ErrorNotice } from '../../components/ErrorNotice';
import { StateMessage } from '../../components/StateMessage';
import { BulkTagBar } from './BulkTagBar';
import { AddContactDialog } from '../contact-detail/AddContactDialog';
import { ImportContactsDialog } from '../contacts-import/ImportContactsDialog';
import { formatDate } from '../../lib/format';
import { setSimulatorTarget } from '../../lib/simulatorTarget';
import type { ColumnKey } from './columns';
import { ContactsTable } from './ContactsTable';
import { Loader } from '../../components/Loader';
import { ListToolbar } from './ListToolbar';
import {
  PAGE_SIZES,
  parseListParams,
  toFilter,
  updateListParams,
  type ListParams,
} from './listParams';

export function ContactsListPage() {
  // The URL is the single source of truth for search, filters, sort and page.
  const [searchParams, setSearchParams] = useSearchParams();
  const params = parseListParams(searchParams);
  // With no sort chosen, `sort` is left out and the server lists the newest contacts first.
  const contacts = useContacts({ ...params, sort: params.sort || undefined });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  // Which columns are switched off in the Columns menu. Kept only while the page is open.
  const [hiddenColumns, setHiddenColumns] = useState<Set<ColumnKey>>(new Set());
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  // True after "Select all N contacts that match": the selection is then everything the
  // filters match, on every page, and bulk actions send the filters instead of ids.
  const [allMatching, setAllMatching] = useState(false);
  const tags = useTags();

  function setParams(changes: Partial<ListParams>) {
    // A different search, filter or page is a different set of contacts.
    setAllMatching(false);
    setSearchParams((current) => updateListParams(current, changes));
  }

  /** Ticking or unticking rows goes back to an ordinary page selection. */
  function changeSelection(next: Set<string>) {
    setAllMatching(false);
    setSelected(next);
  }

  function clearSelection() {
    setAllMatching(false);
    setSelected(new Set());
  }

  function toggleColumn(column: ColumnKey) {
    const next = new Set(hiddenColumns);
    if (!next.delete(column)) next.add(column);
    setHiddenColumns(next);
  }

  const clearFilters = () =>
    setParams({
      q: '',
      tagId: '',
      company: '',
      createdFrom: '',
      createdTo: '',
      noEmail: false,
      noPhone: false,
    });

  // What is narrowing the list right now, shown as removable chips above the table.
  const { createdFrom, createdTo } = params;
  const activeFilters: { label: string; clear: Partial<ListParams> }[] = [];
  if (params.q) activeFilters.push({ label: `Search: ${params.q}`, clear: { q: '' } });
  if (params.tagId) {
    const tagName = tags.data?.find((tag) => tag.id === params.tagId)?.name ?? '…';
    activeFilters.push({ label: `Tag: ${tagName}`, clear: { tagId: '' } });
  }
  if (params.company) {
    activeFilters.push({ label: `Company: ${params.company}`, clear: { company: '' } });
  }
  if (createdFrom || createdTo) {
    const label =
      createdFrom && createdTo
        ? `Created: ${formatDate(createdFrom)} to ${formatDate(createdTo)}`
        : createdFrom
          ? `Created from ${formatDate(createdFrom)}`
          : `Created up to ${formatDate(createdTo)}`;
    activeFilters.push({ label, clear: { createdFrom: '', createdTo: '' } });
  }
  if (params.noEmail) activeFilters.push({ label: 'No email', clear: { noEmail: false } });
  if (params.noPhone) activeFilters.push({ label: 'No phone', clear: { noPhone: false } });
  const hasFilters = activeFilters.length > 0;

  const items = contacts.data?.items ?? [];
  // Only rows that are on screen count as selected, so a bulk action can never touch
  // a contact the user ticked on another page or under another search.
  const selectedContacts = items.filter((contact) => selected.has(contact.id));
  // The simulator runs on a ticked contact, or on the first row when none is ticked.
  const simulatorTarget = selectedContacts[0] ?? items[0];
  useEffect(() => {
    if (simulatorTarget) setSimulatorTarget(simulatorTarget);
  }, [simulatorTarget]);

  const total = contacts.data?.total;
  const pageInfo = contacts.data?.pageInfo;

  return (
    // From tablet width up this screen is exactly as tall as its space: the heading, the
    // toolbar and the paging stay put, and only the table's rows scroll.
    <div className="relative flex min-w-0 flex-col gap-5 p-4 md:h-full md:min-h-0 lg:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Contacts</h1>
          <p className="text-muted-foreground">
            Everyone your team talks to. Search, filter, tag and update them here.
          </p>
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={() => setImporting(true)}>
            <Upload aria-hidden="true" />
            Import
          </Button>
          <Button type="button" onClick={() => setAdding(true)}>
            <Plus aria-hidden="true" />
            Add contact
          </Button>
        </div>
      </div>

      <AddContactDialog open={adding} onOpenChange={setAdding} />
      <ImportContactsDialog open={importing} onOpenChange={setImporting} />

      {/* One card: toolbar, active filters, table, paging. */}
      <section
        className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border bg-card"
        aria-label="Contact list"
      >
        <ListToolbar
          params={params}
          onChange={setParams}
          summary={
            total ? (
              <p>
                {total.count.toLocaleString('en')}
                {total.count === 1 ? ' contact' : ' contacts'}
              </p>
            ) : (
              <p>Loading…</p>
            )
          }
          hiddenColumns={hiddenColumns}
          onToggleColumn={toggleColumn}
        />

        {hasFilters && (
          <ul className="flex flex-wrap items-center gap-2 px-4 pb-3" aria-label="Active filters">
            {activeFilters.map((filter) => (
              <li key={filter.label}>
                <Badge variant="secondary" className="gap-1 py-1 pr-1 font-normal">
                  {filter.label}
                  <button
                    type="button"
                    className="rounded-sm p-0.5 hover:bg-foreground/10"
                    aria-label={`Remove filter ${filter.label}`}
                    onClick={() => setParams(filter.clear)}
                  >
                    <X className="size-3" aria-hidden="true" />
                  </button>
                </Badge>
              </li>
            ))}
            {activeFilters.length > 1 && (
              <li>
                <Button type="button" variant="ghost" size="xs" onClick={clearFilters}>
                  Clear all
                </Button>
              </li>
            )}
          </ul>
        )}

        {contacts.isPending && (
          <div className="grid flex-1 border-t">
            <Loader label="Loading contacts" />
          </div>
        )}

        {/* The list could not be loaded at all: say why, with a way to try again. */}
        {contacts.isError && items.length === 0 && (
          <div className="grid flex-1 place-items-center border-t">
            {'code' in contacts.error && contacts.error.code === 'INVALID_CURSOR' ? (
              <StateMessage
                kind="error"
                title="This page link is no longer valid"
                description="The list has changed since the link was made."
              >
                <Button type="button" variant="outline" onClick={() => setParams({})}>
                  Back to first page
                </Button>
              </StateMessage>
            ) : (
              <StateMessage
                // Status 0 means the request never reached the server.
                kind={
                  'status' in contacts.error && contacts.error.status === 0 ? 'offline' : 'error'
                }
                title="The contacts could not be loaded"
                description={contacts.error.message}
              >
                <Button type="button" variant="outline" onClick={() => void contacts.refetch()}>
                  Try again
                </Button>
              </StateMessage>
            )}
          </div>
        )}

        {/* A refresh failed but the last loaded rows are still here: keep them, and say so. */}
        {contacts.isError && items.length > 0 && (
          <div className="border-t p-3">
            <ErrorNotice
              message={`Showing the last loaded contacts. Refreshing failed: ${contacts.error.message}`}
              onRetry={() => void contacts.refetch()}
            />
          </div>
        )}

        {contacts.isSuccess && items.length === 0 && (
          <div className="grid flex-1 place-items-center border-t">
            <StateMessage
              kind="empty"
              title="No contacts match these filters."
              description={
                hasFilters
                  ? 'Try a different search, or remove a filter.'
                  : 'Add your first contact to get started.'
              }
            >
              {hasFilters && (
                <Button type="button" variant="outline" onClick={clearFilters}>
                  Clear filters
                </Button>
              )}
            </StateMessage>
          </div>
        )}

        {items.length > 0 && (
          // The table's own wrapper becomes the scrolling box, so its header row can stick.
          <div className="min-h-0 flex-1 border-t md:[&_[data-slot=table-container]]:h-full md:[&_[data-slot=table-container]]:overflow-auto">
            <ContactsTable
              contacts={items}
              selected={selected}
              onSelectedChange={changeSelection}
              sort={params.sort}
              order={params.order}
              onSortChange={(sort, order) => setParams({ sort, order })}
              hiddenColumns={hiddenColumns}
              onHideColumn={toggleColumn}
              search={params.q}
              isStale={contacts.isPlaceholderData}
            />
          </div>
        )}

        {pageInfo && (
          <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 border-t px-4 py-3">
            <div className="flex items-center gap-2">
              <Label htmlFor="rows-per-page" className="font-normal text-muted-foreground">
                Rows per page
              </Label>
              <NativeSelect
                id="rows-per-page"
                size="sm"
                value={params.limit}
                onChange={(event) => setParams({ limit: Number(event.target.value) })}
              >
                {PAGE_SIZES.map((size) => (
                  <NativeSelectOption key={size} value={size}>
                    {size}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
            {/* Cursor pagination: the server gives the position of the next and previous page,
                so there are no page numbers to jump to. */}
            <nav className="flex items-center gap-2" aria-label="Pages">
              <span className="mr-2 text-muted-foreground">{items.length} on this page</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!pageInfo.prevCursor}
                onClick={() => setParams({ cursor: pageInfo.prevCursor ?? undefined })}
              >
                <ChevronLeft aria-hidden="true" />
                Previous
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!pageInfo.nextCursor}
                onClick={() => setParams({ cursor: pageInfo.nextCursor ?? undefined })}
              >
                Next
                <ChevronRight aria-hidden="true" />
              </Button>
            </nav>
          </div>
        )}
      </section>

      {total && (
        <BulkTagBar
          selected={selectedContacts}
          totalLabel={total.count.toLocaleString('en')}
          canSelectAll={total.count > selectedContacts.length}
          allMatching={allMatching ? { filter: toFilter(params) } : null}
          onSelectAll={() => setAllMatching(true)}
          onClear={clearSelection}
        />
      )}
    </div>
  );
}
