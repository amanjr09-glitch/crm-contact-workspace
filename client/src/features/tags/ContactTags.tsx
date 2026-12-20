import { X } from 'lucide-react';
import { toast } from 'sonner';
import { useAddTag, useRemoveTag } from '../../api/queries';
import type { Contact } from '../../api/types';
import { ErrorNotice } from '../../components/ErrorNotice';
import { TagPill } from '../../components/TagPill';
import { TagForm } from './TagForm';

/** The tags of one contact, with remove buttons and a box to add another. */
export function ContactTags({ contact }: { contact: Contact }) {
  const addTag = useAddTag(contact.id);
  const removeTag = useRemoveTag(contact.id);
  const error = addTag.error ?? removeTag.error;

  return (
    <div className="grid gap-3">
      {contact.tags.length === 0 ? (
        <p className="text-muted-foreground">
          No tags yet. Add one to group this contact with others.
        </p>
      ) : (
        <ul className="flex flex-wrap gap-1.5">
          {contact.tags.map((tag) => (
            <TagPill key={tag.id} name={tag.name}>
              <button
                type="button"
                className="-mr-1 rounded-sm p-0.5 hover:bg-foreground/10 disabled:opacity-50"
                aria-label={`Remove tag ${tag.name}`}
                disabled={removeTag.isPending}
                onClick={() =>
                  removeTag.mutate(tag.id, {
                    onSuccess: () => toast.success(`Tag "${tag.name}" removed`),
                  })
                }
              >
                <X className="size-3" aria-hidden="true" />
              </button>
            </TagPill>
          ))}
        </ul>
      )}
      <TagForm
        label="Add a tag"
        pending={addTag.isPending}
        onSubmit={(name) =>
          addTag.mutate(name, { onSuccess: () => toast.success(`Tag "${name}" added`) })
        }
      />
      {error && <ErrorNotice message={`The tag was not saved. ${error.message}`} />}
    </div>
  );
}
