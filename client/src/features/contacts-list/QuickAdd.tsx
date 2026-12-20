import { Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ApiError } from '../../api/client';
import { useAddTag, useUpdateContact } from '../../api/queries';
import type { Contact } from '../../api/types';
import { FIELDS, toFormValues, validate } from '../contact-detail/formLogic';
import { TagForm } from '../tags/TagForm';

/** The quiet "+ Add …" button shown in a cell whose value is missing. */
function AddTrigger({ what, name }: { what: string; name: string }) {
  return (
    <PopoverTrigger asChild>
      <Button
        type="button"
        variant="ghost"
        size="xs"
        className="-ml-2 font-normal text-muted-foreground"
        aria-label={`Add ${what} for ${name}`}
      >
        <Plus aria-hidden="true" />
        Add {what}
      </Button>
    </PopoverTrigger>
  );
}

interface FieldProps {
  contact: Contact;
  /** Which missing detail this fills in. */
  field: 'email' | 'phone' | 'company';
}

/**
 * Fills in one missing detail of a contact straight from its row in the list.
 * It is an ordinary update: the same checks as the edit form, and the contact's version
 * goes along, so it cannot overwrite a change someone else has just made.
 */
export function QuickAddField({ contact, field }: FieldProps) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const update = useUpdateContact(contact.id);
  const name = `${contact.firstName} ${contact.lastName}`;
  const meta = FIELDS.find((item) => item.name === field)!;
  const inputId = `quick-${field}-${contact.id}`;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const text = value.trim();
    // Check this one field with the edit form's rules.
    const invalid = validate({ ...toFormValues(contact), [field]: text })[field];
    if (!text || invalid) return setError(invalid ?? `Enter ${meta.label.toLowerCase()}`);

    update.mutate(
      { version: contact.version, changes: { [field]: text } },
      {
        onSuccess: () => {
          toast.success(`${meta.label} added for ${name}`);
          setOpen(false);
        },
        onError: (failure) => {
          if (failure instanceof ApiError && failure.code === 'VERSION_CONFLICT') {
            // Someone else changed this contact. The list reloads with their version.
            toast.error(`${name} was just changed by someone else. Check the row and try again.`);
            setOpen(false);
          } else if (failure instanceof ApiError && failure.fieldErrors[field]) {
            setError(failure.fieldErrors[field]);
          } else {
            setError(failure.message);
          }
        },
      },
    );
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setValue('');
        setError('');
      }}
    >
      <AddTrigger what={meta.label.toLowerCase()} name={name} />
      <PopoverContent align="start" className="w-72">
        <form className="grid gap-2" onSubmit={handleSubmit} noValidate>
          <label htmlFor={inputId} className="text-sm font-medium">
            {meta.label} for {name}
          </label>
          <div className="flex gap-2">
            <Input
              id={inputId}
              type={meta.type}
              placeholder={meta.placeholder}
              className="h-8"
              value={value}
              onChange={(event) => setValue(event.target.value)}
              aria-invalid={error ? true : undefined}
              autoFocus
            />
            <Button type="submit" size="sm" disabled={update.isPending}>
              {update.isPending ? 'Saving…' : 'Save'}
            </Button>
          </div>
          {error && <p className="text-xs font-medium text-destructive">{error}</p>}
        </form>
      </PopoverContent>
    </Popover>
  );
}

/** Adds a first tag to a contact that has none, from its row in the list. */
export function QuickAddTag({ contact }: { contact: Contact }) {
  const [open, setOpen] = useState(false);
  const addTag = useAddTag(contact.id);
  const name = `${contact.firstName} ${contact.lastName}`;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <AddTrigger what="tag" name={name} />
      <PopoverContent align="start" className="w-72">
        <p className="mb-2 text-sm font-medium">Tag for {name}</p>
        <TagForm
          label={`Tag for ${name}`}
          pending={addTag.isPending}
          onSubmit={(tagName) =>
            addTag.mutate(tagName, {
              onSuccess: () => {
                toast.success(`Tag "${tagName}" added for ${name}`);
                setOpen(false);
              },
              onError: (failure) => toast.error(`The tag was not added. ${failure.message}`),
            })
          }
        />
      </PopoverContent>
    </Popover>
  );
}
