import { Download, Trash2, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { exportUrl } from '../../api/contacts';
import { useBulkAddTag, useTagEverything } from '../../api/queries';
import type { BulkTagResult, Contact } from '../../api/types';
import { contactsToCsv, downloadCsv } from '../../lib/csv';
import { notInDemo } from '../../lib/demo';
import { TagForm } from '../tags/TagForm';

interface Props {
  /** The contacts ticked on this page. */
  selected: Contact[];
  /** How many contacts the current search and filters match, as text: "40" or "10,000+". */
  totalLabel: string;
  /** True when more contacts match than are ticked, so "select all" has something to add. */
  canSelectAll: boolean;
  /**
   * Set when the user chose "select all": the filters that describe the selection.
   * The ticked rows are then ignored and bulk actions send these filters instead.
   */
  allMatching: { filter: Record<string, string> } | null;
  onSelectAll: () => void;
  onClear: () => void;
}

const contacts = (count: number) =>
  count === 1 ? '1 contact' : `${count.toLocaleString('en')} contacts`;

function summarise(result: BulkTagResult) {
  const parts = [`Added "${result.tag.name}" to ${contacts(result.added)}.`];
  if (result.alreadyTagged > 0) parts.push(`${result.alreadyTagged} already had it.`);
  if (result.notFound.length > 0) parts.push(`${result.notFound.length} no longer exist.`);
  return parts.join(' ');
}

/**
 * The bar that floats at the bottom of the screen while contacts are selected.
 * It can widen the selection to everything that matches, add a tag, and export.
 * Delete is a placeholder for ticked rows and is switched off for "everything".
 */
export function BulkTagBar(props: Props) {
  const { selected, allMatching, totalLabel } = props;
  const bulkAdd = useBulkAddTag();
  const tagEverything = useTagEverything();
  // While tagging everything: how many are done so far. Null when not running.
  const [progress, setProgress] = useState<number | null>(null);
  const stopRequested = useRef(false);

  if (selected.length === 0) return null;
  const countLabel = allMatching ? totalLabel : selected.length.toLocaleString('en');

  async function addTagToEverything(filter: Record<string, string>, name: string) {
    stopRequested.current = false;
    setProgress(0);
    try {
      const { added, tagName } = await tagEverything(
        filter,
        name,
        setProgress,
        () => stopRequested.current,
      );
      toast.success(`Added "${tagName}" to ${contacts(added)}.`);
      props.onClear();
    } catch (error) {
      // Batches that finished stay done; running it again continues from there.
      toast.error(`Tagging stopped part-way. ${(error as Error).message}`);
    } finally {
      setProgress(null);
    }
  }

  function addTag(name: string) {
    if (allMatching) return void addTagToEverything(allMatching.filter, name);
    bulkAdd.mutate(
      { target: { contactIds: selected.map((contact) => contact.id) }, name },
      {
        onSuccess: (result) => {
          toast.success(summarise(result));
          props.onClear();
        },
        // The selection is kept on failure, so the user can simply try again.
        onError: (error) => toast.error(`The tag was not added. ${error.message}`),
      },
    );
  }

  function exportSelected() {
    downloadCsv('contacts.csv', contactsToCsv(selected));
    toast.success(`Exported ${contacts(selected.length)}`);
  }

  return (
    <div
      role="region"
      aria-label="Bulk actions"
      className="sticky bottom-4 z-20 mx-auto flex w-fit max-w-full md:absolute md:inset-x-6 md:bottom-8 flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border bg-card px-4 py-2.5 shadow-lg"
    >
      <div className="flex items-center gap-2 whitespace-nowrap">
        <strong className="font-semibold">
          {allMatching ? `All ${countLabel} contacts selected` : `${countLabel} selected`}
        </strong>
        {!allMatching && props.canSelectAll && (
          <Button
            type="button"
            variant="link"
            size="sm"
            className="h-auto p-0"
            onClick={props.onSelectAll}
          >
            Select all {totalLabel} contacts
          </Button>
        )}
      </div>

      <span className="hidden h-5 w-px bg-border sm:block" aria-hidden="true" />

      {progress === null ? (
        <TagForm
          label={`Tag for ${countLabel} selected`}
          pending={bulkAdd.isPending}
          onSubmit={addTag}
        />
      ) : (
        // Tagging everything runs in batches; this shows how far it has got.
        <div className="flex items-center gap-2" role="status">
          <span>Tagging… {progress.toLocaleString('en')} done</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => (stopRequested.current = true)}
          >
            Stop
          </Button>
        </div>
      )}

      {allMatching ? (
        // The server builds the file, because most of these contacts are not on this page.
        <Button variant="outline" size="sm" asChild>
          <a href={exportUrl(allMatching.filter)} download>
            <Download aria-hidden="true" />
            Export
          </a>
        </Button>
      ) : (
        <Button type="button" variant="outline" size="sm" onClick={exportSelected}>
          <Download aria-hidden="true" />
          Export
        </Button>
      )}

      {allMatching ? (
        <Tooltip>
          {/* A disabled button gets no mouse events, so the tooltip hangs on this wrapper. */}
          <TooltipTrigger asChild>
            <span tabIndex={0} className="inline-flex rounded-md">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="text-destructive"
                disabled
              >
                <Trash2 aria-hidden="true" />
                Delete
              </Button>
            </span>
          </TooltipTrigger>
          <TooltipContent className="max-w-64 text-center">
            Deleting everything that matches in one go is too risky: it cannot be undone.
          </TooltipContent>
        </Tooltip>
      ) : (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="text-destructive"
          onClick={() => notInDemo('Deleting contacts')}
        >
          <Trash2 aria-hidden="true" />
          Delete
        </Button>
      )}

      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label="Clear selection"
        onClick={props.onClear}
      >
        <X aria-hidden="true" />
      </Button>
    </div>
  );
}
